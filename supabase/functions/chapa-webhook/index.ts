import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const chapaSecret = (Deno.env.get("CHAPA_SECRET_KEY") ?? "").trim();

    if (!chapaSecret) {
      return new Response(JSON.stringify({ error: "CHAPA_SECRET_KEY not configured" }), { status: 400 });
    }

    const event = await req.json();
    const txRef = event.tx_ref || event.trx_ref;
    if (!txRef) {
      return new Response(JSON.stringify({ error: "Missing tx_ref" }), { status: 400 });
    }

    const verifyRes = await fetch(`https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(txRef)}`, {
      headers: { Authorization: `Bearer ${chapaSecret}` }
    });
    const verifyJson = await verifyRes.json();
    const isSuccess = verifyRes.ok && verifyJson.status === "success" && verifyJson.data?.status === "success";

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data, error } = await adminClient.rpc("verify_payment_test_tx", {
      p_tx_ref: txRef,
      p_provider_ref: verifyJson?.data?.reference || "",
      p_status: isSuccess ? "success_test" : "failed",
      p_gateway_response: verifyJson
    });

    if (error) throw error;
    return new Response(JSON.stringify({ received: true, ...data }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), { status: 500 });
  }
});
