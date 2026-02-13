/**
 * API Key authentication middleware.
 * Expects X-API-Key header matching the API_KEY env var.
 * For demo purposes — production should use JWT/OAuth.
 */
function authMiddleware(req, res, next) {
    // Skip auth for health check and metrics
    if (req.path === '/health' || req.path === '/metrics') {
        return next();
    }

    const apiKey = process.env.API_KEY;
    if (!apiKey) {
        // If no API_KEY configured, skip auth (dev mode)
        return next();
    }

    const providedKey = req.headers['x-api-key'];
    if (!providedKey || providedKey !== apiKey) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Invalid or missing X-API-Key header',
        });
    }

    next();
}

module.exports = { authMiddleware };
