import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getDashboardPath, isValidEmail, isValidEthiopianPhone } from '../utils/formatters';

export default function RegisterPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { register } = useAuth();
    const { lang, t } = useLanguage();

    const initialRole = ['customer', 'farmer', 'delivery'].includes(searchParams.get('role')) ? searchParams.get('role') : 'customer';

    const [role, setRole] = useState(initialRole);
    const [fullName, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [farmName, setFarmName] = useState('');
    const [farmLocation, setFarmLocation] = useState('');
    const [idDocumentNumber, setIdDocumentNumber] = useState('');
    const [farmDescription, setFarmDescription] = useState('');
    const [vehicleType, setVehicleType] = useState('motorcycle');
    const [plateNumber, setPlateNumber] = useState('');
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');

        if (!isValidEmail(email)) {
            setError('Please enter a valid email address.');
            return;
        }
        if (!isValidEthiopianPhone(phone)) {
            setError('Please enter a valid Ethiopian phone number (+2519... or 09...).');
            return;
        }
        if (!password || password.length < 8) {
            setError('Password must be at least 8 characters (NFR-03).');
            return;
        }
        if (role === 'farmer' && farmName.trim().length < 2) {
            setError('Farm / Cooperative name is required.');
            return;
        }

        setBusy(true);
        try {
            const res = await register({
                email,
                password,
                fullName,
                phone,
                role,
                preferredLanguage: lang,
                farmName,
                farmLocation,
                idDocumentNumber,
                farmDescription,
                vehicleType,
                plateNumber
            });

            if (res.session) {
                navigate(getDashboardPath(role), { replace: true });
            } else {
                setSuccessMsg('Registration successful! Please check your email to confirm your account (if enabled in Supabase), then sign in.');
            }
        } catch (err) {
            setError(err.message || 'Registration failed.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <Navbar hideMainLinks />
            <main className="auth-wrapper">
                <div className="auth-card" style={{ maxWidth: '560px' }}>
                    <h1>{t('register_title', 'Create an Account')}</h1>
                    <p className="sub">{t('register_sub', "Join Chiro City's fresh agricultural marketplace.")}</p>

                    {error && <div className="alert alert-danger">{error}</div>}
                    {successMsg && (
                        <div className="alert alert-success">
                            {successMsg} <Link to="/login"><strong>Sign In</strong></Link>
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label>{t('lbl_role', 'Account Role')}</label>
                            <select className="form-control" value={role} onChange={(e) => setRole(e.target.value)} required>
                                <option value="customer">Customer (Buy Fresh Produce)</option>
                                <option value="farmer">Farmer (Supply Fresh Produce — Requires Admin Verification)</option>
                                <option value="delivery">Delivery Personnel (Deliver Chiro City Orders)</option>
                            </select>
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label>{t('lbl_full_name', 'Full Name')}</label>
                                <input type="text" className="form-control" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} />
                            </div>
                            <div className="form-group">
                                <label>{t('lbl_phone', 'Phone Number')}</label>
                                <input type="tel" className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2519..." required />
                            </div>
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label>{t('lbl_email', 'Email Address')}</label>
                                <input type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required />
                            </div>
                            <div className="form-group">
                                <label>{t('lbl_password', 'Password')}</label>
                                <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
                                <span className="form-hint">Minimum 8 characters</span>
                            </div>
                        </div>

                        {role === 'farmer' && (
                            <div style={{ background: 'var(--bg-body)', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', marginBottom: '1rem' }}>
                                <h4 style={{ color: 'var(--secondary)', marginBottom: '0.75rem' }}>Farmer Verification Information</h4>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label>Farm / Cooperative Name *</label>
                                        <input type="text" className="form-control" value={farmName} onChange={(e) => setFarmName(e.target.value)} placeholder="e.g., Chiro Valley Farm" />
                                    </div>
                                    <div className="form-group">
                                        <label>Farm Location *</label>
                                        <input type="text" className="form-control" value={farmLocation} onChange={(e) => setFarmLocation(e.target.value)} placeholder="e.g., Chiro Outskirts" />
                                    </div>
                                </div>
                                <div className="form-group">
                                    <label>Farmer / Kebele ID Number</label>
                                    <input type="text" className="form-control" value={idDocumentNumber} onChange={(e) => setIdDocumentNumber(e.target.value)} placeholder="Identification or license reference" />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label>Crops &amp; Farming Description</label>
                                    <textarea className="form-control" rows={2} value={farmDescription} onChange={(e) => setFarmDescription(e.target.value)} />
                                </div>
                            </div>
                        )}

                        {role === 'delivery' && (
                            <div style={{ background: 'var(--bg-body)', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', marginBottom: '1rem' }}>
                                <h4 style={{ color: 'var(--secondary)', marginBottom: '0.75rem' }}>Delivery Personnel Information</h4>
                                <div className="form-row">
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label>Vehicle Type</label>
                                        <select className="form-control" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                                            <option value="motorcycle">Motorcycle</option>
                                            <option value="bajaj">Bajaj (Three-wheeler)</option>
                                            <option value="bicycle">Bicycle</option>
                                            <option value="van">Light Van</option>
                                            <option value="on_foot">On Foot</option>
                                        </select>
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label>Plate Number (if applicable)</label>
                                        <input type="text" className="form-control" value={plateNumber} onChange={(e) => setPlateNumber(e.target.value)} placeholder="Optional" />
                                    </div>
                                </div>
                            </div>
                        )}

                        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                            {busy ? 'Creating account...' : t('nav_register', 'Register')}
                        </button>
                    </form>

                    <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                        Already registered? <Link to="/login"><strong>Sign In</strong></Link>
                    </p>
                </div>
            </main>
        </>
    );
}
