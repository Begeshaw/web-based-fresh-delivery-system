import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { formatDate, formatEtb } from '../utils/formatters';

export default function AdminDashboard() {
    const { profile } = useAuth();
    const { showToast, confirmDialog } = useToast();
    const isSuperAdmin = Boolean(profile?.is_super_admin);

    const [activeTab, setActiveTab] = useState('overview');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [assignSelections, setAssignSelections] = useState({});

    // Super Admin: Create User form
    const [newUserEmail, setNewUserEmail] = useState('');
    const [newUserName, setNewUserName] = useState('');
    const [newUserPhone, setNewUserPhone] = useState('');
    const [newUserPassword, setNewUserPassword] = useState('');
    const [newUserRole, setNewUserRole] = useState('customer');

    // Category form
    const [catName, setCatName] = useState('');
    const [catSlug, setCatSlug] = useState('');
    const [catOm, setCatOm] = useState('');
    const [catAm, setCatAm] = useState('');
    const [catIcon, setCatIcon] = useState('🌱');
    const [catDesc, setCatDesc] = useState('');

    // Kebele form
    const [kebName, setKebName] = useState('');
    const [kebFee, setKebFee] = useState('35');
    const [kebOm, setKebOm] = useState('');
    const [kebAm, setKebAm] = useState('');
    const [kebMin, setKebMin] = useState('40');
    const [kebDesc, setKebDesc] = useState('');

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/api/admin/dashboard');
            setData(res);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const downloadCsv = (filename, rows) => {
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        a.download = filename;
        a.click();
    };

    const verifyFarmer = async (farmerId, status) => {
        try {
            await apiRequest(`/api/admin/farmers/${encodeURIComponent(farmerId)}/verify`, {
                method: 'PATCH',
                body: JSON.stringify({ status, reason: status === 'rejected' ? 'Incomplete verification details' : null })
            });
            showToast(`Farmer ${status}.`);
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const verifyDelivery = async (deliveryId, status) => {
        try {
            await apiRequest(`/api/admin/delivery-personnel/${encodeURIComponent(deliveryId)}/verify`, {
                method: 'PATCH',
                body: JSON.stringify({ status, reason: status === 'rejected' ? 'Account suspended or rejected by admin' : null })
            });
            showToast(`Delivery account ${status}.`);
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleExportBackup = async () => {
        try {
            const backup = await apiRequest('/api/admin/export-backup');
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `chirofreshdelivery-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            showToast('Database backup exported (NFR-10).');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleCreateUser = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/api/admin/users', {
                method: 'POST',
                body: JSON.stringify({
                    email: newUserEmail,
                    full_name: newUserName,
                    phone: newUserPhone,
                    password: newUserPassword,
                    role_name: newUserRole
                })
            });
            setNewUserEmail(''); setNewUserName(''); setNewUserPhone(''); setNewUserPassword(''); setNewUserRole('customer');
            showToast('User created by Super Admin.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleChangeUserRole = async (userId, nextRole) => {
        try {
            await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
                method: 'PATCH',
                body: JSON.stringify({ role_name: nextRole })
            });
            showToast('User role updated.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleDeleteUser = async (u) => {
        const ok = await confirmDialog({
            title: 'Delete User Account',
            message: `Permanently delete ${u.full_name} (${u.email})? This cannot be undone.`,
            confirmText: 'Delete User',
            danger: true
        });
        if (!ok) return;
        try {
            await apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE' });
            showToast('User deleted.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleDeleteEntity = async (endpoint, label) => {
        const ok = await confirmDialog({
            title: `Delete ${label}`,
            message: `Delete this ${label.toLowerCase()}?`,
            confirmText: 'Delete',
            danger: true
        });
        if (!ok) return;
        try {
            await apiRequest(endpoint, { method: 'DELETE' });
            showToast(`${label} deleted.`);
            await loadAll();
        } catch (err) {
            showToast(err.message, 'warning');
        }
    };

    const handleOrderStatusAdmin = async (orderId, order_status) => {
        try {
            await apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ order_status })
            });
            showToast('Order status updated.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const toggleUser = async (userId, currentActive) => {
        try {
            await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ is_active: !currentActive })
            });
            showToast('User account updated.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const toggleProduct = async (productId, currentAvail) => {
        try {
            await apiRequest(`/api/admin/products/${encodeURIComponent(productId)}/availability`, {
                method: 'PATCH',
                body: JSON.stringify({ is_available: !currentAvail })
            });
            showToast('Product status updated.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleAddCategory = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/api/admin/categories', {
                method: 'POST',
                body: JSON.stringify({ name: catName, slug: catSlug, name_om: catOm, name_am: catAm, icon: catIcon, description: catDesc })
            });
            setCatName(''); setCatSlug(''); setCatOm(''); setCatAm(''); setCatIcon('🌱'); setCatDesc('');
            showToast('Category created.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleAssignDelivery = async (assignmentId) => {
        const dpId = assignSelections[assignmentId];
        if (!dpId) {
            showToast('Select a delivery courier first.', 'warning');
            return;
        }
        try {
            await apiRequest(`/api/admin/deliveries/${encodeURIComponent(assignmentId)}/assign`, {
                method: 'POST',
                body: JSON.stringify({ delivery_person_id: dpId })
            });
            showToast('Delivery assigned!');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleAddKebele = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/api/admin/kebeles', {
                method: 'POST',
                body: JSON.stringify({ name: kebName, delivery_fee: Number(kebFee), name_om: kebOm, name_am: kebAm, estimated_minutes: Number(kebMin), zone_description: kebDesc })
            });
            setKebName(''); setKebFee('35'); setKebOm(''); setKebAm(''); setKebMin('40'); setKebDesc('');
            showToast('Chiro City kebele added.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const toggleKebele = async (id, currentActive) => {
        try {
            await apiRequest(`/api/admin/kebeles/${encodeURIComponent(id)}/toggle`, {
                method: 'PATCH',
                body: JSON.stringify({ is_active: !currentActive })
            });
            showToast('Kebele updated.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const stats = data?.stats || {};
    const pendingFarmers = (data?.farmers || []).filter(f => f.verification_status === 'pending');

    const byKebele = {};
    (data?.orders || []).filter(o => !['cancelled', 'rejected'].includes(o.order_status)).forEach(o => {
        const k = o.kebele?.name || 'Unknown';
        byKebele[k] = (byKebele[k] || 0) + Number(o.total_etb);
    });

    const tabs = [
        ['overview', '📊 Overview'],
        ['users', '👥 Manage Users'],
        ['verify-farmers', '✅ Verify Farmers & Delivery'],
        ['products', '🥬 Manage Products'],
        ['categories', '🏷 Categories'],
        ['orders', '📦 Manage Orders'],
        ['deliveries', '🚚 Delivery Assignments'],
        ['payments', '💳 Payments'],
        ['ledger', '📒 Wallet Ledger'],
        ['reports', '📈 Reports'],
        ['feedback', '⭐ Customer Feedback'],
        ['settings', '⚙ Settings & Kebeles']
    ];

    return (
        <>
            <Navbar subtitleOverride="Administrator Control Panel" hideMainLinks />
            <div className="dashboard-shell">
                <aside className="dashboard-sidebar">
                    <div className="sidebar-profile">
                        <strong>{profile?.full_name || 'Administrator'}</strong>
                        <small>{isSuperAdmin ? '👑 Protected Super Admin' : 'Administrator'}</small>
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
                    {loading && !data ? (
                        <div className="loading-box"><div className="spinner" /></div>
                    ) : data ? (
                        <>
                            {activeTab === 'overview' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header">
                                        <h1>System Overview</h1>
                                        <button type="button" className="btn btn-outline btn-sm" onClick={loadAll}>🔄 Refresh All Data</button>
                                    </div>
                                    <div className="kpi-grid">
                                        <div className="kpi-card"><span>Customers</span><strong>{stats.total_customers ?? 0}</strong></div>
                                        <div className="kpi-card"><span>Farmers (Verified / Total)</span><strong>{stats.verified_farmers ?? 0} / {stats.total_farmers ?? 0}</strong></div>
                                        <div className="kpi-card"><span>Delivery Personnel</span><strong>{stats.total_delivery_personnel ?? 0}</strong></div>
                                        <div className="kpi-card"><span>Products</span><strong>{stats.total_products ?? 0}</strong></div>
                                        <div className="kpi-card"><span>Total Orders</span><strong>{stats.total_orders ?? 0}</strong></div>
                                        <div className="kpi-card accent"><span>Completed Orders</span><strong>{stats.completed_orders ?? 0}</strong></div>
                                        <div className="kpi-card"><span>Pending Orders</span><strong>{stats.pending_orders ?? 0}</strong></div>
                                        <div className="kpi-card accent"><span>Total Sales (ETB)</span><strong>{formatEtb(stats.total_sales_etb ?? 0)}</strong></div>
                                    </div>
                                    <div className="card">
                                        <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>Pending Farmer Verifications</h3>
                                        {pendingFarmers.length ? pendingFarmers.map(f => (
                                            <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: '1px solid var(--border)' }}>
                                                <div><strong>{f.farm_name}</strong> — {f.user?.full_name || ''} ({f.farm_location})</div>
                                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => verifyFarmer(f.id, 'verified')}>Approve</button>
                                                    <button type="button" className="btn btn-sm btn-danger" onClick={() => verifyFarmer(f.id, 'rejected')}>Reject</button>
                                                </div>
                                            </div>
                                        )) : <p style={{ color: 'var(--text-muted)' }}>No pending farmer applications.</p>}
                                    </div>
                                </section>
                            )}

                            {activeTab === 'users' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Manage Users (Customers, Farmers, Delivery &amp; Admins)</h1></div>
                                    {isSuperAdmin && (
                                        <form className="card" style={{ marginBottom: '1.25rem' }} onSubmit={handleCreateUser}>
                                            <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>👑 Super Admin: Create User or Admin</h3>
                                            <div className="form-row">
                                                <div className="form-group"><label>Full Name *</label><input type="text" className="form-control" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} required minLength={2} /></div>
                                                <div className="form-group"><label>Email *</label><input type="email" className="form-control" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} required /></div>
                                            </div>
                                            <div className="form-row">
                                                <div className="form-group"><label>Phone</label><input type="tel" className="form-control" value={newUserPhone} onChange={(e) => setNewUserPhone(e.target.value)} placeholder="+2519..." /></div>
                                                <div className="form-group"><label>Password (min 8 chars) *</label><input type="password" className="form-control" value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} required minLength={8} /></div>
                                            </div>
                                            <div className="form-row" style={{ alignItems: 'end' }}>
                                                <div className="form-group" style={{ marginBottom: 0 }}>
                                                    <label>Role</label>
                                                    <select className="form-control" value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)}>
                                                        <option value="customer">Customer</option>
                                                        <option value="farmer">Farmer</option>
                                                        <option value="delivery">Delivery Personnel</option>
                                                        <option value="admin">Regular Admin</option>
                                                    </select>
                                                </div>
                                                <button type="submit" className="btn btn-primary btn-sm">+ Create User</button>
                                            </div>
                                        </form>
                                    )}
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Sample?</th><th>Status</th><th>Actions</th></tr></thead>
                                            <tbody>
                                                {data.users.map(u => (
                                                    <tr key={u.id}>
                                                        <td>
                                                            <strong>{u.full_name}</strong>
                                                            {u.is_super_admin && <span className="badge badge-test" style={{ marginLeft: '0.4rem' }}>👑 Super Admin</span>}
                                                        </td>
                                                        <td>{u.email}</td>
                                                        <td>{u.phone || '—'}</td>
                                                        <td>
                                                            {isSuperAdmin && !u.is_super_admin ? (
                                                                <select className="form-control" style={{ maxWidth: '130px', padding: '0.25rem 0.4rem' }} value={u.role_name} onChange={(e) => handleChangeUserRole(u.id, e.target.value)}>
                                                                    <option value="customer">customer</option>
                                                                    <option value="farmer">farmer</option>
                                                                    <option value="delivery">delivery</option>
                                                                    <option value="admin">admin</option>
                                                                </select>
                                                            ) : (
                                                                <span className="badge badge-info">{u.role_name}</span>
                                                            )}
                                                        </td>
                                                        <td>{u.is_sample_data ? <span className="badge badge-neutral">Sample</span> : 'Registered'}</td>
                                                        <td>{u.is_active ? <span className="badge badge-success">Active</span> : <span className="badge badge-danger">Disabled</span>}</td>
                                                        <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                            {u.is_super_admin ? (
                                                                <span className="badge badge-test">Protected</span>
                                                            ) : (
                                                                <>
                                                                    {(isSuperAdmin || u.role_name !== 'admin') && (
                                                                        <button type="button" className="btn btn-sm btn-outline" onClick={() => toggleUser(u.id, u.is_active)}>
                                                                            {u.is_active ? 'Disable' : 'Enable'}
                                                                        </button>
                                                                    )}
                                                                    {isSuperAdmin && (
                                                                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteUser(u)}>
                                                                            Delete
                                                                        </button>
                                                                    )}
                                                                </>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'verify-farmers' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Approve, Reject or Suspend Farmer &amp; Delivery Accounts (FR-03)</h1></div>
                                    <h3 style={{ marginBottom: '0.65rem', color: 'var(--secondary)' }}>Farmer Accounts</h3>
                                    <div className="table-wrap" style={{ marginBottom: '1.5rem' }}>
                                        <table className="data-table">
                                            <thead><tr><th>Farm Name</th><th>Owner</th><th>Location</th><th>ID Doc</th><th>Status</th><th>Actions</th></tr></thead>
                                            <tbody>
                                                {data.farmers.map(f => (
                                                    <tr key={f.id}>
                                                        <td><strong>{f.farm_name}</strong></td>
                                                        <td>{f.user?.full_name || ''}<br /><small>{f.user?.email || ''}</small></td>
                                                        <td>{f.farm_location}</td>
                                                        <td>{f.id_document_number || '—'}</td>
                                                        <td><StatusBadge status={f.verification_status} /></td>
                                                        <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                            <button type="button" className="btn btn-sm btn-primary" onClick={() => verifyFarmer(f.id, 'verified')}>Approve</button>
                                                            <button type="button" className="btn btn-sm btn-danger" onClick={() => verifyFarmer(f.id, 'rejected')}>Reject / Suspend</button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <h3 style={{ marginBottom: '0.65rem', color: 'var(--secondary)' }}>Delivery Personnel Accounts</h3>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Name</th><th>Vehicle</th><th>Plate</th><th>Deliveries</th><th>Status</th><th>Actions</th></tr></thead>
                                            <tbody>
                                                {data.deliveryPeople.map(d => (
                                                    <tr key={d.id}>
                                                        <td><strong>{d.user?.full_name || ''}</strong><br /><small>{d.user?.email || d.user?.phone || ''}</small></td>
                                                        <td>{d.vehicle_type}</td>
                                                        <td>{d.plate_number || '—'}</td>
                                                        <td>{d.total_deliveries}</td>
                                                        <td><StatusBadge status={d.verification_status} /></td>
                                                        <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                            <button type="button" className="btn btn-sm btn-primary" onClick={() => verifyDelivery(d.id, 'verified')}>Approve</button>
                                                            <button type="button" className="btn btn-sm btn-danger" onClick={() => verifyDelivery(d.id, 'rejected')}>Reject / Suspend</button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'products' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Monitor All Agricultural Products</h1></div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Product</th><th>Farmer</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Action</th></tr></thead>
                                            <tbody>
                                                {data.products.map(p => (
                                                    <tr key={p.id}>
                                                        <td><strong>{p.name}</strong> {p.is_sample_data && <span className="badge badge-neutral">Sample</span>}</td>
                                                        <td>{p.farmer?.farm_name || ''}</td>
                                                        <td>{p.category?.name || ''}</td>
                                                        <td>{formatEtb(p.price_etb)} / {p.unit}</td>
                                                        <td>{p.available_quantity}</td>
                                                        <td>{p.is_available ? <span className="badge badge-success">Available</span> : <span className="badge badge-neutral">Hidden</span>}</td>
                                                        <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                            <button type="button" className="btn btn-sm btn-outline" onClick={() => toggleProduct(p.id, p.is_available)}>
                                                                {p.is_available ? 'Disable' : 'Enable'}
                                                            </button>
                                                            {isSuperAdmin && (
                                                                <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteEntity(`/api/admin/products/${encodeURIComponent(p.id)}`, 'Product')}>
                                                                    Delete
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'categories' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Manage Product Categories</h1></div>
                                    <form className="card" style={{ marginBottom: '1.25rem', maxWidth: '720px' }} onSubmit={handleAddCategory}>
                                        <div className="form-row">
                                            <div className="form-group"><label>Category Name *</label><input type="text" className="form-control" value={catName} onChange={(e) => setCatName(e.target.value)} required /></div>
                                            <div className="form-group"><label>Slug *</label><input type="text" className="form-control" value={catSlug} onChange={(e) => setCatSlug(e.target.value)} required placeholder="e.g., herbs" /></div>
                                        </div>
                                        <div className="form-row">
                                            <div className="form-group"><label>Afaan Oromo Name</label><input type="text" className="form-control" value={catOm} onChange={(e) => setCatOm(e.target.value)} /></div>
                                            <div className="form-group"><label>Amharic Name</label><input type="text" className="form-control" value={catAm} onChange={(e) => setCatAm(e.target.value)} /></div>
                                        </div>
                                        <div className="form-row">
                                            <div className="form-group"><label>Icon Emoji</label><input type="text" className="form-control" value={catIcon} onChange={(e) => setCatIcon(e.target.value)} /></div>
                                            <div className="form-group"><label>Description</label><input type="text" className="form-control" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} /></div>
                                        </div>
                                        <button type="submit" className="btn btn-primary btn-sm">Add Category</button>
                                    </form>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Icon</th><th>Name</th><th>Afaan Oromo</th><th>Amharic</th><th>Slug</th><th>Status</th>{isSuperAdmin && <th>Action</th>}</tr></thead>
                                            <tbody>
                                                {data.categories.map(c => (
                                                    <tr key={c.id}>
                                                        <td>{c.icon || '🌱'}</td><td><strong>{c.name}</strong></td><td>{c.name_om || '—'}</td><td>{c.name_am || '—'}</td>
                                                        <td><code>{c.slug}</code></td>
                                                        <td>{c.is_active ? <span className="badge badge-success">Active</span> : <span className="badge badge-danger">Inactive</span>}</td>
                                                        {isSuperAdmin && (
                                                            <td>
                                                                <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteEntity(`/api/admin/categories/${encodeURIComponent(c.id)}`, 'Category')}>
                                                                    Delete
                                                                </button>
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'orders' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Monitor All Orders</h1></div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Order #</th><th>Customer</th><th>Kebele</th><th>Total</th><th>Order Status</th><th>Payment</th><th>Created</th>{isSuperAdmin && <th>Super Admin CRUD</th>}</tr></thead>
                                            <tbody>
                                                {data.orders.map(o => (
                                                    <tr key={o.id}>
                                                        <td><strong>{o.order_number}</strong></td>
                                                        <td>{o.customer_name}<br /><small>{o.customer_phone}</small></td>
                                                        <td>{o.kebele?.name || ''}</td>
                                                        <td><strong>{formatEtb(o.total_etb)}</strong></td>
                                                        <td><StatusBadge status={o.order_status} /></td>
                                                        <td><StatusBadge status={o.payment_status} /></td>
                                                        <td>{formatDate(o.created_at)}</td>
                                                        {isSuperAdmin && (
                                                            <td style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                                                                <select className="form-control" style={{ maxWidth: '140px', padding: '0.25rem 0.4rem' }} value={o.order_status} onChange={(e) => handleOrderStatusAdmin(o.id, e.target.value)}>
                                                                    {['pending', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled', 'rejected'].map(st => (
                                                                        <option key={st} value={st}>{st}</option>
                                                                    ))}
                                                                </select>
                                                                <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteEntity(`/api/admin/orders/${encodeURIComponent(o.id)}`, 'Order')}>Delete</button>
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'deliveries' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Manage Delivery Assignments</h1></div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Order #</th><th>Customer</th><th>Kebele</th><th>Status</th><th>Assigned Courier</th><th>Assign</th></tr></thead>
                                            <tbody>
                                                {data.assignments.map(a => (
                                                    <tr key={a.id}>
                                                        <td><strong>{a.order?.order_number || ''}</strong></td>
                                                        <td>{a.order?.customer_name || ''}</td>
                                                        <td>{a.order?.kebele?.name || ''}</td>
                                                        <td><StatusBadge status={a.status} /></td>
                                                        <td>{a.delivery_person?.user?.full_name || 'Unassigned'}</td>
                                                        <td>
                                                            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                                                                <select
                                                                    className="form-control"
                                                                    style={{ maxWidth: '190px' }}
                                                                    value={assignSelections[a.id] || ''}
                                                                    onChange={(e) => setAssignSelections(s => ({ ...s, [a.id]: e.target.value }))}
                                                                >
                                                                    <option value="">-- Choose Courier --</option>
                                                                    {data.deliveryPeople.map(d => (
                                                                        <option key={d.id} value={d.id}>{d.user?.full_name || 'Courier'} ({d.vehicle_type})</option>
                                                                    ))}
                                                                </select>
                                                                <button type="button" className="btn btn-sm btn-primary" onClick={() => handleAssignDelivery(a.id)}>Assign</button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'payments' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header">
                                        <h1>Monitor Payments</h1>
                                        <span className="badge badge-test">TEST SANDBOX TRANSACTIONS</span>
                                    </div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Order #</th><th>Tx Ref</th><th>Method</th><th>Amount</th><th>Status</th><th>Mode</th><th>Date</th></tr></thead>
                                            <tbody>
                                                {data.payments.map(p => (
                                                    <tr key={p.id}>
                                                        <td>{p.order?.order_number || ''}</td>
                                                        <td><code>{p.tx_ref}</code></td>
                                                        <td>{p.payment_method.replace(/_/g, ' ')}</td>
                                                        <td><strong>{formatEtb(p.amount_etb)}</strong></td>
                                                        <td><StatusBadge status={p.status} /></td>
                                                        <td><span className="badge badge-test">{p.is_test_mode ? 'TEST MODE' : 'LIVE'}</span></td>
                                                        <td>{formatDate(p.created_at)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'ledger' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header">
                                        <h1>Internal Wallet Ledger</h1>
                                        <span className="badge badge-test">TEST MODE ONLY</span>
                                    </div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>User</th><th>Order #</th><th>Type</th><th>Amount</th><th>Balance After</th><th>Description</th><th>Date</th></tr></thead>
                                            <tbody>
                                                {data.ledger.map(l => (
                                                    <tr key={l.id}>
                                                        <td>{l.user?.full_name || ''}</td>
                                                        <td>{l.order?.order_number || '—'}</td>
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
                                </section>
                            )}

                            {activeTab === 'reports' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header">
                                        <h1>Sales, Order &amp; Farmer Reports</h1>
                                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <button type="button" className="btn btn-sm btn-primary" onClick={() => downloadCsv('chiro-admin-sales-report.csv', [['OrderNumber', 'Subtotal_ETB', 'DeliveryFee_ETB', 'Total_ETB', 'OrderStatus', 'PaymentMethod', 'PaymentStatus', 'Date'], ...data.orders.map(o => [o.order_number, o.subtotal_etb, o.delivery_fee_etb, o.total_etb, o.order_status, o.payment_method, o.payment_status, o.created_at])])}>
                                                ⬇ Sales CSV
                                            </button>
                                            <button type="button" className="btn btn-sm btn-outline" onClick={() => downloadCsv('chiro-admin-orders-report.csv', [['OrderNumber', 'Customer', 'Phone', 'Kebele', 'Address', 'Status', 'Total_ETB'], ...data.orders.map(o => [o.order_number, o.customer_name, o.customer_phone, o.kebele?.name || '', o.delivery_address, o.order_status, o.total_etb])])}>
                                                ⬇ Orders CSV
                                            </button>
                                            <button type="button" className="btn btn-sm btn-outline" onClick={() => downloadCsv('chiro-admin-farmers-report.csv', [['FarmName', 'Owner', 'Location', 'VerificationStatus', 'PublishedProducts'], ...data.farmers.map(f => [f.farm_name, f.user?.full_name || '', f.farm_location, f.verification_status, data.products.filter(p => p.farmer_id === f.id).length])])}>
                                                ⬇ Farmers CSV
                                            </button>
                                            <button type="button" className="btn btn-sm btn-accent" onClick={handleExportBackup}>
                                                💾 Export DB Backup (JSON)
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ display: 'grid', gap: '1.25rem' }}>
                                        <div className="card">
                                            <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>Sales Summary by Chiro City Kebele</h3>
                                            <div className="table-wrap">
                                                <table className="data-table">
                                                    <thead><tr><th>Kebele</th><th>Total Sales (ETB)</th></tr></thead>
                                                    <tbody>
                                                        {Object.entries(byKebele).length ? Object.entries(byKebele).map(([k, v]) => (
                                                            <tr key={k}><td>{k}</td><td><strong>{formatEtb(v)}</strong></td></tr>
                                                        )) : <tr><td colSpan={2}>No sales data yet.</td></tr>}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                        <div className="card">
                                            <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>Farmer Verification &amp; Product Count Report</h3>
                                            <div className="table-wrap">
                                                <table className="data-table">
                                                    <thead><tr><th>Farm Name</th><th>Location</th><th>Status</th><th>Published Products</th></tr></thead>
                                                    <tbody>
                                                        {data.farmers.map(f => (
                                                            <tr key={f.id}>
                                                                <td>{f.farm_name}</td><td>{f.farm_location}</td><td><StatusBadge status={f.verification_status} /></td>
                                                                <td>{data.products.filter(p => p.farmer_id === f.id).length}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                        <div className="card">
                                            <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>Settlement Records (Test Mode)</h3>
                                            <div className="table-wrap">
                                                <table className="data-table">
                                                    <thead><tr><th>Recipient</th><th>Role</th><th>Order #</th><th>Net (ETB)</th><th>Status</th></tr></thead>
                                                    <tbody>
                                                        {(data.settlements || []).length ? data.settlements.map(s => (
                                                            <tr key={s.id}>
                                                                <td>{s.recipient?.full_name || ''}</td>
                                                                <td>{s.recipient_role}</td>
                                                                <td>{s.order?.order_number || ''}</td>
                                                                <td><strong>{formatEtb(s.net_amount_etb)}</strong></td>
                                                                <td><StatusBadge status={s.status} /></td>
                                                            </tr>
                                                        )) : <tr><td colSpan={5}>No settlement records yet.</td></tr>}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'feedback' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Customer Feedback &amp; Ratings</h1></div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead><tr><th>Customer</th><th>Product</th><th>Farmer</th><th>Rating</th><th>Comment</th><th>Date</th>{isSuperAdmin && <th>Action</th>}</tr></thead>
                                            <tbody>
                                                {data.reviews.length ? data.reviews.map(r => (
                                                    <tr key={r.id}>
                                                        <td>{r.customer?.full_name || ''}</td>
                                                        <td>{r.product?.name || ''}</td>
                                                        <td>{r.farmer?.farm_name || ''}</td>
                                                        <td>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</td>
                                                        <td>{r.comment || ''}</td>
                                                        <td>{formatDate(r.created_at)}</td>
                                                        {isSuperAdmin && (
                                                            <td>
                                                                <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteEntity(`/api/admin/reviews/${encodeURIComponent(r.id)}`, 'Review')}>Delete</button>
                                                            </td>
                                                        )}
                                                    </tr>
                                                )) : <tr><td colSpan={isSuperAdmin ? 7 : 6}>No customer reviews yet.</td></tr>}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {activeTab === 'settings' && (
                                <section className="tab-panel active">
                                    <div className="dashboard-header"><h1>Configurable Chiro City Kebeles &amp; System Settings</h1></div>
                                    <form className="card" style={{ marginBottom: '1.25rem', maxWidth: '760px' }} onSubmit={handleAddKebele}>
                                        <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>Add Configurable Chiro City Kebele</h3>
                                        <div className="form-row">
                                            <div className="form-group"><label>Kebele Name *</label><input type="text" className="form-control" value={kebName} onChange={(e) => setKebName(e.target.value)} required placeholder="Official Chiro Kebele Name" /></div>
                                            <div className="form-group"><label>Delivery Fee (ETB) *</label><input type="number" className="form-control" value={kebFee} onChange={(e) => setKebFee(e.target.value)} min="0" step="1" required /></div>
                                        </div>
                                        <div className="form-row">
                                            <div className="form-group"><label>Afaan Oromo Name</label><input type="text" className="form-control" value={kebOm} onChange={(e) => setKebOm(e.target.value)} /></div>
                                            <div className="form-group"><label>Amharic Name</label><input type="text" className="form-control" value={kebAm} onChange={(e) => setKebAm(e.target.value)} /></div>
                                        </div>
                                        <div className="form-row">
                                            <div className="form-group"><label>Estimated Minutes</label><input type="number" className="form-control" value={kebMin} onChange={(e) => setKebMin(e.target.value)} min="5" /></div>
                                            <div className="form-group"><label>Zone Description</label><input type="text" className="form-control" value={kebDesc} onChange={(e) => setKebDesc(e.target.value)} /></div>
                                        </div>
                                        <button type="submit" className="btn btn-primary btn-sm">Add Kebele</button>
                                    </form>
                                    <div className="table-wrap" style={{ marginBottom: '1.25rem' }}>
                                        <table className="data-table">
                                            <thead><tr><th>Kebele Name</th><th>Delivery Fee</th><th>Est. Time</th><th>Status</th><th>Action</th></tr></thead>
                                            <tbody>
                                                {data.kebeles.map(k => (
                                                    <tr key={k.id}>
                                                        <td><strong>{k.name}</strong><br /><small style={{ color: 'var(--text-muted)' }}>{k.zone_description || ''}</small></td>
                                                        <td>{formatEtb(k.delivery_fee)}</td>
                                                        <td>{k.estimated_minutes} min</td>
                                                        <td>{k.is_active ? <span className="badge badge-success">Active</span> : <span className="badge badge-danger">Inactive</span>}</td>
                                                        <td style={{ display: 'flex', gap: '0.35rem' }}>
                                                            <button type="button" className="btn btn-sm btn-outline" onClick={() => toggleKebele(k.id, k.is_active)}>
                                                                {k.is_active ? 'Disable' : 'Enable'}
                                                            </button>
                                                            {isSuperAdmin && (
                                                                <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteEntity(`/api/admin/kebeles/${encodeURIComponent(k.id)}`, 'Kebele')}>
                                                                    Delete
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="card">
                                        <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>System Settings</h3>
                                        {data.settings.map(s => (
                                            <div key={s.key} style={{ padding: '0.6rem 0', borderBottom: '1px solid var(--border)' }}>
                                                <strong>{s.key}</strong> — <small style={{ color: 'var(--text-muted)' }}>{s.description || ''}</small>
                                                <pre style={{ background: 'var(--bg-body)', padding: '0.5rem', borderRadius: '6px', marginTop: '0.35rem', overflowX: 'auto', fontSize: '0.8rem' }}>
                                                    {JSON.stringify(s.value, null, 2)}
                                                </pre>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}
                        </>
                    ) : null}
                </main>
            </div>
        </>
    );
}
