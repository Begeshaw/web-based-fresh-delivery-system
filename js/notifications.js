import { getSupabase } from './supabase.js';
import { escapeHtml, formatDate } from './utils.js';

export async function fetchMyNotifications(limit = 25) {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(limit);

    if (error) return [];
    return data || [];
}

export async function markNotificationRead(id) {
    const supabase = await getSupabase();
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
}

export async function markAllNotificationsRead() {
    const supabase = await getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
}

export async function refreshNotificationBell() {
    const badge = document.getElementById('notif-unread-count');
    if (!badge) return;
    try {
        const items = await fetchMyNotifications(30);
        const unread = items.filter(n => !n.is_read).length;
        badge.textContent = String(unread);
        badge.classList.toggle('hidden', unread === 0);
    } catch {
        badge.classList.add('hidden');
    }
}

export async function openNotificationsModal() {
    let modal = document.getElementById('notifications-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'notifications-modal';
        modal.className = 'modal-backdrop';
        modal.innerHTML = `
            <div class="modal-dialog">
                <div class="modal-header">
                    <h3>🔔 Notifications</h3>
                    <button type="button" class="modal-close" id="notif-close">×</button>
                </div>
                <div style="display:flex;justify-content:flex-end;margin-bottom:0.75rem;">
                    <button type="button" class="btn btn-sm btn-outline" id="notif-mark-all">Mark all read</button>
                </div>
                <div id="notif-list" style="display:grid;gap:0.65rem;"></div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelector('#notif-close').onclick = () => modal.classList.remove('open');
        modal.querySelector('#notif-mark-all').onclick = async () => {
            await markAllNotificationsRead();
            await renderList();
            await refreshNotificationBell();
        };
    }

    async function renderList() {
        const listEl = modal.querySelector('#notif-list');
        const items = await fetchMyNotifications(30);
        if (!items.length) {
            listEl.innerHTML = '<div class="empty-state"><p>No notifications yet.</p></div>';
            return;
        }
        listEl.innerHTML = items.map(n => `
            <div class="card" style="padding:0.85rem;background:${n.is_read ? '#fff' : 'var(--primary-soft)'};">
                <div style="display:flex;justify-content:space-between;gap:0.5rem;">
                    <strong>${escapeHtml(n.title)}</strong>
                    <small style="color:var(--text-muted);">${formatDate(n.created_at)}</small>
                </div>
                <p style="font-size:0.88rem;color:var(--text-muted);margin-top:0.25rem;">${escapeHtml(n.message)}</p>
            </div>
        `).join('');
    }

    modal.classList.add('open');
    await renderList();
}
