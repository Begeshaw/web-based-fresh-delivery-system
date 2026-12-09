import { getSupabase } from './supabase.js';
import { escapeHtml, formatEtb } from './utils.js';

export async function initializeSandboxPayment(orderId, paymentChannel) {
    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Authentication required for payment.');

    const resp = await fetch('/api/payments/chapa/init', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ order_id: orderId, payment_channel: paymentChannel })
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Could not initialize sandbox payment.');
    return data;
}

export async function verifySandboxPayment(txRef, simulatedOutcome = null) {
    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Authentication required.');

    const resp = await fetch('/api/payments/chapa/verify', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ tx_ref: txRef, simulated_outcome: simulatedOutcome })
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Payment verification failed.');
    return data;
}

/**
 * Interactive Sandbox Modal shown when CHAPA_SECRET_KEY is not configured in .env
 * Clearly communicates TEST MODE and simulates Chapa / Telebirr / CBE Birr sandbox callbacks.
 */
export function openLocalSandboxModal({ txRef, orderNumber, amountEtb, channel }) {
    return new Promise((resolve) => {
        let modal = document.getElementById('sandbox-pay-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'sandbox-pay-modal';
            modal.className = 'modal-backdrop';
            modal.innerHTML = `
                <div class="modal-dialog">
                    <div class="modal-header">
                        <h3>🧪 Sandbox Payment Simulator (Test Mode)</h3>
                        <button type="button" class="modal-close" data-close>×</button>
                    </div>
                    <div class="alert alert-warning" style="font-size:0.86rem;">
                        <strong>TEST MODE ONLY:</strong> Live Chapa secret keys are not configured in <code>.env</code>.
                        This simulator verifies server-side transaction reference handling &amp; idempotency without processing real money.
                    </div>
                    <div id="sandbox-pay-details" class="card" style="background:var(--bg-body);margin-bottom:1rem;"></div>
                    <div style="display:grid;gap:0.6rem;">
                        <button type="button" class="btn btn-primary" data-outcome="success_test">✅ Simulate Successful Test Payment</button>
                        <button type="button" class="btn btn-outline" data-outcome="cancelled">⚠ Simulate Cancelled Payment</button>
                        <button type="button" class="btn btn-danger" data-outcome="failed">✖ Simulate Failed Payment</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        modal.querySelector('#sandbox-pay-details').innerHTML = `
            <div class="summary-line"><span>Channel</span><strong>${escapeHtml(String(channel).replace(/_/g, ' ').toUpperCase())}</strong></div>
            <div class="summary-line"><span>Order Number</span><strong>${escapeHtml(orderNumber)}</strong></div>
            <div class="summary-line"><span>Transaction Ref</span><code>${escapeHtml(txRef)}</code></div>
            <div class="summary-total"><span>Test Amount</span><span>${formatEtb(amountEtb)}</span></div>
        `;

        const handle = async (outcome) => {
            modal.querySelectorAll('button[data-outcome]').forEach(b => (b.disabled = true));
            try {
                const res = await verifySandboxPayment(txRef, outcome);
                modal.classList.remove('open');
                resolve(res);
            } catch (err) {
                modal.classList.remove('open');
                resolve({ status: 'failed', error: err.message });
            } finally {
                modal.querySelectorAll('button[data-outcome]').forEach(b => (b.disabled = false));
            }
        };

        modal.querySelector('[data-close]').onclick = () => handle('cancelled');
        modal.querySelectorAll('button[data-outcome]').forEach(btn => {
            btn.onclick = () => handle(btn.getAttribute('data-outcome'));
        });

        modal.classList.add('open');
    });
}

export async function fetchMyWalletLedger() {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
        .from('wallet_ledger')
        .select('*, order:orders(order_number)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
    if (error) return [];
    return data || [];
}

export async function fetchMySettlements() {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
        .from('settlements')
        .select('*, order:orders(order_number, created_at)')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false });
    if (error) return [];
    return data || [];
}
