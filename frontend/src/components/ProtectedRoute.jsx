import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDashboardPath } from '../utils/formatters';

export default function ProtectedRoute({ allowedRoles = [], children }) {
    const { profile, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="loading-box" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
                <div>
                    <div className="spinner" />
                    <p style={{ marginTop: '0.65rem' }}>Verifying session...</p>
                </div>
            </div>
        );
    }

    if (!profile) {
        const next = encodeURIComponent(location.pathname + location.search);
        return <Navigate to={`/login?next=${next}`} replace />;
    }

    if (!profile.is_active) {
        return <Navigate to="/login?reason=inactive" replace />;
    }

    if (allowedRoles.length && !allowedRoles.includes(profile.role_name)) {
        return <Navigate to={getDashboardPath(profile.role_name)} replace />;
    }

    return children;
}
