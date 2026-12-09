const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const backendEnvPath = path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');

if (fs.existsSync(backendEnvPath)) {
    dotenv.config({ path: backendEnvPath });
}
if (fs.existsSync(rootEnvPath)) {
    dotenv.config({ path: rootEnvPath, override: false });
}

if (process.env.SUPABASE_URL) {
    process.env.SUPABASE_URL = process.env.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').trim();
}

function isChapaConfigured() {
    const secret = (process.env.CHAPA_SECRET_KEY || '').trim();
    return Boolean(secret && !secret.includes('your-chapa-test-secret-key'));
}

module.exports = {
    port: Number(process.env.PORT || 5000),
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    chapaSecretKey: process.env.CHAPA_SECRET_KEY || '',
    chapaWebhookSecret: process.env.CHAPA_WEBHOOK_SECRET || '',
    chapaBaseUrl: process.env.CHAPA_BASE_URL || 'https://api.chapa.co/v1',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    backendUrl: process.env.BACKEND_URL || `http://localhost:${Number(process.env.PORT || 5000)}`,
    superAdminEmail: (process.env.SUPER_ADMIN_EMAIL || 'heranbegashaw@gmail.com').trim().toLowerCase(),
    isChapaConfigured
};
