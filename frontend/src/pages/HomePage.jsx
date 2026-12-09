import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Footer from '../components/Footer';
import Navbar from '../components/Navbar';
import ProductCard from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../services/api';
import { cacheCatalogItem, getCachedCatalogItem } from '../services/offlineDb';
import { supabase } from '../services/supabase';

export default function HomePage() {
    const { addToCart } = useCart();
    const { t, localizedField } = useLanguage();
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [farmerCount, setFarmerCount] = useState('—');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = async () => {
        setLoading(true);
        setError('');
        try {
            const [catRes, prodRes] = await Promise.all([
                apiRequest('/api/categories'),
                apiRequest('/api/products?limit=8')
            ]);
            const cats = catRes.categories || [];
            const prods = prodRes.products || [];
            setCategories(cats);
            setProducts(prods);
            await Promise.all([
                cacheCatalogItem('categories', cats),
                cacheCatalogItem('products', prods)
            ]);
        } catch (err) {
            const [cachedCats, cachedProds] = await Promise.all([
                getCachedCatalogItem('categories'),
                getCachedCatalogItem('products')
            ]);
            if (cachedCats) setCategories(cachedCats);
            if (cachedProds) setProducts(cachedProds);
            if (!cachedCats && !cachedProds) setError(err.message);
        } finally {
            setLoading(false);
        }

        try {
            const { count } = await supabase
                .from('farmer_profiles')
                .select('id', { count: 'exact', head: true })
                .eq('verification_status', 'verified');
            setFarmerCount(String(count ?? 0));
        } catch {
            setFarmerCount('Local');
        }
    };

    useEffect(() => {
        load();
    }, []);

    return (
        <>
            <Navbar />
            <main>
                <section className="hero">
                    <div className="container hero-grid">
                        <div>
                            <span className="hero-pill">{t('hero_badge', 'Farm-to-Door Fresh Produce • Chiro City')}</span>
                            <h1>{t('hero_title', 'Fresh Agricultural Produce Delivered Across Chiro City')}</h1>
                            <p>{t('hero_desc')}</p>
                            <div className="hero-cta">
                                <Link to="/products" className="btn btn-primary">{t('hero_cta_browse', 'Browse Fresh Produce')}</Link>
                                <Link to="/register?role=farmer" className="btn btn-accent">{t('hero_cta_farmer', 'Join as a Farmer')}</Link>
                            </div>
                            <div className="hero-metrics">
                                <div className="hero-metric">
                                    <strong>{farmerCount}</strong>
                                    <span>{t('hero_metric_1', 'Local Farmers')}</span>
                                </div>
                                <div className="hero-metric">
                                    <strong>5</strong>
                                    <span>{t('hero_metric_2', 'Fresh Categories')}</span>
                                </div>
                                <div className="hero-metric">
                                    <strong>PWA</strong>
                                    <span>{t('hero_metric_3', 'Offline Ready PWA')}</span>
                                </div>
                            </div>
                        </div>

                        <div className="hero-card">
                            <div className="hero-mosaic">
                                <Link to="/products?q=Tomato" className="hero-mini-item">
                                    <img src="/assets/images/products/tomato.svg" alt="Fresh Tomato" />
                                    <h4>Tomato</h4>
                                    <span>Vegetables</span>
                                </Link>
                                <Link to="/products?q=Avocado" className="hero-mini-item">
                                    <img src="/assets/images/products/avocado.svg" alt="Fresh Avocado" />
                                    <h4>Avocado</h4>
                                    <span>Fruits</span>
                                </Link>
                                <Link to="/products?q=Potato" className="hero-mini-item">
                                    <img src="/assets/images/products/potato.svg" alt="Fresh Potato" />
                                    <h4>Potato</h4>
                                    <span>Root Crops</span>
                                </Link>
                                <Link to="/products?q=Cabbage" className="hero-mini-item">
                                    <img src="/assets/images/products/cabbage.svg" alt="Fresh Cabbage" />
                                    <h4>Cabbage</h4>
                                    <span>Green Vegetables</span>
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="section">
                    <div className="container">
                        <div className="section-header">
                            <div>
                                <h2>{t('sec_categories_title', 'Agricultural Categories')}</h2>
                                <p>{t('sec_categories_sub')}</p>
                            </div>
                            <Link to="/products" className="btn btn-outline btn-sm">{t('cat_all', 'All Categories')}</Link>
                        </div>
                        {loading ? (
                            <div className="loading-box"><div className="spinner" /></div>
                        ) : error ? (
                            <div className="alert alert-warning" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                                <span>{error}</span>
                                <button type="button" className="btn btn-sm btn-outline" onClick={load}>↻ Retry</button>
                            </div>
                        ) : (
                            <div className="category-grid">
                                {categories.map(cat => (
                                    <Link key={cat.id} to={`/products?category=${encodeURIComponent(cat.id)}`} className="category-card">
                                        <div className="category-icon">{cat.icon || '🌱'}</div>
                                        <h3>{localizedField(cat, 'name')}</h3>
                                        <p>{cat.description || ''}</p>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                <section className="section" style={{ background: '#ffffff', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                    <div className="container">
                        <div className="section-header">
                            <div>
                                <h2>{t('sec_featured_title', 'Featured Fresh Produce')}</h2>
                                <p>{t('sec_featured_sub')}</p>
                            </div>
                            <Link to="/products" className="btn btn-primary btn-sm">{t('hero_cta_browse', 'Browse Fresh Produce')}</Link>
                        </div>
                        {loading ? (
                            <div className="loading-box"><div className="spinner" /></div>
                        ) : !products.length ? (
                            <div className="empty-state">
                                <div className="empty-icon">🌾</div>
                                <h3>No published products yet</h3>
                            </div>
                        ) : (
                            <div className="product-grid">
                                {products.slice(0, 8).map(p => (
                                    <ProductCard key={p.id} product={p} onAddToCart={(prod) => addToCart(prod, 1)} />
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                <section className="section">
                    <div className="container">
                        <div className="section-header">
                            <div>
                                <h2>{t('sec_how_title', 'How chirofreshdelivery Works')}</h2>
                                <p>{t('sec_how_sub')}</p>
                            </div>
                        </div>
                        <div className="steps-grid">
                            <div className="step-card"><div className="step-num">1</div><h3>{t('step_1_title')}</h3><p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.4rem' }}>{t('step_1_desc')}</p></div>
                            <div className="step-card"><div className="step-num">2</div><h3>{t('step_2_title')}</h3><p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.4rem' }}>{t('step_2_desc')}</p></div>
                            <div className="step-card"><div className="step-num">3</div><h3>{t('step_3_title')}</h3><p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.4rem' }}>{t('step_3_desc')}</p></div>
                            <div className="step-card"><div className="step-num">4</div><h3>{t('step_4_title')}</h3><p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.4rem' }}>{t('step_4_desc')}</p></div>
                        </div>
                    </div>
                </section>
            </main>
            <Footer />
        </>
    );
}
