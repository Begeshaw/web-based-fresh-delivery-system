import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { apiRequest } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [farmerProfile, setFarmerProfile] = useState(null);
    const [deliveryProfile, setDeliveryProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadProfileContext = useCallback(async (activeSession) => {
        if (!activeSession?.user) {
            setSession(null);
            setUser(null);
            setProfile(null);
            setFarmerProfile(null);
            setDeliveryProfile(null);
            setLoading(false);
            return null;
        }

        setSession(activeSession);
        setUser(activeSession.user);

        try {
            const data = await apiRequest('/api/auth/me');
            setProfile(data.profile || null);
            setFarmerProfile(data.farmerProfile || null);
            setDeliveryProfile(data.deliveryProfile || null);
            setLoading(false);
            return data;
        } catch {
            // Direct Supabase RLS fallback if Express backend is unreachable
            const { data: prof } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', activeSession.user.id)
                .maybeSingle();
            setProfile(prof || null);

            if (prof?.role_name === 'farmer') {
                const { data: fp } = await supabase.from('farmer_profiles').select('*').eq('user_id', activeSession.user.id).maybeSingle();
                setFarmerProfile(fp || null);
            } else {
                setFarmerProfile(null);
            }

            if (prof?.role_name === 'delivery') {
                const { data: dp } = await supabase.from('delivery_profiles').select('*').eq('user_id', activeSession.user.id).maybeSingle();
                setDeliveryProfile(dp || null);
            } else {
                setDeliveryProfile(null);
            }
            setLoading(false);
            return { user: activeSession.user, profile: prof };
        }
    }, []);

    useEffect(() => {
        let mounted = true;
        supabase.auth.getSession().then(({ data: { session: s } }) => {
            if (mounted) loadProfileContext(s);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
            if (mounted) loadProfileContext(nextSession);
        });

        return () => {
            mounted = false;
            subscription.unsubscribe();
        };
    }, [loadProfileContext]);

    const signIn = async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password
        });
        if (error) throw error;
        return await loadProfileContext(data.session);
    };

    const register = async (payload) => {
        const res = await apiRequest('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        if (res.session) {
            await supabase.auth.setSession(res.session);
            await loadProfileContext(res.session);
        }
        return res;
    };

    const signOut = async () => {
        await supabase.auth.signOut();
        await loadProfileContext(null);
    };

    const refreshAuth = async () => {
        const { data: { session: s } } = await supabase.auth.getSession();
        return loadProfileContext(s);
    };

    return (
        <AuthContext.Provider value={{
            session,
            user,
            profile,
            farmerProfile,
            deliveryProfile,
            loading,
            signIn,
            register,
            signOut,
            refreshAuth
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    return useContext(AuthContext);
}
