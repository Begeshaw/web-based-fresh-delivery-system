import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { formatEtb } from '../utils/formatters';

export default function ProductCard({ product, onAddToCart }) {
    const { localizedField, t } = useLanguage();
    const catName = product.category ? localizedField(product.category, 'name') : '';
    const title = localizedField(product, 'name');
    const farmerName = product.farmer?.farm_name || product.farmer?.user?.full_name || 'Verified Chiro Farmer';
    const imgSrc = product.image_url || '/assets/images/products/default-produce.svg';

    return (
        <article className="product-card">
            <Link to={`/product/${encodeURIComponent(product.id)}`} className="product-thumb">
                <img
                    src={imgSrc}
                    alt={title}
                    loading="lazy"
                    onError={(e) => { e.currentTarget.src = '/assets/images/products/default-produce.svg'; }}
                />
                <span className="product-cat-tag">
                    {product.category?.icon || '🌱'} {catName}
                </span>
            </Link>
            <div className="product-body">
                <Link to={`/product/${encodeURIComponent(product.id)}`} className="product-title">
                    {title}
                </Link>
                <div className="product-farmer">🌾 {farmerName}</div>
                <p className="product-desc">{product.description}</p>
                <div className="product-meta">
                    <div className="product-price">
                        {formatEtb(product.price_etb)} <small>/ {product.unit}</small>
                    </div>
                    <div className="product-stock">
                        {product.available_quantity} {product.unit}
                    </div>
                </div>
                <div className="product-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onAddToCart(product)}>
                        🛒 {t('btn_add_cart', 'Add to Cart')}
                    </button>
                    <Link to={`/product/${encodeURIComponent(product.id)}`} className="btn btn-outline btn-sm">
                        {t('btn_view_details', 'Details')}
                    </Link>
                </div>
            </div>
        </article>
    );
}
