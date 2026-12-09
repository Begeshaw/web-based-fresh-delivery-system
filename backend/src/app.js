const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/env');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const farmerRoutes = require('./routes/farmerRoutes');
const deliveryRoutes = require('./routes/deliveryRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const adminRoutes = require('./routes/adminRoutes');

function createApp() {
    const app = express();

    const allowedOrigins = config.frontendUrl
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

    app.use(helmet());
    app.use(cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
                return callback(null, true);
            }
            return callback(new Error('Not allowed by CORS'));
        },
        credentials: true
    }));

    app.use((req, res, next) => {
        if (req.originalUrl === '/api/payments/chapa/webhook') return next();
        return express.json({ limit: '1mb' })(req, res, next);
    });

    app.get('/api/health', (_req, res) => {
        res.json({
            status: 'ok',
            service: 'chirofreshdelivery Express API',
            supabase_configured: Boolean(config.supabaseUrl && config.supabaseAnonKey && config.supabaseServiceRoleKey),
            chapa_sandbox_configured: config.isChapaConfigured(),
            payment_mode: 'TEST_SANDBOX_ONLY',
            timestamp: new Date().toISOString()
        });
    });

    app.use('/api/auth', authRoutes);
    app.use('/api', productRoutes);
    app.use('/api/cart', cartRoutes);
    app.use('/api', orderRoutes);
    app.use('/api/farmer', farmerRoutes);
    app.use('/api/delivery', deliveryRoutes);
    app.use('/api/payments', paymentRoutes);
    app.use('/api/admin', adminRoutes);

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp };
