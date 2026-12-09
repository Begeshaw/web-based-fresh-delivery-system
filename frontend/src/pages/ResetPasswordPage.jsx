import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useToast } from '../context/ToastContext';
import { supabase } from '../services/supabase';

export default function ResetPasswordPage() {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        if (password !== confirm) {
            setError('Passwords do not match.');
            return;
        }

        setBusy(true);
        try {
            const { error: err } = await supabase.auth.updateUser({ password });
            if (err) throw err;
            showToast('Password updated successfully. Please sign in.');
            navigate('/login');
        } catch (err) {
            setError(err.message || 'Could not update password. Use the reset link sent to your email.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <Navbar hideMainLinks />
            <main className="auth-wrapper">
                <div className="auth-card">
                    <h1>Reset Password</h1>
                    <p className="sub">Enter your new password (at least 8 characters).</p>
                    {error && <div className="alert alert-danger">{error}</div>}
                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label>New Password</label>
                            <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
                        </div>
                        <div className="form-group">
                            <label>Confirm New Password</label>
                            <input type="password" className="form-control" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} />
                        </div>
                        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                            {busy ? 'Updating...' : 'Update Password'}
                        </button>
                    </form>
                    <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.9rem' }}>
                        <Link to="/login">Back to Sign In</Link>
                    </p>
                </div>
            </main>
        </>
    );
}
