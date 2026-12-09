class AppError extends Error {
    constructor(message, statusCode = 400, details = null) {
        super(message);
        this.statusCode = statusCode;
        this.details = details;
    }
}

const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

function notFoundHandler(req, res) {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, _next) {
    const status = err.statusCode || err.status || 500;
    const message = err.message || 'Internal server error';
    if (status >= 500) {
        console.error('[API Error]', err);
    }
    res.status(status).json({
        error: message,
        ...(err.details ? { details: err.details } : {})
    });
}

module.exports = { AppError, asyncHandler, notFoundHandler, errorHandler };
