import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Footer from '../components/Footer';
import Navbar from '../components/Navbar';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../services/api';
import { formatDate, formatEtb } from '../utils/formatters';

export default function ProductDetailsPage() {
    const { id } = useParams();
    const { addToCart } = useCart();
    const { localizedField } = useLanguage();

    const [product, setProduct] = useState(null);
    const [reviews, setReviews] = useState([]);
    const [qty, setQty] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadDetail = () => {
        setLoading(true);
        setError('');
        apiRequest(`/api/products/${encodeURIComponent(id)}`)
            .then(res => {
                setProduct(res.product);
                setReviews(res.reviews || []);
            })
            .catch(err => setError(err.message))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        loadDetail();
    }, [id]);

    return (
        <>
            <Navbar />
            <main className="section">
                <div className="container">
                    <Link to="/products" className="btn btn-outline btn-sm" style={{ marginBottom: '1.25rem' }}>
                        ← Back to Fresh Produce
                    </Link>

                    {loading ? (
                        <div className="loading-box"><div className="spinner" /></div>
                    ) : error ? (
                        <div className="alert alert-danger" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>{error}</span>
                            <button type="button" className="btn btn-sm btn-outline" onClick={loadDetail}>↻ Retry</button>
                        </div>
                    ) : product ? (
                        <>
                            <div className="split-layout">
                                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                                    <img
                                        src={product.image_url || '/assets/images/products/default-produce.svg'}
                                        alt={localizedField(product, 'name')}
                                        style={{ width: '100%', maxHeight: '420px', objectFit: 'cover' }}
                                        onError={(e) => { e.currentTarget.src = '/assets/images/products/default-produce.svg'; }}
                                    />
                                </div>
                                <div className="card">
                                    <span className="badge badge-success">
                                        {product.category?.icon || '🌱'} {localizedField(product.category, 'name')}
                                    </span>
                                    <h1 style={{ margin: '0.65rem 0 0.35rem', color: 'var(--secondary)' }}>
                                        {localizedField(product, 'name')}
                                    </h1>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '1rem' }}>
                                        Supplied by <strong>{product.farmer?.farm_name || 'Verified Farmer'}</strong> ({product.farmer?.farm_location || 'Chiro Area'})
                                    </p>
                                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)', marginBottom: '1rem' }}>
                                        {formatEtb(product.price_etb)} <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)', fontWeight: 600 }}>/ {product.unit}</span>
                                    </div>
                                    <p style={{ marginBottom: '1rem' }}>{product.description}</p>
                                    <div className="alert alert-info" style={{ fontSize: '0.88rem' }}>
                                        <div><strong>Available Stock:</strong> {product.available_quantity} {product.unit}</div>
                                        <div><strong>Harvest Date:</strong> {product.harvest_date || 'Recent harvest'}</div>
                                        <div><strong>Harvest Information:</strong> {product.harvest_info || 'Freshly harvested in Chiro area'}</div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1.25rem' }}>
                                        <input
                                            type="number"
                                            className="form-control"
                                            value={qty}
                                            min="0.5"
                                            step="0.5"
                                            max={product.available_quantity}
                                            onChange={(e) => setQty(Number(e.target.value))}
                                            style={{ maxWidth: '110px' }}
                                        />
                                        <button type="button" className="btn btn-primary" onClick={() => addToCart(product, qty)}>
                                            🛒 Add to Cart
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="card" style={{ marginTop: '2rem' }}>
                                <h2 style={{ marginBottom: '1rem', color: 'var(--secondary)' }}>
                                    Customer Reviews ({reviews.length})
                                </h2>
                                {reviews.length ? reviews.map(r => (
                                    <div key={r.id} style={{ padding: '0.75rem 0', borderBottom: '1px solid var(--border)' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <strong>{r.customer?.full_name || 'Customer'}</strong>
                                            <span>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                                        </div>
                                        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>{r.comment || ''}</p>
                                        <small style={{ color: 'var(--text-light)' }}>{formatDate(r.created_at)}</small>
                                    </div>
                                )) : (
                                    <p style={{ color: 'var(--text-muted)' }}>No customer reviews yet for this product.</p>
                                )}
                            </div>
                        </>
                    ) : null}
                </div>
            </main>
            <Footer />
        </>
    );
}
