const assert = require('assert');
const { TestCollector, fileExists, readProjectFile } = require('./test-helpers');

async function runProductTests() {
    const c = new TestCollector('Product Management');

    await c.test(
        'TC-PROD-01',
        'All 5 agricultural categories exist in seed.sql',
        'Vegetables, Fruits, Root Crops, Green Vegetables, Other Fresh Produce',
        async () => {
            const seed = readProjectFile('database/seed.sql');
            for (const cat of ['Vegetables', 'Fruits', 'Root Crops', 'Green Vegetables', 'Other Fresh Produce']) {
                assert.ok(seed.includes(`'${cat}'`), `Missing category: ${cat}`);
            }
            return 'All 5 categories verified in database/seed.sql';
        }
    );

    await c.test(
        'TC-PROD-02',
        'All 10 sample produce items and SVG images exist',
        'Potato, Tomato, Onion, Banana, Cabbage, Carrot, Green Pepper, Garlic, Mango, Avocado + SVGs',
        async () => {
            const seeder = readProjectFile('scripts/seed-demo-users.js');
            const required = [
                ['Potato', 'potato.svg'], ['Tomato', 'tomato.svg'], ['Onion', 'onion.svg'],
                ['Banana', 'banana.svg'], ['Cabbage', 'cabbage.svg'], ['Carrot', 'carrot.svg'],
                ['Green Pepper', 'green-pepper.svg'], ['Garlic', 'garlic.svg'],
                ['Mango', 'mango.svg'], ['Avocado', 'avocado.svg']
            ];
            for (const [name, svg] of required) {
                assert.ok(seeder.includes(`name: '${name}'`), `Missing sample product: ${name}`);
                assert.ok(fileExists(`assets/images/products/${svg}`), `Missing SVG asset: ${svg}`);
            }
            return 'All 10 sample products & local SVG assets verified';
        }
    );

    await c.test(
        'TC-PROD-03',
        'Unverified farmers cannot publish products (PostgreSQL RLS)',
        'products_insert_verified_farmer & products_select check verification_status = verified',
        async () => {
            const policies = readProjectFile('database/policies.sql');
            assert.ok(policies.includes('CREATE POLICY "products_insert_verified_farmer"'));
            assert.ok(policies.includes("fp.verification_status = 'verified'"));
            return 'RLS blocks unverified farmer inserts and hides unverified products';
        }
    );

    await c.test(
        'TC-PROD-04',
        'Product image upload validates MIME type and 5MB size limit',
        'uploadProductImage rejects non-image types and files > 5MB',
        async () => {
            const js = readProjectFile('js/products.js');
            assert.ok(js.includes("const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']"));
            assert.ok(js.includes('5 * 1024 * 1024'));
            return 'MIME whitelist & 5MB size guard verified in js/products.js';
        }
    );

    return c.results;
}

module.exports = { runProductTests };
