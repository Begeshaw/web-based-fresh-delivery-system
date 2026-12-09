import { useState } from 'react';
import { apiRequest } from '../services/api';
import { formatEtb } from '../utils/formatters';

export default function SandboxPayModal({ data, onComplete }) {
    const [busy, setBusy] = useState(false);

    if (!data) return null;

    const handleOutcome = async (outcome) => {
        setBusy(true);
        try {
            const res = await apiRequest('/api/payments/chapa/verify', {
                method: 'POST',
                body: JSON.stringify({ tx_ref: data.tx_ref, simulated_outcome: outcome })
            });
            onComplete(res);
        } catch (err) {
            onComplete({ status: 'failed', error: err.message });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-backdrop open">
            <div className="modal-dialog">
                <div className="modal-header">
                    <h3>🧪 Sandbox Payment Simulator (Test Mode)</h3>
                    <button type="button" className="modal-close" disabled={busy} onClick={() => handleOutcome('cancelled')}>×</button>
                </div>
                <div className="alert alert-warning" style={{ fontSize: '0.86rem' }}>
                    <strong>TEST MODE ONLY:</strong> Live Chapa secret keys are not configured in <code>backend/.env</code>.
                    This simulator verifies server-side transaction reference handling &amp; idempotency without processing real money.
                </div>
                <div className="card" style={{ background: 'var(--bg-body)', marginBottom: '1rem' }}>
                    <div className="summary-line">
                        <span>Channel</span>
                        <strong>{String(data.channel || '').replace(/_/g, ' ').toUpperCase()}</strong>
                    </div>
                    <div className="summary-line">
                        <span>Order Number</span>
                        <strong>{data.order_number}</strong>
                    </div>
                    <div className="summary-line">
                        <span>Transaction Ref</span>
                        <code>{data.tx_ref}</code>
                    </div>
                    <div className="summary-total">
                        <span>Test Amount</span>
                        <span>{formatEtb(data.amount_etb)}</span>
                    </div>
                </div>
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleOutcome('success_test')}>
                        ✅ Simulate Successful Test Payment
                    </button>
                    <button type="button" className="btn btn-outline" disabled={busy} onClick={() => handleOutcome('cancelled')}>
                        ⚠ Simulate Cancelled Payment
                    </button>
                    <button type="button" className="btn btn-danger" disabled={busy} onClick={() => handleOutcome('failed')}>
                        ✖ Simulate Failed Payment
                    </button>
                </div>
            </div>
        </div>
    );
}
