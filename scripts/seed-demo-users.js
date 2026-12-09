const path = require('path');
const { loadEnv } = require('../lib/env');

loadEnv(path.resolve(__dirname, '..'));

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Sample demo password read from env or ephemeral demonstration default (never for admin accounts)
const DEMO_USER_PASSWORD = process.env.DEMO_USER_PASSWORD || 'ChiroDemo#2026';

async function sb(endpoint, options = {}) {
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
    if (!resp.ok) {
        throw new Error(`Supabase ${endpoint} failed (${resp.status}): ${JSON.stringify(json)}`);
    }
    return json;
}

async function ensureDemoUser({ email, role, full_name, phone, meta = {} }) {
    const list = await sb(`/auth/v1/admin/users?page=1&per_page=200`);
    const existing = (list.users || []).find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (existing) {
        await sb(`/rest/v1/profiles?id=eq.${existing.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_sample_data: true })
        });
        return existing.id;
    }

    const created = await sb('/auth/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify({
            email,
            password: DEMO_USER_PASSWORD,
            email_confirm: true,
            user_metadata: { full_name, phone, role, ...meta }
        })
    });

    await sb(`/rest/v1/profiles?id=eq.${created.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_sample_data: true })
    });

    return created.id;
}

async function main() {
    if (!SUPABASE_URL || !SERVICE_KEY) {
        console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
        process.exit(1);
    }

    console.log('Seeding Chiro City demonstration accounts & 10 fresh agricultural products...');

    const kebeles = await sb('/rest/v1/kebeles?select=*&order=name.asc');
    const categories = await sb('/rest/v1/categories?select=*');
    if (!kebeles.length || !categories.length) {
        throw new Error('Categories or Kebeles missing. Run database/setup_all.sql in Supabase SQL Editor first.');
    }

    const catBySlug = Object.fromEntries(categories.map(c => [c.slug, c.id]));
    const firstKebeleId = kebeles[0].id;

    // 1. Sample Farmers (2 verified, 1 pending verification)
    const farmer1UserId = await ensureDemoUser({
        email: 'sample.farmer.abdi@chirofresh.demo',
        role: 'farmer',
        full_name: 'Abdi Mohammed (Sample Farmer)',
        phone: '+251911000101',
        meta: {
            farm_name: 'Chiro Highlands Green Farm (Sample)',
            farm_location: 'Chiro Outskirts Valley',
            id_document_number: 'SAMPLE-FRM-001',
            farm_description: 'Irrigated family farm supplying tomatoes, onions, potatoes, and greens.'
        }
    });

    const farmer2UserId = await ensureDemoUser({
        email: 'sample.farmer.chaltu@chirofresh.demo',
        role: 'farmer',
        full_name: 'Chaltu Bekele (Sample Farmer)',
        phone: '+251911000102',
        meta: {
            farm_name: 'West Hararghe Orchard Cooperative (Sample)',
            farm_location: 'Hirna-Chiro Road',
            id_document_number: 'SAMPLE-FRM-002',
            farm_description: 'Fresh orchard bananas, mangoes, avocados, and root crops.'
        }
    });

    await ensureDemoUser({
        email: 'sample.farmer.pending@chirofresh.demo',
        role: 'farmer',
        full_name: 'Dawit Tadesse (Pending Sample Farmer)',
        phone: '+251911000103',
        meta: {
            farm_name: 'Bultum Foothills Farm (Pending Sample)',
            farm_location: 'Oda Bultum Corridor',
            id_document_number: 'SAMPLE-FRM-003',
            farm_description: 'Awaiting administrator verification before publishing products.'
        }
    });

    // Mark first two sample farmers as verified
    await sb(`/rest/v1/farmer_profiles?user_id=in.(${farmer1UserId},${farmer2UserId})`, {
        method: 'PATCH',
        body: JSON.stringify({
            verification_status: 'verified',
            verified_at: new Date().toISOString(),
            kebele_id: firstKebeleId,
            is_sample_data: true
        })
    });

    const farmerProfiles = await sb(`/rest/v1/farmer_profiles?user_id=in.(${farmer1UserId},${farmer2UserId})&select=*`);
    const fp1 = farmerProfiles.find(f => f.user_id === farmer1UserId);
    const fp2 = farmerProfiles.find(f => f.user_id === farmer2UserId);

    // 2. Sample Customer & Delivery Personnel
    const customerUserId = await ensureDemoUser({
        email: 'sample.customer.hana@chirofresh.demo',
        role: 'customer',
        full_name: 'Hana Girma (Sample Customer)',
        phone: '+251911000201'
    });

    const deliveryUserId = await ensureDemoUser({
        email: 'sample.delivery.kebede@chirofresh.demo',
        role: 'delivery',
        full_name: 'Kebede Alemu (Sample Delivery)',
        phone: '+251911000301',
        meta: { vehicle_type: 'motorcycle', plate_number: 'OR-CHR-204' }
    });

    await sb(`/rest/v1/delivery_profiles?user_id=eq.${deliveryUserId}`, {
        method: 'PATCH',
        body: JSON.stringify({ service_kebele_id: firstKebeleId, verification_status: 'verified', verified_at: new Date().toISOString(), is_sample_data: true })
    });

    // 3. Ten Required Sample Agricultural Products
    const existingProducts = await sb('/rest/v1/products?is_sample_data=eq.true&select=name');
    const existingNames = new Set(existingProducts.map(p => p.name));

    const sampleProducts = [
        {
            farmer_id: fp1.id, category_id: catBySlug['root-crops'],
            name: 'Potato', name_om: 'Dinnicha', name_am: 'ድንች',
            description: 'Fresh red-skin highland potatoes harvested this week near Chiro.',
            image_url: '/assets/images/products/potato.jpg', unit: 'kg',
            price_etb: 45.00, available_quantity: 120, harvest_info: 'Harvested 2 days ago — dry highland soil',
            is_available: true, is_featured: true, is_sample_data: true
        },
        {
            farmer_id: fp1.id, category_id: catBySlug['vegetables'],
            name: 'Tomato', name_om: 'Timaatima', name_am: 'ቲማቲም',
            description: 'Firm, vine-ripened red tomatoes ideal for stews and fresh salads.',
            image_url: '/assets/images/products/tomato.jpg', unit: 'kg',
            price_etb: 55.00, available_quantity: 95, harvest_info: 'Morning harvest — irrigated valley plot',
            is_available: true, is_featured: true, is_sample_data: true
        },
        {
            farmer_id: fp1.id, category_id: catBySlug['vegetables'],
            name: 'Onion', name_om: 'Shunkurtii Diimaa', name_am: 'ቀይ ሽንኩርት',
            description: 'Aromatic Ethiopian red onions, well-cured and ready for daily cooking.',
            image_url: '/assets/images/products/onion.jpg', unit: 'kg',
            price_etb: 75.00, available_quantity: 150, harvest_info: 'Cured 5 days ago for shelf freshness',
            is_available: true, is_featured: true, is_sample_data: true
        },
        {
            farmer_id: fp2.id, category_id: catBySlug['fruits'],
            name: 'Banana', name_om: 'Muuzii', name_am: 'ሙዝ',
            description: 'Sweet naturally ripened bananas packed in clean bunches.',
            image_url: '/assets/images/products/banana.jpg', unit: 'kg',
            price_etb: 60.00, available_quantity: 80, harvest_info: 'Orchard picked — natural ripening',
            is_available: true, is_featured: true, is_sample_data: true
        },
        {
            farmer_id: fp1.id, category_id: catBySlug['green-vegetables'],
            name: 'Cabbage', name_om: 'Raafuu Maraa', name_am: 'ጥቅል ጎመን',
            description: 'Crisp green cabbage heads grown without harsh chemical sprays.',
            image_url: '/assets/images/products/cabbage.jpg', unit: 'piece',
            price_etb: 40.00, available_quantity: 65, harvest_info: 'Picked early morning for crispness',
            is_available: true, is_featured: false, is_sample_data: true
        },
        {
            farmer_id: fp1.id, category_id: catBySlug['root-crops'],
            name: 'Carrot', name_om: 'Kaarotii', name_am: 'ካሮት',
            description: 'Sweet, crunchy orange carrots freshly washed and bunched.',
            image_url: '/assets/images/products/carrot.jpg', unit: 'kg',
            price_etb: 50.00, available_quantity: 70, harvest_info: 'Harvested yesterday morning',
            is_available: true, is_featured: false, is_sample_data: true
        },
        {
            farmer_id: fp1.id, category_id: catBySlug['vegetables'],
            name: 'Green Pepper', name_om: 'Qaaraa Magariisa', name_am: 'ቃሪያ',
            description: 'Fresh spicy green peppers (Qarya) picked directly from Chiro farms.',
            image_url: '/assets/images/products/green-pepper.jpg', unit: 'kg',
            price_etb: 85.00, available_quantity: 45, harvest_info: 'Freshly picked — high aroma',
            is_available: true, is_featured: true, is_sample_data: true
        },
        {
            farmer_id: fp2.id, category_id: catBySlug['root-crops'],
            name: 'Garlic', name_om: 'Qullubbii Adii', name_am: 'ነጭ ሽንኩርት',
            description: 'Pungent local white garlic bulbs rich in flavor.',
            image_url: '/assets/images/products/garlic.jpg', unit: 'kg',
            price_etb: 140.00, available_quantity: 40, harvest_info: 'Sun-dried local bulbs',
            is_available: true, is_featured: false, is_sample_data: true
        },
        {
            farmer_id: fp2.id, category_id: catBySlug['fruits'],
            name: 'Mango', name_om: 'Maangoo', name_am: 'ማንጎ',
            description: 'Juicy West Hararghe orchard mangoes bursting with sweetness.',
            image_url: '/assets/images/products/mango.jpg', unit: 'kg',
            price_etb: 70.00, available_quantity: 85, harvest_info: 'Hand-picked ripe orchard fruit',
            is_available: true, is_featured: true, is_sample_data: true
        },
        {
            farmer_id: fp2.id, category_id: catBySlug['fruits'],
            name: 'Avocado', name_om: 'Avokaadoo', name_am: 'አቮካዶ',
            description: 'Creamy Hass-type and local avocados ideal for juice and meals.',
            image_url: '/assets/images/products/avocado.jpg', unit: 'kg',
            price_etb: 90.00, available_quantity: 60, harvest_info: 'Orchard harvest — creamy texture',
            is_available: true, is_featured: true, is_sample_data: true
        }
    ];

    const toInsert = sampleProducts.filter(p => !existingNames.has(p.name));
    if (toInsert.length > 0) {
        await sb('/rest/v1/products', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(toInsert)
        });
        console.log(`✔ Inserted ${toInsert.length} sample agricultural products.`);
    } else {
        console.log('✔ Sample products already seeded.');
    }

    // 4. Sample Order + Delivery Assignment (idempotent)
    const existingSampleOrders = await sb('/rest/v1/orders?is_sample_data=eq.true&select=id');
    if (existingSampleOrders.length === 0) {
        const allSampleProducts = await sb('/rest/v1/products?is_sample_data=eq.true&select=*');
        const tomato = allSampleProducts.find(p => p.name === 'Tomato');
        const avocado = allSampleProducts.find(p => p.name === 'Avocado');
        const dpList = await sb(`/rest/v1/delivery_profiles?user_id=eq.${deliveryUserId}&select=*`);
        const dp = dpList[0];

        if (tomato && avocado && dp) {
            const subtotal = Number(tomato.price_etb) * 2 + Number(avocado.price_etb) * 1;
            const fee = Number(kebeles[0].delivery_fee);
            const total = subtotal + fee;
            const orderNum = 'CHR-SAMPLE-0001';

            const [order] = await sb('/rest/v1/orders', {
                method: 'POST',
                headers: { Prefer: 'return=representation' },
                body: JSON.stringify({
                    order_number: orderNum,
                    customer_id: customerUserId,
                    kebele_id: firstKebeleId,
                    customer_name: 'Hana Girma (Sample Customer)',
                    customer_phone: '+251911000201',
                    delivery_address: 'Near Chiro Central Market Gate 2 (Sample)',
                    delivery_instructions: 'Call upon arrival',
                    payment_method: 'cash_on_delivery',
                    payment_status: 'cod_pending',
                    order_status: 'ready_for_pickup',
                    subtotal_etb: subtotal,
                    delivery_fee_etb: fee,
                    total_etb: total,
                    is_sample_data: true
                })
            });

            await sb('/rest/v1/order_items', {
                method: 'POST',
                body: JSON.stringify([
                    {
                        order_id: order.id, product_id: tomato.id, farmer_id: tomato.farmer_id,
                        product_name: tomato.name, unit: tomato.unit, unit_price_etb: tomato.price_etb,
                        quantity: 2, line_total_etb: Number(tomato.price_etb) * 2, farmer_status: 'ready_for_pickup'
                    },
                    {
                        order_id: order.id, product_id: avocado.id, farmer_id: avocado.farmer_id,
                        product_name: avocado.name, unit: avocado.unit, unit_price_etb: avocado.price_etb,
                        quantity: 1, line_total_etb: Number(avocado.price_etb), farmer_status: 'ready_for_pickup'
                    }
                ])
            });

            await sb('/rest/v1/delivery_assignments', {
                method: 'POST',
                body: JSON.stringify({
                    order_id: order.id,
                    delivery_person_id: dp.id,
                    status: 'Assigned',
                    delivery_fee_etb: fee,
                    is_sample_data: true
                })
            });

            await sb('/rest/v1/payments', {
                method: 'POST',
                body: JSON.stringify({
                    order_id: order.id,
                    customer_id: customerUserId,
                    payment_method: 'cash_on_delivery',
                    tx_ref: 'TX-SAMPLE-0001',
                    amount_etb: total,
                    status: 'cod_pending',
                    is_test_mode: true,
                    is_sample_data: true
                })
            });

            console.log(`✔ Seeded sample order ${orderNum} and delivery assignment.`);
        }
    }

    console.log('\nDemo accounts ready (Sample Data only — password:', DEMO_USER_PASSWORD, '):');
    console.log('  Customer : sample.customer.hana@chirofresh.demo');
    console.log('  Farmer 1 : sample.farmer.abdi@chirofresh.demo (Verified)');
    console.log('  Farmer 2 : sample.farmer.chaltu@chirofresh.demo (Verified)');
    console.log('  Farmer 3 : sample.farmer.pending@chirofresh.demo (Pending Verification)');
    console.log('  Delivery : sample.delivery.kebede@chirofresh.demo');
}

main().catch(err => {
    console.error('Seed error:', err.message);
    process.exit(1);
});
