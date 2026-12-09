const { AppError } = require('./errorHandler');

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function isValidEthiopianPhone(phone) {
    const clean = String(phone || '').replace(/[\s-]/g, '');
    return /^(\+251|0)?9\d{8}$/.test(clean) || /^(\+251|0)?7\d{8}$/.test(clean);
}

function requireFields(body, fields) {
    for (const f of fields) {
        const val = body?.[f];
        if (val === undefined || val === null || (typeof val === 'string' && !val.trim())) {
            throw new AppError(`Missing required field: ${f}`, 400);
        }
    }
}

module.exports = { isValidEmail, isValidEthiopianPhone, requireFields };
