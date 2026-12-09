const fs = require('fs');
const path = require('path');

/**
 * Loads environment variables from .env in the project root without overwriting
 * variables already set in process.env. Supports standard KEY=VALUE lines as
 * well as legacy 3-line Supabase URL/anon/service_role formats.
 */
function loadEnv(rootDir = path.resolve(__dirname, '..')) {
    const envPath = path.join(rootDir, '.env');
    if (!fs.existsSync(envPath)) return process.env;

    const raw = fs.readFileSync(envPath, 'utf8');
    const lines = raw.split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;

        if (!line.includes('=') && line.startsWith('http')) {
            if (!process.env.SUPABASE_URL) {
                process.env.SUPABASE_URL = line.replace(/\/rest\/v1\/?$/, '').trim();
            }
            continue;
        }

        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;

        let key = line.slice(0, eqIdx).trim();
        let value = line.slice(eqIdx + 1).trim();

        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }

        const normalizedKey = key.toLowerCase();
        if (normalizedKey === 'anon key' || normalizedKey === 'anon_key') {
            key = 'SUPABASE_ANON_KEY';
        } else if (normalizedKey === 'service_role' || normalizedKey === 'service_role_key') {
            key = 'SUPABASE_SERVICE_ROLE_KEY';
        }

        if (!(key in process.env) || process.env[key] === '') {
            process.env[key] = value;
        }
    }

    if (process.env.SUPABASE_URL) {
        process.env.SUPABASE_URL = process.env.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').trim();
    }

    return process.env;
}

function isChapaConfigured() {
    const secret = (process.env.CHAPA_SECRET_KEY || '').trim();
    return Boolean(secret && !secret.includes('your-chapa-test-secret-key'));
}

module.exports = { loadEnv, isChapaConfigured };
