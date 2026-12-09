import { createContext, useCallback, useContext, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const [confirmState, setConfirmState] = useState(null);

    const showToast = useCallback((message, type = 'success', duration = 4000) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setToasts(prev => [...prev, { id, message, type }]);
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, duration);
    }, []);

    const confirmDialog = useCallback(({ title = 'Confirm Action', message = 'Are you sure?', confirmText = 'Confirm', cancelText = 'Cancel', danger = false }) => {
        return new Promise((resolve) => {
            setConfirmState({ title, message, confirmText, cancelText, danger, resolve });
        });
    }, []);

    const closeConfirm = (result) => {
        if (confirmState?.resolve) confirmState.resolve(result);
        setConfirmState(null);
    };

    return (
        <ToastContext.Provider value={{ showToast, confirmDialog }}>
            {children}

            <div className="toast-stack" id="toast-stack">
                {toasts.map(t => (
                    <div key={t.id} className={`toast ${t.type === 'error' ? 'toast-error' : t.type === 'warning' ? 'toast-warning' : ''}`}>
                        <span>{t.message}</span>
                        <button
                            type="button"
                            aria-label="Close"
                            onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
                            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 700 }}
                        >
                            ×
                        </button>
                    </div>
                ))}
            </div>

            {confirmState && (
                <div className="modal-backdrop open">
                    <div className="modal-dialog" role="dialog" aria-modal="true">
                        <div className="modal-header">
                            <h3>{confirmState.title}</h3>
                            <button type="button" className="modal-close" onClick={() => closeConfirm(false)}>×</button>
                        </div>
                        <p style={{ color: 'var(--text-muted)' }}>{confirmState.message}</p>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-outline" onClick={() => closeConfirm(false)}>
                                {confirmState.cancelText}
                            </button>
                            <button
                                type="button"
                                className={`btn ${confirmState.danger ? 'btn-danger' : 'btn-primary'}`}
                                onClick={() => closeConfirm(true)}
                            >
                                {confirmState.confirmText}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ToastContext.Provider>
    );
}

export function useToast() {
    return useContext(ToastContext);
}
