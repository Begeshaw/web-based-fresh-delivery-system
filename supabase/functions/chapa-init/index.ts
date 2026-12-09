import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const chapaSecret = (Deno.env.get("CHAPA_SECRET_KEY") ?? "").trim();

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { order_id, payment_channel, return_url, callback_url } = await req.json();
    if (!order_id) {
      return new Response(JSON.stringify({ error: "order_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: order, error: orderErr } = await adminClient
      .from("orders")
      .select("*")
      .eq("id", order_id)
      .single();

    if (orderErr || !order || order.customer_id !== user.id) {
      return new Response(JSON.stringify({ error: "Order not found or forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { data: payment } = await adminClient
      .from("payments")
      .select("*")
      .eq("order_id", order_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    const txRef = payment?.tx_ref ?? `TX-${order.order_number}-${Date.now()}`;

    if (chapaSecret && !chapaSecret.includes("your-chapa")) {
      const names = (order.customer_name || "Chiro Customer").split(/\s+/);
      const chapaRes = await fetch("https://api.chapa.co/v1/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${chapaSecret}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: String(order.total_etb),
          currency: "ETB",
          email: user.email,
          first_name: names[0] || "Customer",
          last_name: names.slice(1).join(" ") || "Chiro",
          phone_number: order.customer_phone,
          tx_ref: txRef,
          callback_url,
          return_url,
          customization: {
            title: "Chiro Fresh Delivery (Test)",
            description: `Order ${order.order_number} (${payment_channel || order.payment_method})`
          }
        })
      });
      const chapaJson = await chapaRes.json();
      if (!chapaRes.ok || chapaJson.status !== "success") {
        return new Response(JSON.stringify({ error: chapaJson.message || "Chapa sandbox init failed" }), {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      await adminClient.from("payments").update({ status: "pending", gateway_response: chapaJson }).eq("tx_ref", txRef);
      return new Response(JSON.stringify({
        mode: "chapa_sandbox_api",
        chapa_configured: true,
        is_test_mode: true,
        tx_ref: txRef,
        checkout_url: chapaJson.data.checkout_url
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({
      mode: "local_sandbox_test",
      chapa_configured: false,
      is_test_mode: true,
      tx_ref: txRef,
      amount_etb: order.total_etb,
      notice: "CHAPA_SECRET_KEY is not configured in Supabase secrets; using local test-mode simulator."
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
