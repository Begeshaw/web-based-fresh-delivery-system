import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { getPublicConfig } from './config.js';

let clientPromise = null;

export async function getSupabase() {
    if (clientPromise) return clientPromise;

    clientPromise = (async () => {
        const cfg = await getPublicConfig();
        if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
            throw new Error(
                'Supabase public credentials are not configured. Start the app with `npm start` (reads .env) or configure window.__CHIRO_CONFIG__.'
            );
        }
        return createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        });
    })();

    return clientPromise;
}
