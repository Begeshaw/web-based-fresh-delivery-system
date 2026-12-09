export function formatEtb(amount) {
    const num = Number(amount || 0);
    return `${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`;
}

export function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

export function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidEthiopianPhone(phone) {
    const clean = String(phone || '').replace(/[\s-]/g, '');
    return /^(\+251|0)?9\d{8}$/.test(clean) || /^(\+251|0)?7\d{8}$/.test(clean);
}

export function getBadgeClass(status) {
    const s = String(status || '').toLowerCase();
    if (['delivered', 'verified', 'success_test', 'paid_test', 'cod_collected', 'settled_test', 'accepted', 'ready_for_pickup'].includes(s)) {
        return 'badge badge-success';
    }
    if (['pending', 'initiated', 'cod_pending', 'waiting for assignment', 'assigned', 'preparing', 'pending_test'].includes(s)) {
        return 'badge badge-warning';
    }
    if (['out for delivery', 'out_for_delivery', 'picked up'].includes(s)) {
        return 'badge badge-info';
    }
    if (['rejected', 'cancelled', 'failed', 'failed delivery', 'refunded_test'].includes(s)) {
        return 'badge badge-danger';
    }
    return 'badge badge-neutral';
}

export function getDashboardPath(roleName) {
    switch (roleName) {
        case 'admin': return '/admin-dashboard';
        case 'farmer': return '/farmer-dashboard';
        case 'delivery': return '/delivery-dashboard';
        default: return '/customer-dashboard';
    }
}

export const DELIVERY_STATUS_FLOW = [
    'Waiting for Assignment',
    'Assigned',
    'Accepted',
    'Picked Up',
    'Out for Delivery',
    'Delivered',
    'Failed Delivery'
];
