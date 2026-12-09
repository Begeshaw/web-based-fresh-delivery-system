-- ============================================================================
-- Web-Based Fresh Delivery System for Chiro City
-- Seed Data (Roles, Categories, Configurable Kebele Placeholders, Settings)
-- Note: Sample users, farmer accounts, products & orders are seeded safely
--       via `npm run seed:demo` (Auth Admin API) so auth.users stays consistent
--       and no hardcoded admin credentials are stored in code.
-- ============================================================================

-- 1. ROLES
INSERT INTO public.roles (name, description) VALUES
    ('customer', 'Chiro City residents and buyers ordering fresh agricultural produce'),
    ('farmer', 'Local farmers supplying fresh agricultural products (requires admin verification)'),
    ('delivery', 'Delivery personnel transporting orders across Chiro City'),
    ('admin', 'System administrator managing verifications, catalog, orders, and reports')
ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description;

-- 2. FIVE AGRICULTURAL PRODUCT CATEGORIES
INSERT INTO public.categories (name, slug, name_om, name_am, description, icon, sort_order, is_active) VALUES
    (
        'Vegetables',
        'vegetables',
        'Kuduraalee',
        'አትክልቶች',
        'Fresh locally harvested vegetables including tomatoes, onions, cabbage, and peppers.',
        '🍅',
        1,
        TRUE
    ),
    (
        'Fruits',
        'fruits',
        'Fuduraalee',
        'ፍራፍሬዎች',
        'Ripe seasonal fruits from Chiro and West Hararghe orchards including banana, mango, and avocado.',
        '🥭',
        2,
        TRUE
    ),
    (
        'Root Crops',
        'root-crops',
        'Midhaan Hiddaa',
        'የሥር ሰብሎች',
        'Farm-fresh potatoes, carrots, garlic, and underground tubers.',
        '🥔',
        3,
        TRUE
    ),
    (
        'Green Vegetables',
        'green-vegetables',
        'Baala Magariisaa',
        'አረንጓዴ ቅጠላ ቅጠሎች',
        'Crisp leafy greens, kale, lettuce, and fresh herbs harvested daily.',
        '🥬',
        4,
        TRUE
    ),
    (
        'Other Fresh Produce',
        'other-fresh-produce',
        'Oomishaalee Qonnaa Biroo',
        'ሌሎች ትኩስ ምርቶች',
        'Additional farm-fresh agricultural produce, herbs, and seasonal harvests.',
        '🌿',
        5,
        TRUE
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    name_om = EXCLUDED.name_om,
    name_am = EXCLUDED.name_am,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    sort_order = EXCLUDED.sort_order;

-- 3. CONFIGURABLE CHIRO CITY KEBELE PLACEHOLDERS
-- Important: Administrators configure the official Chiro City kebeles via Admin Dashboard -> Settings/Kebeles.
INSERT INTO public.kebeles (name, name_om, name_am, zone_description, delivery_fee, estimated_minutes, is_active, is_sample_data) VALUES
    (
        'Chiro Kebele Zone A (Configurable Sample)',
        'Ganda Ciroo A (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን ሀ (ሊስተካከል የሚችል ናሙና)',
        'Configurable central market & commercial zone placeholder — update with official kebele name in Admin Settings',
        25.00,
        30,
        TRUE,
        TRUE
    ),
    (
        'Chiro Kebele Zone B (Configurable Sample)',
        'Ganda Ciroo B (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን ለ (ሊስተካከል የሚችል ናሙና)',
        'Configurable residential neighborhood zone placeholder — update with official kebele name in Admin Settings',
        35.00,
        40,
        TRUE,
        TRUE
    ),
    (
        'Chiro Kebele Zone C (Configurable Sample)',
        'Ganda Ciroo C (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን ሐ (ሊስተካከል የሚችል ናሙና)',
        'Configurable university / Oda Bultum area placeholder — update with official kebele name in Admin Settings',
        40.00,
        45,
        TRUE,
        TRUE
    ),
    (
        'Chiro Kebele Zone D (Configurable Sample)',
        'Ganda Ciroo D (Fakkeenya Sirreeffamu)',
        'ጭሮ ቀበሌ ዞን መ (ሊስተካከል የሚችል ናሙና)',
        'Configurable outer perimeter zone placeholder — update with official kebele name in Admin Settings',
        50.00,
        60,
        TRUE,
        TRUE
    )
ON CONFLICT (name) DO NOTHING;

-- 4. SYSTEM SETTINGS
INSERT INTO public.system_settings (key, value, description) VALUES
    (
        'platform_info',
        '{"name": "Chiro Fresh Delivery", "city": "Chiro City, Ethiopia", "university": "Oda Bultum University", "currency": "ETB", "payment_mode": "TEST_SANDBOX_ONLY"}'::JSONB,
        'General platform metadata and test-mode designation'
    ),
    (
        'commission_config',
        '{"farmer_platform_fee_percent": 5, "default_delivery_fee_etb": 35}'::JSONB,
        'Test-mode settlement commission and fee configuration'
    ),
    (
        'payment_methods',
        '{"cash_on_delivery": true, "chapa_sandbox": true, "telebirr_sandbox": true, "cbe_birr_sandbox": true, "wallet_test": true}'::JSONB,
        'Enabled checkout payment methods (Sandbox/Test Mode)'
    )
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = EXCLUDED.description;

-- 5. STORAGE BUCKETS (Safe idempotent creation if running inside Supabase SQL Editor)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('product-images', 'product-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
    ('farmer-documents', 'farmer-documents', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;
