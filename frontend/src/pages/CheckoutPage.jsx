import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Footer from '../components/Footer';
import Navbar from '../components/Navbar';
import SandboxPayModal from '../components/SandboxPayModal';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { cacheCatalogItem, clearOfflineCart, getCachedCatalogItem, queueOfflineOrder } from '../services/offlineDb';
import { formatEtb, isValidEthiopianPhone } from '../utils/formatters';

export default function CheckoutPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { profile } = useAuth();
    const { items, subtotal, isOnline, refreshCart, refreshOfflineQueue } = useCart();
    const { t, localizedField } = useLanguage();
    const { showToast } = useToast();

    const [kebeles, setKebeles] = useState([]);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [kebeleId, setKebeleId] = useState('');
    const [address, setAddress] = useState('');
    const [instructions, setInstructions] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('cash_on_delivery');
    const [statusBanner, setStatusBanner] = useState(null);
    const [walletBalance, setWalletBalance] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [sandboxData, setSandboxData] = useState(null);

    useEffect(() => {
        if (profile) {
            setName(prev => prev || profile.full_name || '');
            setPhone(prev => prev || profile.phone || '');
            setAddress(prev => prev || profile.address_detail || '');
            setKebeleId(prev => prev || profile.kebele_id || '');
            apiRequest('/api/payments/wallet').then(w => setWalletBalance(w.balance_etb ?? 0)).catch(() => {});
        }
    }, [profile]);

    useEffect(() => {
        apiRequest('/api/kebeles')
            .then(async res => {
                const list = res.kebeles || [];
                setKebeles(list);
                await cacheCatalogItem('kebeles', list);
            })
            .catch(async () => {
                const cached = await getCachedCatalogItem('kebeles');
                if (cached) setKebeles(cached);
            });
    }, []);

    useEffect(() => {
        const txRef = searchParams.get('tx_ref');
        if (!txRef || !profile) return;

        setStatusBanner({ type: 'info', text: 'Verifying sandbox payment transaction on server...' });
        apiRequest('/api/payments/chapa/verify', {
            method: 'POST',
            body: JSON.stringify({ tx_ref: txRef })
        })
            .then(res => {
                if (res.status === 'success_test') {
                    setStatusBanner({ type: 'success', text: `Test-Mode Payment Verified! Ref: ${txRef}` });
                } else {
                    setStatusBanner({ type: 'warning', text: `Payment status: ${res.status}` });
                }
            })
            .catch(err => setStatusBanner({ type: 'danger', text: err.message }));
    }, [searchParams, profile]);

    const selectedKebele = kebeles.find(k => k.id === kebeleId);
    const deliveryFee = selectedKebele ? Number(selectedKebele.delivery_fee) : 0;
    const total = subtotal + deliveryFee;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isOnline && !profile) {
            navigate('/login?next=/checkout');
            return;
        }
        if (!items.length) {
            showToast('Your cart is empty.', 'warning');
            return;
        }
        if (!isValidEthiopianPhone(phone)) {
            showToast('Please enter a valid Ethiopian phone number (e.g., +2519... or 09...).', 'warning');
            return;
        }

        setSubmitting(true);
        try {
            const cleanItems = items.map(i => ({ product_id: i.product_id, quantity: Number(i.quantity) }));

            if (!isOnline) {
                if (paymentMethod !== 'cash_on_delivery') {
                    throw new Error('Online sandbox payments require an internet connection. Select Cash on Delivery to queue an offline order.');
                }
                const queued = await queueOfflineOrder({
                    items: cleanItems,
                    kebele_id: kebeleId,
                    customer_name: name.trim(),
                    customer_phone: phone.trim(),
                    delivery_address: address.trim(),
                    delivery_instructions: instructions.trim(),
                    payment_method: 'cash_on_delivery'
                });
                await clearOfflineCart();
                await refreshCart();
                await refreshOfflineQueue();
                setStatusBanner({
                    type: 'warning',
                    text: `Queued Offline (Pending Server Validation): ${queued.client_offline_id}. It will not be confirmed until validated online.`
                });
                return;
            }

            const orderRes = await apiRequest('/api/orders', {
                method: 'POST',
                body: JSON.stringify({
                    items: cleanItems,
                    kebele_id: kebeleId,
                    customer_name: name.trim(),
                    customer_phone: phone.trim(),
                    delivery_address: address.trim(),
                    delivery_instructions: instructions.trim(),
                    payment_method: paymentMethod
                })
            });

            await refreshCart();

            if (paymentMethod !== 'cash_on_delivery') {
                const initRes = await apiRequest('/api/payments/chapa/init', {
                    method: 'POST',
                    body: JSON.stringify({ order_id: orderRes.order_id, payment_channel: paymentMethod })
                });
                if (initRes.mode === 'chapa_sandbox_api' && initRes.checkout_url) {
                    window.location.href = initRes.checkout_url;
                    return;
                }
                setSandboxData({
                    tx_ref: initRes.tx_ref,
                    order_number: orderRes.order_number,
                    amount_etb: orderRes.total_etb,
                    channel: paymentMethod
                });
                return;
            }

            showToast(`Order ${orderRes.order_number} placed!`);
            navigate(`/customer-dashboard?order=${encodeURIComponent(orderRes.order_number)}`);
        } catch (err) {
            setStatusBanner({ type: 'danger', text: err.message || 'Could not place order. Your cart items are still saved — please retry.', retryable: true });
            showToast(err.message || 'Could not place order.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSandboxComplete = (res) => {
        setSandboxData(null);
        showToast(`Test payment status: ${res.status || 'completed'}`);
        navigate('/customer-dashboard');
    };

    return (
        <>
            <Navbar />
            <main className="section">
                <div className="container">
                    <h1 style={{ color: 'var(--secondary)', marginBottom: '0.5rem' }}>Checkout &amp; Delivery Destination</h1>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                        Select your configurable Chiro City kebele and preferred payment option. Final prices and inventory are securely validated by PostgreSQL.
                    </p>

                    <div className="alert alert-warning">{t('test_mode_notice')}</div>

                    {statusBanner && (
                        <div className={`alert alert-${statusBanner.type}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                            <span>{statusBanner.text}</span>
                            {statusBanner.retryable && (
                                <button type="button" className="btn btn-sm btn-outline" onClick={handleSubmit} disabled={submitting}>↻ Retry</button>
                            )}
                        </div>
                    )}

                    {!profile && isOnline && (
                        <div className="alert alert-info">
                            Please <Link to="/login?next=/checkout"><strong>sign in</strong></Link> or <Link to="/register"><strong>register</strong></Link> to complete your order.
                        </div>
                    )}

                    <div className="split-layout">
                        <form className="card" onSubmit={handleSubmit}>
                            <h3 style={{ marginBottom: '1rem', color: 'var(--secondary)' }}>Delivery Information (Chiro City)</h3>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>{t('lbl_full_name', 'Full Name')}</label>
                                    <input type="text" className="form-control" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
                                </div>
                                <div className="form-group">
                                    <label>{t('lbl_phone', 'Phone Number')}</label>
                                    <input type="tel" className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2519..." required />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>{t('lbl_kebele', 'Chiro City Kebele')}</label>
                                <select className="form-control" value={kebeleId} onChange={(e) => setKebeleId(e.target.value)} required>
                                    <option value="">-- Select Chiro City Kebele --</option>
                                    {kebeles.map(k => (
                                        <option key={k.id} value={k.id}>
                                            {localizedField(k, 'name')} (+{formatEtb(k.delivery_fee)})
                                        </option>
                                    ))}
                                </select>
                                <span className="form-hint">Kebeles and delivery fees are managed dynamically by system administrators.</span>
                            </div>

                            <div className="form-group">
                                <label>{t('lbl_address', 'Detailed Delivery Address')}</label>
                                <input type="text" className="form-control" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, landmark, house/compound description" required minLength={3} />
                            </div>

                            <div className="form-group">
                                <label>{t('lbl_instructions', 'Delivery Instructions (Optional)')}</label>
                                <textarea className="form-control" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Call on arrival, near Oda Bultum gate, etc." />
                            </div>

                            <div className="form-group">
                                <label>{t('lbl_payment_method', 'Payment Method')}</label>
                                <select className="form-control" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} required>
                                    <option value="cash_on_delivery">Cash on Delivery (Pay upon receipt)</option>
                                    <option value="chapa_sandbox">Chapa Sandbox (Test Mode)</option>
                                    <option value="telebirr_sandbox">Telebirr via Chapa Sandbox (Test Mode)</option>
                                    <option value="cbe_birr_sandbox">CBE Birr via Chapa Sandbox (Test Mode)</option>
                                    <option value="wallet_test">Internal Test Wallet (Balance: {formatEtb(walletBalance)})</option>
                                </select>
                            </div>

                            <button type="submit" className="btn btn-primary btn-block" disabled={submitting || !items.length}>
                                {submitting ? 'Processing...' : t('btn_place_order', 'Confirm Order')}
                            </button>
                        </form>

                        <div className="card">
                            {!items.length ? (
                                <div className="empty-state">
                                    <p>Your cart is empty.</p>
                                    <Link to="/products" className="btn btn-primary btn-sm" style={{ marginTop: '0.75rem' }}>Browse Produce</Link>
                                </div>
                            ) : (
                                <>
                                    <h3 style={{ marginBottom: '0.85rem', color: 'var(--secondary)' }}>Order Summary</h3>
                                    <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem' }}>
                                        {items.map(i => (
                                            <div key={i.product_id} className="summary-line">
                                                <span>{i.name} × {i.quantity} {i.unit}</span>
                                                <strong>{formatEtb(Number(i.price_etb) * Number(i.quantity))}</strong>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="summary-line" style={{ borderTop: '1px solid var(--border)', paddingTop: '0.65rem' }}>
                                        <span>Subtotal</span><strong>{formatEtb(subtotal)}</strong>
                                    </div>
                                    <div className="summary-line">
                                        <span>Delivery Fee {selectedKebele ? `(~${selectedKebele.estimated_minutes} min)` : ''}</span>
                                        <strong>{selectedKebele ? formatEtb(deliveryFee) : 'Select Kebele'}</strong>
                                    </div>
                                    <div className="summary-total">
                                        <span>Estimated Total</span>
                                        <span>{formatEtb(total)}</span>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </main>
            <Footer />
            <SandboxPayModal data={sandboxData} onComplete={handleSandboxComplete} />
        </>
    );
}
