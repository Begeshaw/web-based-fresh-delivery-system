/**
 * Shared UI, validation, output-encoding, and formatting utilities.
 */

export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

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

export function statusBadge(status) {
    const raw = String(status || 'unknown');
    const s = raw.toLowerCase();
    let cls = 'badge-neutral';
    if (['delivered', 'verified', 'success_test', 'paid_test', 'cod_collected', 'settled_test', 'accepted', 'ready_for_pickup'].includes(s)) {
        cls = 'badge-success';
    } else if (['pending', 'initiated', 'cod_pending', 'waiting for assignment', 'assigned', 'preparing', 'pending_test'].includes(s)) {
        cls = 'badge-warning';
    } else if (['out for delivery', 'out_for_delivery', 'picked up'].includes(s)) {
        cls = 'badge-info';
    } else if (['rejected', 'cancelled', 'failed', 'failed delivery', 'refunded_test'].includes(s)) {
        cls = 'badge-danger';
    }
    return `<span class="badge ${cls}">${escapeHtml(raw.replace(/_/g, ' '))}</span>`;
}

export function showToast(message, type = 'success', duration = 4000) {
    let stack = document.getElementById('toast-stack');
    if (!stack) {
        stack = document.createElement('div');
        stack.id = 'toast-stack';
        stack.className = 'toast-stack';
        document.body.appendChild(stack);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'warning' ? 'toast-warning' : ''}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" aria-label="Close" style="background:none;border:none;color:#fff;cursor:pointer;font-weight:700;">×</button>`;
    toast.querySelector('button').addEventListener('click', () => toast.remove());
    stack.appendChild(toast);

    setTimeout(() => {
        if (toast.isConnected) toast.remove();
    }, duration);
}

export function confirmDialog({ title = 'Confirm Action', message = 'Are you sure?', confirmText = 'Confirm', cancelText = 'Cancel', danger = false }) {
    return new Promise((resolve) => {
        let modal = document.getElementById('global-confirm-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'global-confirm-modal';
            modal.className = 'modal-backdrop';
            modal.innerHTML = `
                <div class="modal-dialog" role="dialog" aria-modal="true">
                    <div class="modal-header">
                        <h3 id="confirm-title"></h3>
                        <button type="button" class="modal-close" data-close>×</button>
                    </div>
                    <p id="confirm-message" style="color:var(--text-muted);"></p>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-outline" data-cancel></button>
                        <button type="button" class="btn" data-ok></button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        modal.querySelector('#confirm-title').textContent = title;
        modal.querySelector('#confirm-message').textContent = message;
        const cancelBtn = modal.querySelector('[data-cancel]');
        const okBtn = modal.querySelector('[data-ok]');
        const closeBtn = modal.querySelector('[data-close]');

        cancelBtn.textContent = cancelText;
        okBtn.textContent = confirmText;
        okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;

        const cleanup = (result) => {
            modal.classList.remove('open');
            cancelBtn.onclick = null;
            okBtn.onclick = null;
            closeBtn.onclick = null;
            resolve(result);
        };

        cancelBtn.onclick = () => cleanup(false);
        closeBtn.onclick = () => cleanup(false);
        okBtn.onclick = () => cleanup(true);
        modal.classList.add('open');
    });
}

export function setLoading(container, message = 'Loading...') {
    if (!container) return;
    container.innerHTML = `<div class="loading-box"><div class="spinner"></div><p style="margin-top:0.65rem;">${escapeHtml(message)}</p></div>`;
}

export function getQueryParam(key) {
    return new URLSearchParams(window.location.search).get(key);
}
