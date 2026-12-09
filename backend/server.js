const config = require('./src/config/env');
const { createApp } = require('./src/app');

const app = createApp();

app.listen(config.port, () => {
    console.log(`Chiro Fresh Delivery Express API running on http://localhost:${config.port}`);
    console.log(`Supabase configured: ${Boolean(config.supabaseUrl && config.supabaseAnonKey)}`);
    console.log(`Chapa Sandbox configured: ${config.isChapaConfigured()} (Mode: TEST_SANDBOX_ONLY)`);
});
