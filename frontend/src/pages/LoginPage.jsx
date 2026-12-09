import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../services/api';
import { getDashboardPath, isValidEmail } from '../utils/formatters';

export default function LoginPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { profile, signIn } = useAuth();
    const { t } = useLanguage();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [forgotMode, setForgotMode] = useState(false);
    const [resetSent, setResetSent] = useState('');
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
        setResetSent('');
        if (!isValidEmail(email)) {
            setError('Please enter a valid email address.');
            return;
        }
        if (forgotMode) {
            setBusy(true);
            try {
                const res = await apiRequest('/api/auth/forgot-password', {
                    method: 'POST',
                    body: JSON.stringify({ email, redirect_to: `${window.location.origin}/reset-password` })
                });
                setResetSent(res.message);
            } catch (err) {
                setError(err.message || 'Could not send reset email.');
            } finally {
                setBusy(false);
            }
            return;
        }

        if (!password || password.length < 8) {
            setError('Password must be at least 8 characters.');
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
                    <h1>{forgotMode ? 'Reset Password' : t('login_title', 'Sign In to chirofreshdelivery')}</h1>
                    <p className="sub">
                        {forgotMode
                            ? 'Enter your account email to receive a Supabase password reset link.'
                            : t('login_sub', 'Access your Customer, Farmer, Delivery, or Administrator dashboard.')}
                    </p>

                    {error && <div className="alert alert-danger">{error}</div>}
                    {resetSent && <div className="alert alert-success">{resetSent}</div>}

                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label>{t('lbl_email', 'Email Address')}</label>
                            <input type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
                        </div>
                        {!forgotMode && (
                            <div className="form-group">
                                <label>{t('lbl_password', 'Password')}</label>
                                <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="current-password" />
                            </div>
                        )}
                        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                            {busy ? 'Please wait...' : forgotMode ? 'Send Reset Link' : t('nav_login', 'Sign In')}
                        </button>
                    </form>

                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1rem', fontSize: '0.88rem' }}>
                        <button
                            type="button"
                            onClick={() => { setForgotMode(f => !f); setError(''); setResetSent(''); }}
                            style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
                        >
                            {forgotMode ? '← Back to Sign In' : 'Forgot Password?'}
                        </button>
                        <Link to="/register"><strong>Create an account</strong></Link>
                    </div>
                </div>
            </main>
        </>
    );
}
