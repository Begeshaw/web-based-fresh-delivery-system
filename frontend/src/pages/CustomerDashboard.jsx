import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ProductCard from '../components/ProductCard';
import SandboxPayModal from '../components/SandboxPayModal';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { removeQueuedOfflineOrder } from '../services/offlineDb';
import { DELIVERY_STATUS_FLOW, formatDate, formatEtb } from '../utils/formatters';

export default function CustomerDashboard() {
    const { profile, refreshAuth } = useAuth();
    const { items: cartItems, subtotal, addToCart, updateQuantity, removeItem, queuedOrders, refreshOfflineQueue } = useCart();
    const { setLanguage } = useLanguage();
    const { showToast, confirmDialog } = useToast();

    const [activeTab, setActiveTab] = useState('overview');
    const [orders, setOrders] = useState([]);
    const [products, setProducts] = useState([]);
    const [kebeles, setKebeles] = useState([]);
    const [wallet, setWallet] = useState({ balance_etb: 0, entries: [] });
    const [prodSearch, setProdSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [sandboxData, setSandboxData] = useState(null);

    // Profile form state
    const [pName, setPName] = useState('');
    const [pPhone, setPPhone] = useState('');
    const [pKebele, setPKebele] = useState('');
    const [pAddress, setPAddress] = useState('');
    const [pLang, setPLang] = useState('en');

    const loadAll = useCallback(async () => {
        setLoading(true);
        setLoadError('');
        try {
            const [ordRes, prodRes, kebRes, walRes] = await Promise.all([
                apiRequest('/api/orders'),
                apiRequest('/api/products'),
                apiRequest('/api/kebeles'),
                apiRequest('/api/payments/wallet').catch(() => ({ balance_etb: 0, entries: [] }))
            ]);
            setOrders(ordRes.orders || []);
            setProducts(prodRes.products || []);
            setKebeles(kebRes.kebeles || []);
            setWallet({ balance_etb: walRes.balance_etb ?? 0, entries: walRes.entries || [] });
        } catch (err) {
            setLoadError(err.message);
            showToast(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    const handleTopUpTestWallet = async () => {
        try {
            await apiRequest('/api/payments/wallet/credit-test', {
                method: 'POST',
                body: JSON.stringify({ amount: 500, description: 'Sandbox test wallet top-up' })
            });
            showToast('Added 500.00 ETB (Test Mode) to wallet.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    useEffect(() => {
        if (profile) {
            setPName(profile.full_name || '');
            setPPhone(profile.phone || '');
            setPKebele(profile.kebele_id || '');
            setPAddress(profile.address_detail || '');
            setPLang(profile.preferred_language || 'en');
        }
    }, [profile]);

    const handleCancelOrder = async (orderId) => {
        const ok = await confirmDialog({
            title: 'Cancel Order',
            message: 'Are you sure you want to cancel this order? Product stock will be restored.',
            confirmText: 'Cancel Order',
            danger: true
        });
        if (!ok) return;
        try {
            await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
                method: 'POST',
                body: JSON.stringify({ reason: 'Cancelled by customer' })
            });
            showToast('Order cancelled.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handlePaySandbox = async (order) => {
        try {
            const initRes = await apiRequest('/api/payments/chapa/init', {
                method: 'POST',
                body: JSON.stringify({ order_id: order.id, payment_channel: order.payment_method })
            });
            if (initRes.mode === 'chapa_sandbox_api' && initRes.checkout_url) {
                window.location.href = initRes.checkout_url;
                return;
            }
            setSandboxData({
                tx_ref: initRes.tx_ref,
                order_number: order.order_number,
                amount_etb: initRes.amount_etb,
                channel: order.payment_method
            });
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/api/auth/profile', {
                method: 'PATCH',
                body: JSON.stringify({
                    full_name: pName.trim(),
                    phone: pPhone.trim(),
                    kebele_id: pKebele || null,
                    address_detail: pAddress.trim(),
                    preferred_language: pLang
                })
            });
            setLanguage(pLang);
            await refreshAuth();
            showToast('Profile saved.');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleSubmitReview = async (e, orderId, productId, farmerId) => {
        e.preventDefault();
        const form = e.currentTarget;
        try {
            await apiRequest('/api/reviews', {
                method: 'POST',
                body: JSON.stringify({
                    order_id: orderId,
                    product_id: productId,
                    farmer_id: farmerId,
                    rating: Number(form.rating.value),
                    comment: form.comment.value
                })
            });
            showToast('Thank you for your feedback!');
            form.reset();
        } catch (err) {
            showToast(err.message, 'warning');
        }
    };

    const completedCount = orders.filter(o => o.order_status === 'delivered').length;
    const activeCount = orders.filter(o => !['delivered', 'cancelled', 'rejected'].includes(o.order_status)).length;
    const totalSpent = orders.filter(o => !['cancelled', 'rejected'].includes(o.order_status)).reduce((s, o) => s + Number(o.total_etb), 0);
    const deliveredOrders = orders.filter(o => o.order_status === 'delivered');
    const filteredProds = prodSearch.trim()
        ? products.filter(p => p.name.toLowerCase().includes(prodSearch.trim().toLowerCase()))
        : products;

    const tabs = [
        ['overview', '📊 Overview'],
        ['browse', '🥬 Browse Products'],
        ['cart', '🛒 Shopping Cart'],
        ['orders', '📦 My Orders'],
        ['tracking', '🚚 Delivery Tracking'],
        ['profile', '👤 My Profile'],
        ['feedback', '⭐ Feedback']
    ];

    return (
        <>
            <Navbar subtitleOverride="Customer Portal" hideMainLinks />
            <div className="dashboard-shell">
                <aside className="dashboard-sidebar">
                    <div className="sidebar-profile">
                        <strong>{profile?.full_name || 'Customer'}</strong>
                        <small>Customer</small>
                    </div>
                    <ul className="sidebar-nav">
                        {tabs.map(([id, label]) => (
                            <li key={id}>
                                <button type="button" className={activeTab === id ? 'active' : ''} onClick={() => setActiveTab(id)}>
                                    {label}
                                </button>
                            </li>
                        ))}
                    </ul>
                </aside>

                <main className="dashboard-main">
                    {loading && (
                        <div className="loading-box"><div className="spinner" /></div>
                    )}
                    {loadError && (
                        <div className="alert alert-danger" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>{loadError}</span>
                            <button type="button" className="btn btn-sm btn-outline" onClick={loadAll}>↻ Retry</button>
                        </div>
                    )}

                    {activeTab === 'overview' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Customer Overview</h1>
                                <Link to="/products" className="btn btn-primary btn-sm">+ Order Fresh Produce</Link>
                            </div>
                            <div className="kpi-grid">
                                <div className="kpi-card"><span>Total Orders</span><strong>{orders.length}</strong></div>
                                <div className="kpi-card accent"><span>Active Orders</span><strong>{activeCount}</strong></div>
                                <div className="kpi-card"><span>Delivered Orders</span><strong>{completedCount}</strong></div>
                                <div className="kpi-card accent"><span>Test Wallet Balance</span><strong>{formatEtb(wallet.balance_etb)}</strong></div>
                            </div>

                            <div className="card" style={{ marginBottom: '1.25rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                                    <div>
                                        <h3 style={{ color: 'var(--secondary)' }}>Internal Test Wallet (FR-09 / BR-06 / BR-08)</h3>
                                        <small style={{ color: 'var(--text-muted)' }}>Paid cancelled orders refund here automatically. Balance never goes negative.</small>
                                    </div>
                                    <button type="button" className="btn btn-sm btn-accent" onClick={handleTopUpTestWallet}>+500 ETB Test Credit</button>
                                </div>
                                {wallet.entries.length > 0 && (
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Type</th><th>Amount</th><th>Balance After</th><th>Description</th><th>Date</th></tr></thead>
                                            <tbody>
                                                {wallet.entries.slice(0, 5).map(w => (
                                                    <tr key={w.id}>
                                                        <td><StatusBadge status={w.entry_type} /></td>
                                                        <td>{formatEtb(w.amount_etb)}</td>
                                                        <td><strong>{formatEtb(w.balance_after_etb)}</strong></td>
                                                        <td>{w.description}</td>
                                                        <td>{formatDate(w.created_at)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {queuedOrders.length > 0 && (
                                <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
                                    <strong>Offline Order Queue ({queuedOrders.length}):</strong> These orders remain <em>Pending Server Validation</em> until synchronized online.
                                    <div style={{ marginTop: '0.5rem', display: 'grid', gap: '0.4rem' }}>
                                        {queuedOrders.map(q => (
                                            <div key={q.client_offline_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                                <span><code>{q.client_offline_id}</code> — {q.sync_status} {q.sync_error ? `(${q.sync_error})` : ''}</span>
                                                <button type="button" className="btn btn-sm btn-outline" onClick={async () => { await removeQueuedOfflineOrder(q.client_offline_id); await refreshOfflineQueue(); }}>
                                                    Discard
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="card">
                                <h3 style={{ marginBottom: '0.85rem', color: 'var(--secondary)' }}>Recent Orders</h3>
                                {orders.length ? (
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Order #</th><th>Kebele</th><th>Total</th><th>Order Status</th><th>Payment</th><th>Date</th></tr></thead>
                                            <tbody>
                                                {orders.slice(0, 5).map(o => (
                                                    <tr key={o.id}>
                                                        <td><strong>{o.order_number}</strong></td>
                                                        <td>{o.kebele?.name || '—'}</td>
                                                        <td>{formatEtb(o.total_etb)}</td>
                                                        <td><StatusBadge status={o.order_status} /></td>
                                                        <td><StatusBadge status={o.payment_status} /></td>
                                                        <td>{formatDate(o.created_at)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="empty-state"><p>You have not placed any orders yet.</p></div>
                                )}
                            </div>
                        </section>
                    )}

                    {activeTab === 'browse' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Browse Fresh Produce</h1>
                                <Link to="/products" className="btn btn-outline btn-sm">Open Full Catalog</Link>
                            </div>
                            <div className="toolbar">
                                <input type="search" className="form-control search-box" value={prodSearch} onChange={(e) => setProdSearch(e.target.value)} placeholder="Search produce..." />
                            </div>
                            <div className="product-grid">
                                {filteredProds.map(p => <ProductCard key={p.id} product={p} onAddToCart={(prod) => addToCart(prod, 1)} />)}
                            </div>
                        </section>
                    )}

                    {activeTab === 'cart' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Shopping Cart</h1>
                                <Link to="/checkout" className="btn btn-primary btn-sm">Proceed to Checkout</Link>
                            </div>
                            {!cartItems.length ? (
                                <div className="empty-state"><p>Your shopping cart is empty.</p></div>
                            ) : (
                                <>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Subtotal</th><th>Action</th></tr></thead>
                                            <tbody>
                                                {cartItems.map(i => (
                                                    <tr key={i.product_id}>
                                                        <td><strong>{i.name}</strong></td>
                                                        <td>{formatEtb(i.price_etb)} / {i.unit}</td>
                                                        <td>
                                                            <div className="qty-stepper">
                                                                <button type="button" onClick={() => updateQuantity(i.product_id, i.quantity - 1)}>−</button>
                                                                <span>{i.quantity}</span>
                                                                <button type="button" onClick={() => updateQuantity(i.product_id, i.quantity + 1)}>+</button>
                                                            </div>
                                                        </td>
                                                        <td>{formatEtb(i.price_etb * i.quantity)}</td>
                                                        <td><button type="button" className="btn btn-sm btn-danger" onClick={() => removeItem(i.product_id)}>Remove</button></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                                        <strong>Subtotal: {formatEtb(subtotal)}</strong>
                                        <Link to="/checkout" className="btn btn-primary">Checkout Now →</Link>
                                    </div>
                                </>
                            )}
                        </section>
                    )}

                    {activeTab === 'orders' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>My Orders</h1>
                                <button type="button" className="btn btn-outline btn-sm" onClick={loadAll}>🔄 Refresh</button>
                            </div>
                            <div style={{ display: 'grid', gap: '1rem' }}>
                                {!orders.length ? (
                                    <div className="empty-state"><p>No orders yet.</p></div>
                                ) : orders.map(o => {
                                    const canCancel = ['pending', 'accepted'].includes(o.order_status);
                                    const canPaySandbox = o.payment_method !== 'cash_on_delivery' && o.payment_status === 'pending';
                                    return (
                                        <div key={o.id} className="card">
                                            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.75rem' }}>
                                                <div>
                                                    <strong style={{ fontSize: '1.05rem' }}>{o.order_number}</strong>
                                                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{formatDate(o.created_at)} • {o.kebele?.name || ''}</div>
                                                </div>
                                                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                    <StatusBadge status={o.order_status} />
                                                    <StatusBadge status={o.payment_status} />
                                                    <span className="badge badge-neutral">{o.payment_method.replace(/_/g, ' ')}</span>
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '0.9rem', marginBottom: '0.75rem' }}>
                                                {(o.order_items || []).map(oi => (
                                                    <div key={oi.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', borderBottom: '1px dashed var(--border)' }}>
                                                        <span>{oi.product_name} × {oi.quantity} {oi.unit} ({oi.farmer?.farm_name || 'Farmer'})</span>
                                                        <span>{formatEtb(oi.line_total_etb)} <StatusBadge status={oi.farmer_status} /></span>
                                                    </div>
                                                ))}
                                            </div>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                                                <div><strong>Total: {formatEtb(o.total_etb)}</strong> <small style={{ color: 'var(--text-muted)' }}>(incl. {formatEtb(o.delivery_fee_etb)} delivery)</small></div>
                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    {canPaySandbox && <button type="button" className="btn btn-sm btn-accent" onClick={() => handlePaySandbox(o)}>Complete Test Payment</button>}
                                                    {canCancel && <button type="button" className="btn btn-sm btn-danger" onClick={() => handleCancelOrder(o.id)}>Cancel Order</button>}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    {activeTab === 'tracking' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Delivery Tracking</h1></div>
                            <div style={{ display: 'grid', gap: '1rem' }}>
                                {!orders.length ? (
                                    <div className="empty-state"><p>No deliveries to track yet.</p></div>
                                ) : orders.map(o => {
                                    const da = Array.isArray(o.delivery_assignment) ? o.delivery_assignment[0] : o.delivery_assignment;
                                    const currentStatus = da?.status || 'Waiting for Assignment';
                                    const idx = DELIVERY_STATUS_FLOW.indexOf(currentStatus);
                                    return (
                                        <div key={o.id} className="card">
                                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                <strong>{o.order_number} • {o.kebele?.name || ''}</strong>
                                                <StatusBadge status={currentStatus} />
                                            </div>
                                            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                                                Address: {o.delivery_address}
                                                {da?.delivery_person && ` • Courier: ${da.delivery_person.user?.full_name || ''} (${da.delivery_person.user?.phone || ''})`}
                                            </p>
                                            <div className="timeline">
                                                {DELIVERY_STATUS_FLOW.slice(0, 6).map((st, i) => (
                                                    <span key={st} className={`timeline-step ${i < idx ? 'done' : i === idx ? 'current' : ''}`}>{st}</span>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    {activeTab === 'profile' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>My Profile</h1></div>
                            <form className="card" style={{ maxWidth: '600px' }} onSubmit={handleSaveProfile}>
                                <div className="form-group"><label>Full Name</label><input type="text" className="form-control" value={pName} onChange={(e) => setPName(e.target.value)} required /></div>
                                <div className="form-group"><label>Phone Number</label><input type="tel" className="form-control" value={pPhone} onChange={(e) => setPPhone(e.target.value)} /></div>
                                <div className="form-group">
                                    <label>Default Chiro City Kebele</label>
                                    <select className="form-control" value={pKebele} onChange={(e) => setPKebele(e.target.value)}>
                                        <option value="">-- Select Default Kebele --</option>
                                        {kebeles.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                                    </select>
                                </div>
                                <div className="form-group"><label>Detailed Delivery Address</label><input type="text" className="form-control" value={pAddress} onChange={(e) => setPAddress(e.target.value)} /></div>
                                <div className="form-group">
                                    <label>Preferred Language</label>
                                    <select className="form-control" value={pLang} onChange={(e) => setPLang(e.target.value)}>
                                        <option value="en">English</option>
                                        <option value="om">Afaan Oromo</option>
                                        <option value="am">አማርኛ</option>
                                    </select>
                                </div>
                                <button type="submit" className="btn btn-primary">Save Profile</button>
                            </form>
                        </section>
                    )}

                    {activeTab === 'feedback' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Order Feedback &amp; Ratings</h1></div>
                            <div style={{ display: 'grid', gap: '1rem' }}>
                                {!deliveredOrders.length ? (
                                    <div className="empty-state"><p>You can rate products once an order is marked Delivered.</p></div>
                                ) : deliveredOrders.map(o => (
                                    <div key={o.id} className="card">
                                        <h4 style={{ color: 'var(--secondary)', marginBottom: '0.75rem' }}>Order {o.order_number}</h4>
                                        {(o.order_items || []).map(oi => (
                                            <form
                                                key={oi.id}
                                                onSubmit={(e) => handleSubmitReview(e, o.id, oi.product_id, oi.farmer_id)}
                                                style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}
                                            >
                                                <strong style={{ minWidth: '140px' }}>{oi.product_name}</strong>
                                                <select name="rating" className="form-control" style={{ maxWidth: '130px' }} defaultValue="5" required>
                                                    <option value="5">★★★★★ (5)</option>
                                                    <option value="4">★★★★☆ (4)</option>
                                                    <option value="3">★★★☆☆ (3)</option>
                                                    <option value="2">★★☆☆☆ (2)</option>
                                                    <option value="1">★☆☆☆☆ (1)</option>
                                                </select>
                                                <input type="text" name="comment" className="form-control" style={{ flex: '1 1 200px' }} placeholder="Share your feedback on produce freshness..." />
                                                <button type="submit" className="btn btn-sm btn-primary">Submit Review</button>
                                            </form>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                </main>
            </div>
            <SandboxPayModal
                data={sandboxData}
                onComplete={(res) => {
                    setSandboxData(null);
                    showToast(`Test payment status: ${res.status}`);
                    loadAll();
                }}
            />
        </>
    );
}
