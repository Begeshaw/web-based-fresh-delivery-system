import { getCurrentUserContext, getDashboardUrl, signOutUser } from './auth.js';
import { refreshCartBadge, syncGuestOfflineCartToDb } from './cart.js';
import { refreshNotificationBell, openNotificationsModal } from './notifications.js';
import { syncOfflineOrders } from './orders.js';
import { getQueuedOfflineOrders } from './offline-db.js';
import { applyLanguage, getSavedLanguage, t } from './translations.js';
import { showToast } from './utils.js';

let deferredInstallPrompt = null;

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/service-worker.js').catch(() => {
            // Non-blocking in restricted environments
        });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        document.querySelectorAll('[data-install-pwa]').forEach(btn => btn.classList.remove('hidden'));
    });
}

async function updateConnectivityAndSyncBanner() {
    let banner = document.getElementById('connectivity-sync-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'connectivity-sync-banner';
        banner.className = 'sync-banner hidden';
        const header = document.querySelector('.site-header');
        if (header && header.parentNode) {
            header.parentNode.insertBefore(banner, header.nextSibling);
        } else {
            document.body.prepend(banner);
        }
    }

    const queued = await getQueuedOfflineOrders();
    const pendingCount = queued.filter(o => o.sync_status === 'PENDING_SERVER_VALIDATION').length;

    if (!navigator.onLine) {
        banner.classList.remove('hidden');
        banner.innerHTML = `<span>📡 ${t('offline_banner', 'You are currently offline. Cached products remain browsable, and Cash on Delivery orders will queue in IndexedDB until reconnection.')}</span>`;
    } else if (pendingCount > 0) {
        banner.classList.remove('hidden');
        banner.innerHTML = `
            <span>🔄 ${t('sync_pending', 'Pending offline orders queued for synchronization:')} <strong>${pendingCount}</strong></span>
            <button type="button" class="btn btn-sm btn-primary" id="btn-sync-offline-now">${t('sync_now', 'Sync Now')}</button>
        `;
        banner.querySelector('#btn-sync-offline-now')?.addEventListener('click', async () => {
            await syncOfflineOrders();
            await updateConnectivityAndSyncBanner();
        });
    } else {
        banner.classList.add('hidden');
    }
}

export async function initShell() {
    registerServiceWorker();
    await applyLanguage(getSavedLanguage());

    // Mobile nav toggle
    const navToggle = document.querySelector('.nav-toggle');
    const navLinks = document.querySelector('.nav-links');
    if (navToggle && navLinks) {
        navToggle.addEventListener('click', () => navLinks.classList.toggle('open'));
    }

    // Language switchers
    document.querySelectorAll('.lang-select').forEach((sel) => {
        sel.value = getSavedLanguage();
        sel.addEventListener('change', async (e) => {
            await applyLanguage(e.target.value);
        });
    });

    // Install PWA buttons
    document.querySelectorAll('[data-install-pwa]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!deferredInstallPrompt) return;
            deferredInstallPrompt.prompt();
            await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            btn.classList.add('hidden');
        });
    });

    // Auth-aware header links
    let ctx = null;
    try {
        ctx = await getCurrentUserContext();
    } catch {
        ctx = null;
    }

    const authNavArea = document.getElementById('nav-auth-area');
    if (authNavArea) {
        if (ctx?.profile) {
            const dashUrl = getDashboardUrl(ctx.profile.role_name);
            authNavArea.innerHTML = `
                <button type="button" class="notif-bell" id="btn-open-notifs" title="Notifications">
                    🔔 <span class="notif-count hidden" id="notif-unread-count">0</span>
                </button>
                <a href="${dashUrl}" class="btn btn-outline btn-sm">${t('nav_dashboard', 'Dashboard')}</a>
                <button type="button" class="btn btn-primary btn-sm" id="btn-nav-logout">${t('nav_logout', 'Sign Out')}</button>
            `;
            authNavArea.querySelector('#btn-open-notifs')?.addEventListener('click', openNotificationsModal);
            authNavArea.querySelector('#btn-nav-logout')?.addEventListener('click', async () => {
                await signOutUser();
                showToast('Signed out.');
                window.location.href = '/index.html';
            });
            await syncGuestOfflineCartToDb();
            await refreshNotificationBell();
        } else {
            authNavArea.innerHTML = `
                <a href="/pages/login.html" class="btn btn-outline btn-sm" data-i18n="nav_login">${t('nav_login', 'Sign In')}</a>
                <a href="/pages/register.html" class="btn btn-primary btn-sm" data-i18n="nav_register">${t('nav_register', 'Register')}</a>
            `;
        }
    }

    await refreshCartBadge();
    await updateConnectivityAndSyncBanner();

    if (navigator.onLine && ctx?.profile) {
        await syncOfflineOrders();
        await updateConnectivityAndSyncBanner();
    }

    window.addEventListener('online', async () => {
        showToast('Internet connection restored. Checking offline queue...');
        await syncGuestOfflineCartToDb();
        await syncOfflineOrders();
        await updateConnectivityAndSyncBanner();
    });
    window.addEventListener('offline', () => {
        updateConnectivityAndSyncBanner();
    });
    window.addEventListener('chiro:offline-sync-updated', updateConnectivityAndSyncBanner);

    return ctx;
}
