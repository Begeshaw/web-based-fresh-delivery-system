/**
 * Runtime public configuration loader.
 * Reads public Supabase URL and publishable Anon Key from /api/public-config (which reads .env on the server).
 * Never stores or requests service_role keys or payment secrets in browser code.
 */
let cachedConfig = null;

export async function getPublicConfig() {
    if (cachedConfig) return cachedConfig;

    try {
        const res = await fetch('/api/public-config', { cache: 'no-store' });
        if (res.ok) {
            const data = await res.json();
            if (data.supabaseUrl && data.supabaseAnonKey) {
                cachedConfig = data;
                return cachedConfig;
            }
        }
    } catch {
        // Fallback when running statically without server.js or when offline
    }

    const fallback = window.__CHIRO_CONFIG__ || {
        supabaseUrl: '',
        supabaseAnonKey: '',
        chapaConfigured: false,
        paymentMode: 'TEST_SANDBOX_ONLY'
    };
    cachedConfig = fallback;
    return cachedConfig;
}
