import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { formatDate, formatEtb } from '../utils/formatters';

export default function DeliveryDashboard() {
    const { profile, deliveryProfile: authDeliv, refreshAuth } = useAuth();
    const { showToast, confirmDialog } = useToast();

    const [activeTab, setActiveTab] = useState('overview');
    const [deliveryProfile, setDeliveryProfile] = useState(authDeliv);
    const [available, setAvailable] = useState([]);
    const [mine, setMine] = useState([]);
    const [settlements, setSettlements] = useState([]);
    const [walletLedger, setWalletLedger] = useState([]);
    const [loading, setLoading] = useState(true);

    // Profile form
    const [dpName, setDpName] = useState('');
    const [dpPhone, setDpPhone] = useState('');
    const [dpVehicle, setDpVehicle] = useState('motorcycle');
    const [dpPlate, setDpPlate] = useState('');
    const [dpAvail, setDpAvail] = useState(true);

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/api/delivery/dashboard');
            setDeliveryProfile(res.deliveryProfile);
            setAvailable(res.available || []);
            setMine(res.mine || []);
            setSettlements(res.settlements || []);
            setWalletLedger(res.walletLedger || []);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    useEffect(() => {
        if (profile) {
            setDpName(profile.full_name || '');
            setDpPhone(profile.phone || '');
        }
        if (deliveryProfile) {
            setDpVehicle(deliveryProfile.vehicle_type || 'motorcycle');
            setDpPlate(deliveryProfile.plate_number || '');
            setDpAvail(Boolean(deliveryProfile.is_available));
        }
    }, [profile, deliveryProfile]);

    const handleStatusChange = async (assignmentId, status) => {
        let notes = '';
        if (status === 'Failed Delivery') {
            const ok = await confirmDialog({
                title: 'Mark Failed Delivery',
                message: 'Are you sure you want to mark this delivery as Failed Delivery?',
                confirmText: 'Mark Failed',
                danger: true
            });
            if (!ok) return;
            notes = 'Delivery attempt unsuccessful';
        }
        try {
            await apiRequest(`/api/delivery/assignments/${encodeURIComponent(assignmentId)}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status, notes })
            });
            showToast(`Delivery status updated to "${status}".`);
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/api/delivery/profile', {
                method: 'PATCH',
                body: JSON.stringify({
                    full_name: dpName.trim(),
                    phone: dpPhone.trim(),
                    vehicle_type: dpVehicle,
                    plate_number: dpPlate.trim(),
                    is_available: dpAvail
                })
            });
            await refreshAuth();
            await loadAll();
            showToast('Delivery profile updated.');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const isDeliveryVerified = deliveryProfile?.verification_status === 'verified';
    const active = mine.filter(d => !['Delivered', 'Failed Delivery'].includes(d.status));
    const history = mine.filter(d => ['Delivered', 'Failed Delivery'].includes(d.status));
    const totalEarned = settlements.filter(s => s.status === 'settled_test').reduce((s, r) => s + Number(r.net_amount_etb), 0);

    const tabs = [
        ['overview', '📊 Overview'],
        ['available', '📥 Available Deliveries'],
        ['assigned', '🚚 Assigned Deliveries'],
        ['history', '📜 Delivery History'],
        ['earnings', '💳 Earnings'],
        ['profile', '👤 My Profile']
    ];

    const renderCard = (a, isPool = false) => {
        const o = a.order || {};
        const itemsSummary = (o.order_items || []).map(i => `${i.product_name} (${i.quantity} ${i.unit})`).join(', ');
        const pickupFarms = [...new Set((o.order_items || []).map(i => `${i.farmer?.farm_name || 'Farm'} (${i.farmer?.farm_location || 'Chiro'})`))].join('; ');

        return (
            <div key={a.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                    <div>
                        <strong style={{ fontSize: '1.05rem' }}>{o.order_number || ''}</strong>
                        <span style={{ marginLeft: '0.5rem' }}><StatusBadge status={a.status} /></span>
                    </div>
                    <strong>Delivery Fee: {formatEtb(a.delivery_fee_etb)}</strong>
                </div>
                <div style={{ fontSize: '0.9rem', display: 'grid', gap: '0.3rem', color: 'var(--text-muted)' }}>
                    <div><strong>Customer:</strong> {o.customer_name || ''} • {o.customer_phone || ''}</div>
                    <div><strong>Destination:</strong> {o.kebele?.name || ''} — {o.delivery_address || ''}</div>
                    {o.delivery_instructions && <div><strong>Instructions:</strong> {o.delivery_instructions}</div>}
                    <div><strong>Pickup Farm(s):</strong> {pickupFarms || 'Chiro Area'}</div>
                    <div><strong>Items:</strong> {itemsSummary}</div>
                    <div><strong>Payment:</strong> {(o.payment_method || '').replace(/_/g, ' ')} (Order Total: {formatEtb(o.total_etb)})</div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
                    {isPool ? (
                        <button type="button" className="btn btn-sm btn-primary" disabled={!isDeliveryVerified} onClick={() => handleStatusChange(a.id, 'Accepted')}>
                            Accept Delivery
                        </button>
                    ) : (
                        <>
                            {a.status === 'Assigned' && (
                                <button type="button" className="btn btn-sm btn-primary" disabled={!isDeliveryVerified} onClick={() => handleStatusChange(a.id, 'Accepted')}>
                                    Accept Assignment
                                </button>
                            )}
                            {['Assigned', 'Accepted'].includes(a.status) && (
                                <button type="button" className="btn btn-sm btn-accent" onClick={() => handleStatusChange(a.id, 'Picked Up')}>
                                    Confirm Pickup
                                </button>
                            )}
                            {a.status === 'Picked Up' && (
                                <button type="button" className="btn btn-sm btn-primary" onClick={() => handleStatusChange(a.id, 'Out for Delivery')}>
                                    Start Delivery (Out for Delivery)
                                </button>
                            )}
                            {['Picked Up', 'Out for Delivery'].includes(a.status) && (
                                <>
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => handleStatusChange(a.id, 'Delivered')}>
                                        ✅ Confirm Delivered
                                    </button>
                                    <button type="button" className="btn btn-sm btn-danger" onClick={() => handleStatusChange(a.id, 'Failed Delivery')}>
                                        Mark Failed
                                    </button>
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            <Navbar subtitleOverride="Delivery Portal" hideMainLinks />
            <div className="dashboard-shell">
                <aside className="dashboard-sidebar">
                    <div className="sidebar-profile">
                        <strong>{profile?.full_name || 'Delivery Courier'}</strong>
                        <small>{deliveryProfile?.vehicle_type || 'Delivery'} {deliveryProfile?.plate_number ? `• ${deliveryProfile.plate_number}` : ''}</small>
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
                    {deliveryProfile && !isDeliveryVerified && (
                        <div className="alert alert-warning">
                            <strong>Delivery Verification Status: {deliveryProfile.verification_status.toUpperCase()}</strong> —
                            An administrator must approve your delivery account before you can accept or process deliveries (BR-01).
                        </div>
                    )}
                    {loading && <div className="loading-box"><div className="spinner" /></div>}

                    {activeTab === 'overview' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Delivery Overview</h1>
                                <button type="button" className="btn btn-outline btn-sm" onClick={loadAll}>🔄 Refresh</button>
                            </div>
                            <div className="kpi-grid">
                                <div className="kpi-card"><span>Available Requests</span><strong>{available.length}</strong></div>
                                <div className="kpi-card accent"><span>Active Assigned</span><strong>{active.length}</strong></div>
                                <div className="kpi-card"><span>Completed Deliveries</span><strong>{history.filter(h => h.status === 'Delivered').length}</strong></div>
                                <div className="kpi-card"><span>Test-Mode Earnings</span><strong>{formatEtb(totalEarned)}</strong></div>
                            </div>
                            <div className="card">
                                <h3 style={{ marginBottom: '0.85rem', color: 'var(--secondary)' }}>Active Assigned Deliveries</h3>
                                <div style={{ display: 'grid', gap: '0.85rem' }}>
                                    {active.length ? active.map(a => renderCard(a, false)) : <div className="empty-state"><p>No active deliveries right now.</p></div>}
                                </div>
                            </div>
                        </section>
                    )}

                    {activeTab === 'available' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Available Delivery Requests</h1></div>
                            <div style={{ display: 'grid', gap: '1rem' }}>
                                {available.length ? available.map(a => renderCard(a, true)) : <div className="empty-state"><p>No unassigned delivery requests available right now.</p></div>}
                            </div>
                        </section>
                    )}

                    {activeTab === 'assigned' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Assigned Deliveries</h1></div>
                            <div style={{ display: 'grid', gap: '1rem' }}>
                                {active.length ? active.map(a => renderCard(a, false)) : <div className="empty-state"><p>No assigned active deliveries.</p></div>}
                            </div>
                        </section>
                    )}

                    {activeTab === 'history' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Completed &amp; Past Deliveries</h1></div>
                            <div className="table-wrap">
                                {history.length ? (
                                    <table className="data-table">
                                        <thead><tr><th>Order #</th><th>Customer</th><th>Kebele</th><th>Fee</th><th>Status</th><th>Delivered At</th></tr></thead>
                                        <tbody>
                                            {history.map(h => (
                                                <tr key={h.id}>
                                                    <td><strong>{h.order?.order_number || ''}</strong></td>
                                                    <td>{h.order?.customer_name || ''}</td>
                                                    <td>{h.order?.kebele?.name || ''}</td>
                                                    <td>{formatEtb(h.delivery_fee_etb)}</td>
                                                    <td><StatusBadge status={h.status} /></td>
                                                    <td>{formatDate(h.delivered_at || h.updated_at)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : <div className="empty-state"><p>No completed deliveries yet.</p></div>}
                            </div>
                        </section>
                    )}

                    {activeTab === 'earnings' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Delivery Earnings &amp; Settlement Records</h1>
                                <span className="badge badge-test">TEST MODE ONLY</span>
                            </div>
                            <div className="table-wrap" style={{ marginBottom: '1.25rem' }}>
                                <table className="data-table">
                                    <thead><tr><th>Order #</th><th>Net Earning (ETB)</th><th>Status</th><th>Date</th></tr></thead>
                                    <tbody>
                                        {settlements.length ? settlements.map(s => (
                                            <tr key={s.id}>
                                                <td>{s.order?.order_number || ''}</td>
                                                <td><strong>{formatEtb(s.net_amount_etb)}</strong></td>
                                                <td><StatusBadge status={s.status} /></td>
                                                <td>{formatDate(s.settled_at || s.created_at)}</td>
                                            </tr>
                                        )) : <tr><td colSpan={4}>No delivery settlement records yet.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                            <div className="card">
                                <h3 style={{ marginBottom: '0.65rem', color: 'var(--secondary)' }}>Test-Mode Wallet Ledger</h3>
                                {walletLedger.length ? (
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Type</th><th>Amount</th><th>Balance After</th><th>Description</th><th>Date</th></tr></thead>
                                            <tbody>
                                                {walletLedger.map(l => (
                                                    <tr key={l.id}>
                                                        <td><StatusBadge status={l.entry_type} /></td>
                                                        <td>{formatEtb(l.amount_etb)}</td>
                                                        <td><strong>{formatEtb(l.balance_after_etb)}</strong></td>
                                                        <td>{l.description}</td>
                                                        <td>{formatDate(l.created_at)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : <p style={{ color: 'var(--text-muted)' }}>No wallet ledger entries yet.</p>}
                            </div>
                        </section>
                    )}

                    {activeTab === 'profile' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Delivery Personnel Profile</h1></div>
                            <form className="card" style={{ maxWidth: '600px' }} onSubmit={handleSaveProfile}>
                                <div className="form-row">
                                    <div className="form-group"><label>Full Name</label><input type="text" className="form-control" value={dpName} onChange={(e) => setDpName(e.target.value)} required /></div>
                                    <div className="form-group"><label>Phone Number</label><input type="tel" className="form-control" value={dpPhone} onChange={(e) => setDpPhone(e.target.value)} required /></div>
                                </div>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label>Vehicle Type</label>
                                        <select className="form-control" value={dpVehicle} onChange={(e) => setDpVehicle(e.target.value)}>
                                            <option value="motorcycle">Motorcycle</option>
                                            <option value="bajaj">Bajaj</option>
                                            <option value="bicycle">Bicycle</option>
                                            <option value="van">Light Van</option>
                                            <option value="on_foot">On Foot</option>
                                        </select>
                                    </div>
                                    <div className="form-group"><label>Plate Number</label><input type="text" className="form-control" value={dpPlate} onChange={(e) => setDpPlate(e.target.value)} /></div>
                                </div>
                                <div className="form-group">
                                    <label><input type="checkbox" checked={dpAvail} onChange={(e) => setDpAvail(e.target.checked)} /> Available for new delivery assignments</label>
                                </div>
                                <button type="submit" className="btn btn-primary">Save Profile</button>
                            </form>
                        </section>
                    )}
                </main>
            </div>
        </>
    );
}
