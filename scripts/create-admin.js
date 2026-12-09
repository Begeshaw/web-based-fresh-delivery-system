const path = require('path');
const readline = require('readline');
const { loadEnv } = require('../lib/env');

loadEnv(path.resolve(__dirname, '..'));

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function ask(rl, question) {
    return new Promise(resolve => rl.question(question, answer => resolve(answer.trim())));
}

async function main() {
    if (!SUPABASE_URL || !SERVICE_KEY) {
        console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
        process.exit(1);
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const email = process.env.ADMIN_EMAIL || await ask(rl, 'Administrator Email: ');
    const fullName = process.env.ADMIN_NAME || await ask(rl, 'Administrator Full Name: ');
    const phone = process.env.ADMIN_PHONE || await ask(rl, 'Administrator Phone (+251...): ');
    const password = process.env.ADMIN_PASSWORD || await ask(rl, 'Administrator Password (min 8 chars): ');
    rl.close();

    if (!email || !password || password.length < 8) {
        console.error('Valid email and password (>= 8 characters) are required.');
        process.exit(1);
    }

    const createResp = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`
        },
        body: JSON.stringify({
            email,
            password,
            email_confirm: true,
            user_metadata: {
                full_name: fullName || 'System Administrator',
                phone: phone || '+251900000000',
                role: 'customer'
            }
        })
    });

    const user = await createResp.json();
    if (!createResp.ok) {
        console.error('Failed to create auth user:', user);
        process.exit(1);
    }

    const roleResp = await fetch(`${SUPABASE_URL}/rest/v1/roles?name=eq.admin&select=id`, {
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }
    });
    const roles = await roleResp.json();
    const adminRoleId = roles?.[0]?.id;

    const patchResp = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`
        },
        body: JSON.stringify({
            role_id: adminRoleId,
            role_name: 'admin',
            full_name: fullName || 'System Administrator',
            phone: phone || null,
            is_active: true
        })
    });

    if (!patchResp.ok) {
        console.error('Failed to promote profile to admin:', await patchResp.text());
        process.exit(1);
    }

    console.log(`✔ Administrator account created and promoted securely for ${email} (id: ${user.id}).`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
