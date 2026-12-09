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
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { tx_ref, simulated_outcome } = await req.json();
    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: payment } = await adminClient
      .from("payments")
      .select("*")
      .eq("tx_ref", tx_ref)
      .single();

    if (!payment || payment.customer_id !== user.id) {
      return new Response(JSON.stringify({ error: "Payment not found or forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    let status = "failed";
    let providerRef = "";
    let gatewayResponse: Record<string, unknown> = {};

    if (chapaSecret && !chapaSecret.includes("your-chapa")) {
      const verifyRes = await fetch(`https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(tx_ref)}`, {
        headers: { Authorization: `Bearer ${chapaSecret}` }
      });
      const verifyJson = await verifyRes.json();
      gatewayResponse = verifyJson;
      if (
        verifyRes.ok &&
        verifyJson.status === "success" &&
        verifyJson.data?.status === "success" &&
        Number(verifyJson.data?.amount) >= Number(payment.amount_etb) &&
        String(verifyJson.data?.currency).toUpperCase() === "ETB"
      ) {
        status = "success_test";
        providerRef = verifyJson.data.reference || `CHAPA-${tx_ref}`;
      }
    } else {
      status = ["success_test", "cancelled", "failed"].includes(simulated_outcome) ? simulated_outcome : "failed";
      providerRef = `EDGE-SANDBOX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      gatewayResponse = { mode: "local_sandbox_test", simulated_outcome: status };
    }

    const { data: rpcData, error: rpcErr } = await adminClient.rpc("verify_payment_test_tx", {
      p_tx_ref: tx_ref,
      p_provider_ref: providerRef,
      p_status: status,
      p_gateway_response: gatewayResponse
    });

    if (rpcErr) throw rpcErr;

    return new Response(JSON.stringify({ is_test_mode: true, ...rpcData }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
