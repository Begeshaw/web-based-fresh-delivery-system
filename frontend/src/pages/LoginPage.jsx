import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getDashboardPath, isValidEmail } from '../utils/formatters';

export default function LoginPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { profile, signIn } = useAuth();
    const { t } = useLanguage();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(searchParams.get('reason') === 'inactive' ? 'Your account is currently deactivated. Contact an administrator.' : '');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (profile) {
            const next = searchParams.get('next');
            navigate(next || getDashboardPath(profile.role_name), { replace: true });
        }
    }, [profile, navigate, searchParams]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!isValidEmail(email)) {
            setError('Please enter a valid email address.');
            return;
        }
        if (!password || password.length < 6) {
            setError('Password must be at least 6 characters.');
            return;
        }

        setBusy(true);
        try {
            const ctx = await signIn(email, password);
            const next = searchParams.get('next');
            navigate(next || getDashboardPath(ctx?.profile?.role_name), { replace: true });
        } catch (err) {
            setError(err.message || 'Sign in failed.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <Navbar hideMainLinks />
            <main className="auth-wrapper">
                <div className="auth-card">
                    <h1>{t('login_title', 'Sign In to chirofreshdelivery')}</h1>
                    <p className="sub">{t('login_sub', 'Access your Customer, Farmer, Delivery, or Administrator dashboard.')}</p>

                    {error && <div className="alert alert-danger">{error}</div>}

                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label>{t('lbl_email', 'Email Address')}</label>
                            <input type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
                        </div>
                        <div className="form-group">
                            <label>{t('lbl_password', 'Password')}</label>
                            <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete="current-password" />
                        </div>
                        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                            {busy ? 'Signing in...' : t('nav_login', 'Sign In')}
                        </button>
                    </form>

                    <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                        New to chirofreshdelivery? <Link to="/register"><strong>Create an account</strong></Link>
                    </p>
                </div>
            </main>
        </>
    );
}
