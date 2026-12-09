import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { formatDate, formatEtb } from '../utils/formatters';

export default function FarmerDashboard() {
    const { profile, farmerProfile: authFarmer, refreshAuth } = useAuth();
    const { showToast, confirmDialog } = useToast();

    const [activeTab, setActiveTab] = useState('overview');
    const [farmerProfile, setFarmerProfile] = useState(authFarmer);
    const [products, setProducts] = useState([]);
    const [orderItems, setOrderItems] = useState([]);
    const [settlements, setSettlements] = useState([]);
    const [walletLedger, setWalletLedger] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);

    // Product form
    const [editId, setEditId] = useState('');
    const [pName, setPName] = useState('');
    const [pNameOm, setPNameOm] = useState('');
    const [pNameAm, setPNameAm] = useState('');
    const [pCat, setPCat] = useState('');
    const [pUnit, setPUnit] = useState('kg');
    const [pPrice, setPPrice] = useState('');
    const [pQty, setPQty] = useState('');
    const [pHarvestDate, setPHarvestDate] = useState('');
    const [pHarvest, setPHarvest] = useState('');
    const [pDesc, setPDesc] = useState('');
    const [pImgUrl, setPImgUrl] = useState('');
    const [pFile, setPFile] = useState(null);
    const [savingProd, setSavingProd] = useState(false);

    // Profile form
    const [fpOwner, setFpOwner] = useState('');
    const [fpPhone, setFpPhone] = useState('');
    const [fpFarm, setFpFarm] = useState('');
    const [fpLoc, setFpLoc] = useState('');
    const [fpDoc, setFpDoc] = useState('');
    const [fpDesc, setFpDesc] = useState('');

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const [dash, catRes] = await Promise.all([
                apiRequest('/api/farmer/dashboard'),
                apiRequest('/api/categories')
            ]);
            setFarmerProfile(dash.farmerProfile);
            setProducts(dash.products || []);
            setOrderItems(dash.orderItems || []);
            setSettlements(dash.settlements || []);
            setWalletLedger(dash.walletLedger || []);
            const cats = catRes.categories || [];
            setCategories(cats);
            if (cats.length) setPCat(prev => prev || cats[0].id);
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
            setFpOwner(profile.full_name || '');
            setFpPhone(profile.phone || '');
        }
        if (farmerProfile) {
            setFpFarm(farmerProfile.farm_name || '');
            setFpLoc(farmerProfile.farm_location || '');
            setFpDoc(farmerProfile.id_document_number || '');
            setFpDesc(farmerProfile.description || '');
        }
    }, [profile, farmerProfile]);

    const resetProdForm = () => {
        setEditId('');
        setPName('');
        setPNameOm('');
        setPNameAm('');
        if (categories[0]) setPCat(categories[0].id);
        setPUnit('kg');
        setPPrice('');
        setPQty('');
        setPHarvestDate('');
        setPHarvest('');
        setPDesc('');
        setPImgUrl('');
        setPFile(null);
    };

    const startEdit = (prod) => {
        setEditId(prod.id);
        setPName(prod.name);
        setPNameOm(prod.name_om || '');
        setPNameAm(prod.name_am || '');
        setPCat(prod.category_id);
        setPUnit(prod.unit);
        setPPrice(String(prod.price_etb));
        setPQty(String(prod.available_quantity));
        setPHarvestDate(prod.harvest_date || '');
        setPHarvest(prod.harvest_info || '');
        setPDesc(prod.description);
        setPImgUrl(prod.image_url || '');
        setActiveTab('add-product');
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        setSavingProd(true);
        try {
            let finalImg = pImgUrl.trim();
            if (pFile) {
                const fd = new FormData();
                fd.append('image', pFile);
                const up = await apiRequest('/api/products/upload-image', { method: 'POST', body: fd });
                finalImg = up.image_url;
            }

            const payload = {
                category_id: pCat,
                name: pName.trim(),
                name_om: pNameOm.trim() || null,
                name_am: pNameAm.trim() || null,
                unit: pUnit,
                price_etb: Number(pPrice),
                available_quantity: Number(pQty),
                harvest_date: pHarvestDate || null,
                harvest_info: pHarvest.trim() || null,
                description: pDesc.trim(),
                image_url: finalImg || '/assets/images/products/default-produce.svg',
                is_available: Number(pQty) > 0
            };

            if (editId) {
                await apiRequest(`/api/products/${encodeURIComponent(editId)}`, { method: 'PATCH', body: JSON.stringify(payload) });
                showToast('Product updated!');
            } else {
                await apiRequest('/api/products', { method: 'POST', body: JSON.stringify(payload) });
                showToast('Product published!');
            }
            resetProdForm();
            setActiveTab('products');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setSavingProd(false);
        }
    };

    const handleToggleProduct = async (prod) => {
        try {
            await apiRequest(`/api/products/${encodeURIComponent(prod.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({ is_available: !prod.is_available })
            });
            showToast('Availability updated.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleDeleteProduct = async (id) => {
        const ok = await confirmDialog({
            title: 'Delete Product',
            message: 'Delete this product? Products referenced in existing orders cannot be deleted (pause availability instead).',
            confirmText: 'Delete',
            danger: true
        });
        if (!ok) return;
        try {
            await apiRequest(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
            showToast('Product deleted.');
            await loadAll();
        } catch (err) {
            showToast(err.message, 'warning');
        }
    };

    const handleOrderItemStatus = async (itemId, status) => {
        try {
            await apiRequest(`/api/farmer/order-items/${encodeURIComponent(itemId)}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });
            showToast(`Order item marked ${status.replace(/_/g, ' ')}.`);
            await loadAll();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/api/farmer/profile', {
                method: 'PATCH',
                body: JSON.stringify({
                    full_name: fpOwner.trim(),
                    phone: fpPhone.trim(),
                    farm_name: fpFarm.trim(),
                    farm_location: fpLoc.trim(),
                    id_document_number: fpDoc.trim(),
                    description: fpDesc.trim()
                })
            });
            await refreshAuth();
            await loadAll();
            showToast('Farmer profile updated.');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const exportCsv = () => {
        const rows = [['Date', 'Order', 'Product', 'Qty', 'Unit', 'Total_ETB', 'Status']];
        orderItems.forEach(i => rows.push([i.created_at, i.order?.order_number || '', i.product_name, i.quantity, i.unit, i.line_total_etb, i.farmer_status]));
        const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        a.download = 'chiro-farmer-sales-report.csv';
        a.click();
    };

    const isVerified = farmerProfile?.verification_status === 'verified';
    const pendingCount = orderItems.filter(i => i.farmer_status === 'pending').length;
    const grossSales = orderItems.filter(i => i.farmer_status !== 'rejected' && i.order?.order_status !== 'cancelled')
        .reduce((s, i) => s + Number(i.line_total_etb), 0);

    const tabs = [
        ['overview', '📊 Overview'],
        ['products', '🥬 My Products'],
        ['add-product', '➕ Add Product'],
        ['orders', '📦 Incoming Orders'],
        ['reports', '📈 Sales Reports'],
        ['settlements', '💳 Settlement Records'],
        ['profile', '👤 My Profile']
    ];

    const renderOrderList = (items) => !items.length ? (
        <div className="empty-state"><p>No incoming customer orders yet.</p></div>
    ) : items.map(oi => (
        <div key={oi.id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                    <strong>{oi.order?.order_number || ''}</strong> — {oi.product_name} × {oi.quantity} {oi.unit}
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                        Customer: {oi.order?.customer_name || ''} ({oi.order?.customer_phone || ''}) • {oi.order?.kebele?.name || ''}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                    <strong>{formatEtb(oi.line_total_etb)}</strong>
                    <StatusBadge status={oi.farmer_status} />
                </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
                {oi.farmer_status === 'pending' && (
                    <>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => handleOrderItemStatus(oi.id, 'accepted')}>Accept</button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleOrderItemStatus(oi.id, 'rejected')}>Reject</button>
                    </>
                )}
                {oi.farmer_status === 'accepted' && (
                    <button type="button" className="btn btn-sm btn-accent" onClick={() => handleOrderItemStatus(oi.id, 'preparing')}>Mark Preparing</button>
                )}
                {['accepted', 'preparing'].includes(oi.farmer_status) && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => handleOrderItemStatus(oi.id, 'ready_for_pickup')}>Ready for Pickup</button>
                )}
            </div>
        </div>
    ));

    return (
        <>
            <Navbar subtitleOverride="Farmer Portal" hideMainLinks />
            <div className="dashboard-shell">
                <aside className="dashboard-sidebar">
                    <div className="sidebar-profile">
                        <strong>{farmerProfile?.farm_name || 'My Farm'}</strong>
                        <small>Farmer • {farmerProfile?.verification_status || 'pending'}</small>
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
                    {!isVerified && farmerProfile && (
                        <div className="alert alert-warning">
                            <strong>Verification Status: {farmerProfile.verification_status.toUpperCase()}</strong> — An administrator must verify your farmer account before you can publish agricultural products to Chiro City customers.
                            {farmerProfile.rejection_reason && <><br />Reason: {farmerProfile.rejection_reason}</>}
                        </div>
                    )}

                    {loading && <div className="loading-box"><div className="spinner" /></div>}

                    {activeTab === 'overview' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Farmer Overview</h1></div>
                            <div className="kpi-grid">
                                <div className="kpi-card"><span>My Products</span><strong>{products.length}</strong></div>
                                <div className="kpi-card accent"><span>Pending Order Items</span><strong>{pendingCount}</strong></div>
                                <div className="kpi-card"><span>Total Order Items</span><strong>{orderItems.length}</strong></div>
                                <div className="kpi-card"><span>Gross Sales</span><strong>{formatEtb(grossSales)}</strong></div>
                            </div>
                            <div className="card">
                                <h3 style={{ marginBottom: '0.85rem', color: 'var(--secondary)' }}>Recent Incoming Order Items</h3>
                                <div style={{ display: 'grid', gap: '0.85rem' }}>{renderOrderList(orderItems.slice(0, 3))}</div>
                            </div>
                        </section>
                    )}

                    {activeTab === 'products' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>My Agricultural Products</h1>
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => { resetProdForm(); setActiveTab('add-product'); }}>
                                    + Add Product
                                </button>
                            </div>
                            <div className="table-wrap">
                                {products.length ? (
                                    <table className="data-table">
                                        <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
                                        <tbody>
                                            {products.map(p => (
                                                <tr key={p.id}>
                                                    <td><strong>{p.name}</strong><br /><small style={{ color: 'var(--text-muted)' }}>{p.harvest_info || ''}</small></td>
                                                    <td>{p.category?.name || ''}</td>
                                                    <td>{formatEtb(p.price_etb)} / {p.unit}</td>
                                                    <td>{p.available_quantity}</td>
                                                    <td>{p.is_available ? <span className="badge badge-success">Available</span> : <span className="badge badge-neutral">Unavailable</span>}</td>
                                                    <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                        <button type="button" className="btn btn-sm btn-outline" onClick={() => startEdit(p)}>Edit</button>
                                                        <button type="button" className="btn btn-sm btn-outline" onClick={() => handleToggleProduct(p)}>{p.is_available ? 'Pause' : 'Enable'}</button>
                                                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteProduct(p.id)}>Delete</button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="empty-state"><p>No products added yet.</p></div>
                                )}
                            </div>
                        </section>
                    )}

                    {activeTab === 'add-product' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>{editId ? `Edit Product: ${pName}` : 'Add New Agricultural Product'}</h1>
                            </div>
                            <form className="card" style={{ maxWidth: '720px' }} onSubmit={handleSaveProduct}>
                                <div className="form-row">
                                    <div className="form-group"><label>Product Name (English) *</label><input type="text" className="form-control" value={pName} onChange={(e) => setPName(e.target.value)} required placeholder="e.g., Tomato" /></div>
                                    <div className="form-group">
                                        <label>Category *</label>
                                        <select className="form-control" value={pCat} onChange={(e) => setPCat(e.target.value)} required>
                                            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div className="form-row">
                                    <div className="form-group"><label>Name in Afaan Oromo</label><input type="text" className="form-control" value={pNameOm} onChange={(e) => setPNameOm(e.target.value)} placeholder="e.g., Timaatima" /></div>
                                    <div className="form-group"><label>Name in Amharic</label><input type="text" className="form-control" value={pNameAm} onChange={(e) => setPNameAm(e.target.value)} placeholder="e.g., ቲማቲም" /></div>
                                </div>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label>Unit *</label>
                                        <select className="form-control" value={pUnit} onChange={(e) => setPUnit(e.target.value)} required>
                                            <option value="kg">kg</option><option value="bunch">bunch</option><option value="piece">piece</option><option value="crate">crate</option>
                                        </select>
                                    </div>
                                    <div className="form-group"><label>Price (ETB) *</label><input type="number" className="form-control" value={pPrice} onChange={(e) => setPPrice(e.target.value)} min="1" step="0.5" required /></div>
                                </div>
                                <div className="form-row">
                                    <div className="form-group"><label>Available Quantity *</label><input type="number" className="form-control" value={pQty} onChange={(e) => setPQty(e.target.value)} min="0" step="0.5" required /></div>
                                    <div className="form-group"><label>Harvest Date (FR-04)</label><input type="date" className="form-control" value={pHarvestDate} onChange={(e) => setPHarvestDate(e.target.value)} /></div>
                                </div>
                                <div className="form-group"><label>Harvest Information</label><input type="text" className="form-control" value={pHarvest} onChange={(e) => setPHarvest(e.target.value)} placeholder="e.g., Harvested this morning" /></div>
                                <div className="form-group"><label>Product Description *</label><textarea className="form-control" rows={3} value={pDesc} onChange={(e) => setPDesc(e.target.value)} required /></div>
                                <div className="form-row">
                                    <div className="form-group"><label>Upload Product Photo (JPG/PNG/WebP)</label><input type="file" className="form-control" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPFile(e.target.files?.[0] || null)} /></div>
                                    <div className="form-group"><label>Or Image URL</label><input type="text" className="form-control" value={pImgUrl} onChange={(e) => setPImgUrl(e.target.value)} placeholder="/assets/images/products/tomato.svg" /></div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <button type="submit" className="btn btn-primary" disabled={!isVerified || savingProd}>
                                        {savingProd ? 'Saving...' : 'Save Product'}
                                    </button>
                                    {editId && <button type="button" className="btn btn-outline" onClick={resetProdForm}>Cancel Edit</button>}
                                </div>
                            </form>
                        </section>
                    )}

                    {activeTab === 'orders' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Incoming Customer Orders</h1></div>
                            <div style={{ display: 'grid', gap: '1rem' }}>{renderOrderList(orderItems)}</div>
                        </section>
                    )}

                    {activeTab === 'reports' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Sales Reports</h1>
                                <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv}>⬇ Export CSV</button>
                            </div>
                            <div className="table-wrap">
                                <table className="data-table">
                                    <thead><tr><th>Date</th><th>Order #</th><th>Product</th><th>Qty</th><th>Line Total</th><th>Farmer Status</th></tr></thead>
                                    <tbody>
                                        {orderItems.map(oi => (
                                            <tr key={oi.id}>
                                                <td>{formatDate(oi.created_at)}</td>
                                                <td>{oi.order?.order_number || ''}</td>
                                                <td>{oi.product_name}</td>
                                                <td>{oi.quantity} {oi.unit}</td>
                                                <td>{formatEtb(oi.line_total_etb)}</td>
                                                <td><StatusBadge status={oi.farmer_status} /></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {activeTab === 'settlements' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header">
                                <h1>Settlement &amp; Test-Mode Wallet Records</h1>
                                <span className="badge badge-test">TEST MODE ONLY</span>
                            </div>
                            <div className="table-wrap" style={{ marginBottom: '1.25rem' }}>
                                <table className="data-table">
                                    <thead><tr><th>Order #</th><th>Gross (ETB)</th><th>Platform Fee (5%)</th><th>Net Settlement</th><th>Status</th><th>Date</th></tr></thead>
                                    <tbody>
                                        {settlements.length ? settlements.map(s => (
                                            <tr key={s.id}>
                                                <td>{s.order?.order_number || ''}</td>
                                                <td>{formatEtb(s.gross_amount_etb)}</td>
                                                <td>{formatEtb(s.platform_fee_etb)}</td>
                                                <td><strong>{formatEtb(s.net_amount_etb)}</strong></td>
                                                <td><StatusBadge status={s.status} /></td>
                                                <td>{formatDate(s.settled_at || s.created_at)}</td>
                                            </tr>
                                        )) : <tr><td colSpan={6}>No settlement records yet (generated upon delivery completion).</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                            <div className="card">
                                <h3 style={{ marginBottom: '0.75rem', color: 'var(--secondary)' }}>Test-Mode Wallet Ledger</h3>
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
                                ) : <p style={{ color: 'var(--text-muted)' }}>No wallet ledger transactions yet.</p>}
                            </div>
                        </section>
                    )}

                    {activeTab === 'profile' && (
                        <section className="tab-panel active">
                            <div className="dashboard-header"><h1>Farmer Profile</h1></div>
                            <form className="card" style={{ maxWidth: '640px' }} onSubmit={handleSaveProfile}>
                                <div className="form-row">
                                    <div className="form-group"><label>Owner Full Name</label><input type="text" className="form-control" value={fpOwner} onChange={(e) => setFpOwner(e.target.value)} required /></div>
                                    <div className="form-group"><label>Phone</label><input type="tel" className="form-control" value={fpPhone} onChange={(e) => setFpPhone(e.target.value)} /></div>
                                </div>
                                <div className="form-row">
                                    <div className="form-group"><label>Farm Name</label><input type="text" className="form-control" value={fpFarm} onChange={(e) => setFpFarm(e.target.value)} required /></div>
                                    <div className="form-group"><label>Farm Location</label><input type="text" className="form-control" value={fpLoc} onChange={(e) => setFpLoc(e.target.value)} required /></div>
                                </div>
                                <div className="form-group"><label>ID / License Reference</label><input type="text" className="form-control" value={fpDoc} onChange={(e) => setFpDoc(e.target.value)} /></div>
                                <div className="form-group"><label>Farm Description</label><textarea className="form-control" rows={3} value={fpDesc} onChange={(e) => setFpDesc(e.target.value)} /></div>
                                <button type="submit" className="btn btn-primary">Save Farmer Profile</button>
                            </form>
                        </section>
                    )}
                </main>
            </div>
        </>
    );
}
