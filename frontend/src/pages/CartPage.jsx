import { Link } from 'react-router-dom';
import Footer from '../components/Footer';
import Navbar from '../components/Navbar';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { formatEtb } from '../utils/formatters';

export default function CartPage() {
    const { items, subtotal, updateQuantity, removeItem, clearCart } = useCart();
    const { t } = useLanguage();
    const { confirmDialog } = useToast();

    const handleClear = async () => {
        const ok = await confirmDialog({
            title: 'Clear Shopping Cart',
            message: 'Remove all items from your shopping cart?',
            confirmText: 'Clear Cart',
            danger: true
        });
        if (ok) await clearCart();
    };

    return (
        <>
            <Navbar />
            <main className="section">
                <div className="container">
                    <div className="section-header">
                        <div>
                            <h1>{t('nav_cart', 'Shopping Cart')}</h1>
                            <p>Review your fresh produce selection before choosing your Chiro City delivery kebele.</p>
                        </div>
                        <Link to="/products" className="btn btn-outline btn-sm">← Continue Shopping</Link>
                    </div>

                    {!items.length ? (
                        <div className="empty-state">
                            <div className="empty-icon">🛒</div>
                            <h3>{t('empty_cart', 'Your shopping cart is empty.')}</h3>
                            <p style={{ margin: '0.5rem 0 1rem' }}>Add fresh vegetables, fruits, or root crops from Chiro City farmers.</p>
                            <Link to="/products" className="btn btn-primary">{t('hero_cta_browse', 'Browse Fresh Produce')}</Link>
                        </div>
                    ) : (
                        <div className="split-layout">
                            <div className="table-wrap">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Product</th>
                                            <th>Unit Price</th>
                                            <th>Quantity</th>
                                            <th>Line Total</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map(item => (
                                            <tr key={item.product_id}>
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                        <img src={item.image_url} alt={item.name} style={{ width: '52px', height: '52px', borderRadius: '8px', objectFit: 'cover' }} />
                                                        <div>
                                                            <strong>{item.name}</strong>
                                                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{item.farm_name || 'Verified Farmer'}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>{formatEtb(item.price_etb)} / {item.unit}</td>
                                                <td>
                                                    <div className="qty-stepper">
                                                        <button type="button" onClick={() => updateQuantity(item.product_id, Number(item.quantity) - 1)}>−</button>
                                                        <span>{item.quantity}</span>
                                                        <button type="button" onClick={() => updateQuantity(item.product_id, Number(item.quantity) + 1)}>+</button>
                                                    </div>
                                                </td>
                                                <td><strong>{formatEtb(Number(item.price_etb) * Number(item.quantity))}</strong></td>
                                                <td>
                                                    <button type="button" className="btn btn-sm btn-danger" onClick={() => removeItem(item.product_id)}>
                                                        Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="card">
                                <h3 style={{ marginBottom: '1rem', color: 'var(--secondary)' }}>Order Summary</h3>
                                <div className="summary-line"><span>Items Subtotal</span><strong>{formatEtb(subtotal)}</strong></div>
                                <div className="summary-line"><span>Delivery Fee</span><span>Calculated by Kebele at Checkout</span></div>
                                <div className="summary-total"><span>Estimated Subtotal</span><span>{formatEtb(subtotal)}</span></div>
                                <div style={{ display: 'grid', gap: '0.65rem', marginTop: '1.25rem' }}>
                                    <Link to="/checkout" className="btn btn-primary btn-block">{t('btn_checkout', 'Proceed to Checkout')}</Link>
                                    <button type="button" className="btn btn-outline btn-block" onClick={handleClear}>Clear Cart</button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </main>
            <Footer />
        </>
    );
}
