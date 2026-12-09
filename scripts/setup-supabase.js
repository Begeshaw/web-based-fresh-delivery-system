const path = require('path');
const { loadEnv } = require('../lib/env');

loadEnv(path.resolve(__dirname, '..'));

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
}

async function api(endpoint, options = {}) {
    const resp = await fetch(`${SUPABASE_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`,
            ...(options.headers || {})
        }
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { ok: resp.ok, status: resp.status, data: json };
}

async function ensureBucket(id, isPublic, mimeTypes) {
    const list = await api('/storage/v1/bucket');
    const exists = Array.isArray(list.data) && list.data.some(b => b.id === id);
    if (exists) {
        console.log(`✔ Storage bucket "${id}" already exists.`);
        return;
    }
    const created = await api('/storage/v1/bucket', {
        method: 'POST',
        body: JSON.stringify({
            id,
            name: id,
            public: isPublic,
            file_size_limit: 5242880,
            allowed_mime_types: mimeTypes
        })
    });
    if (created.ok) {
        console.log(`✔ Created storage bucket "${id}" (public=${isPublic}).`);
    } else {
        console.error(`✖ Failed to create bucket "${id}":`, created.data);
    }
}

async function main() {
    console.log('Checking Supabase project:', SUPABASE_URL);
    await ensureBucket('product-images', true, ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']);
    await ensureBucket('farmer-documents', false, ['image/jpeg', 'image/png', 'application/pdf']);

    const checkTables = await api('/rest/v1/categories?select=id,name&limit=1');
    if (checkTables.ok) {
        console.log('✔ Database tables are deployed and reachable.');
    } else {
        console.log('! Database tables are not yet deployed in Supabase.');
        console.log('  Next step: Open Supabase Dashboard -> SQL Editor -> paste and run database/setup_all.sql');
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
