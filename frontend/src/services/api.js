import { supabase } from './supabase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function getAccessToken() {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || null;
}

export async function apiRequest(path, options = {}) {
    const token = await getAccessToken();
    const isFormData = options.body instanceof FormData;
    const headers = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
    };

    const url = `${API_BASE}${path}`;
    const resp = await fetch(url, { ...options, headers });
    const text = await resp.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = { raw: text };
    }

    if (!resp.ok) {
        const err = new Error(data?.error || `Request failed (${resp.status})`);
        err.status = resp.status;
        err.data = data;
        throw err;
    }
    return data;
}
