import { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { formatDate } from '../utils/formatters';

export default function NotificationsModal({ open, onClose, onUnreadChange }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/api/notifications');
            const list = res.notifications || [];
            setItems(list);
            if (onUnreadChange) onUnreadChange(list.filter(n => !n.is_read).length);
        } catch {
            setItems([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open) load();
    }, [open]);

    const markAll = async () => {
        await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
        await load();
    };

    if (!open) return null;

    return (
        <div className="modal-backdrop open">
            <div className="modal-dialog">
                <div className="modal-header">
                    <h3>🔔 Notifications</h3>
                    <button type="button" className="modal-close" onClick={onClose}>×</button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
                    <button type="button" className="btn btn-sm btn-outline" onClick={markAll}>Mark all read</button>
                </div>
                {loading ? (
                    <div className="loading-box"><div className="spinner" /></div>
                ) : !items.length ? (
                    <div className="empty-state"><p>No notifications yet.</p></div>
                ) : (
                    <div style={{ display: 'grid', gap: '0.65rem' }}>
                        {items.map(n => (
                            <div key={n.id} className="card" style={{ padding: '0.85rem', background: n.is_read ? '#fff' : 'var(--primary-soft)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                                    <strong>{n.title}</strong>
                                    <small style={{ color: 'var(--text-muted)' }}>{formatDate(n.created_at)}</small>
                                </div>
                                <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{n.message}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
