import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { getDashboardPath } from '../utils/formatters';
import NotificationsModal from './NotificationsModal';

export default function Navbar({ subtitleOverride = null, hideMainLinks = false }) {
    const { profile, signOut } = useAuth();
    const { cartCount, isOnline, queuedOrders, syncOfflineOrders } = useCart();
    const { lang, setLanguage, t } = useLanguage();
    const { showToast } = useToast();
    const navigate = useNavigate();

    const [menuOpen, setMenuOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [installPrompt, setInstallPrompt] = useState(null);

    useEffect(() => {
        const handler = (e) => {
            e.preventDefault();
            setInstallPrompt(e);
        };
        window.addEventListener('beforeinstallprompt', handler);
        return () => window.removeEventListener('beforeinstallprompt', handler);
    }, []);

    useEffect(() => {
        if (!profile) {
            setUnreadCount(0);
            return;
        }
        apiRequest('/api/notifications')
            .then(res => setUnreadCount((res.notifications || []).filter(n => !n.is_read).length))
            .catch(() => setUnreadCount(0));
    }, [profile]);

    const handleInstall = async () => {
        if (!installPrompt) return;
        installPrompt.prompt();
        await installPrompt.userChoice;
        setInstallPrompt(null);
    };

    const handleLogout = async () => {
        await signOut();
        showToast('Signed out.');
        navigate('/');
    };

    const pendingOfflineCount = queuedOrders.filter(o => o.sync_status === 'PENDING_SERVER_VALIDATION').length;

    return (
        <>
            <header className="site-header">
                <div className="container navbar">
                    <Link to="/" className="brand">
                        <span className="brand-mark">🌿</span>
                        <span>
                            <span>{t('brand_title', 'chirofreshdelivery')}</span>
                            <small>{subtitleOverride || t('brand_subtitle', 'Oda Bultum University • Chiro City')}</small>
                        </span>
                    </Link>

                    {!hideMainLinks && (
                        <>
                            <button type="button" className="nav-toggle" aria-label="Menu" onClick={() => setMenuOpen(o => !o)}>
                                ☰
                            </button>
                            <ul className={`nav-links ${menuOpen ? 'open' : ''}`}>
                                <li><NavLink to="/" end onClick={() => setMenuOpen(false)}>{t('nav_home', 'Home')}</NavLink></li>
                                <li><NavLink to="/products" onClick={() => setMenuOpen(false)}>{t('nav_products', 'Fresh Produce')}</NavLink></li>
                                <li><NavLink to="/cart" onClick={() => setMenuOpen(false)}>{t('nav_cart', 'Cart')}</NavLink></li>
                            </ul>
                        </>
                    )}

                    <div className="nav-actions">
                        <select className="lang-select" aria-label="Language selector" value={lang} onChange={(e) => setLanguage(e.target.value)}>
                            <option value="en">English</option>
                            <option value="om">Afaan Oromo</option>
                            <option value="am">አማርኛ</option>
                        </select>

                        {installPrompt && (
                            <button type="button" className="btn btn-sm btn-outline" onClick={handleInstall}>
                                {t('btn_install_app', 'Install App')}
                            </button>
                        )}

                        {!hideMainLinks && (
                            <Link to="/cart" className="cart-pill" aria-label="Shopping Cart">
                                🛒 <span className="cart-badge">{cartCount}</span>
                            </Link>
                        )}

                        {profile ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <button type="button" className="notif-bell" title="Notifications" onClick={() => setNotifOpen(true)}>
                                    🔔 {unreadCount > 0 && <span className="notif-count">{unreadCount}</span>}
                                </button>
                                <Link to={getDashboardPath(profile.role_name)} className="btn btn-outline btn-sm">
                                    {t('nav_dashboard', 'Dashboard')}
                                </Link>
                                <button type="button" className="btn btn-primary btn-sm" onClick={handleLogout}>
                                    {t('nav_logout', 'Sign Out')}
                                </button>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Link to="/login" className="btn btn-outline btn-sm">{t('nav_login', 'Sign In')}</Link>
                                <Link to="/register" className="btn btn-primary btn-sm">{t('nav_register', 'Register')}</Link>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {(!isOnline || pendingOfflineCount > 0) && (
                <div className="sync-banner">
                    {!isOnline ? (
                        <span>📡 {t('offline_banner', 'You are currently offline. Cached products remain browsable, and orders will queue in IndexedDB until you reconnect.')}</span>
                    ) : (
                        <>
                            <span>🔄 {t('sync_pending', 'Pending offline orders queued for synchronization:')} <strong>{pendingOfflineCount}</strong></span>
                            <button type="button" className="btn btn-sm btn-primary" onClick={syncOfflineOrders}>
                                {t('sync_now', 'Sync Now')}
                            </button>
                        </>
                    )}
                </div>
            )}

            <NotificationsModal open={notifOpen} onClose={() => setNotifOpen(false)} onUnreadChange={setUnreadCount} />
        </>
    );
}
