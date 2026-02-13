const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');

// Load env if .env file exists
try {
    const envPath = path.join(__dirname, '..', '..', '.env');
    const fs = require('fs');
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf8');
        envContent.split('\n').forEach(line => {
            const [key, ...val] = line.split('=');
            if (key && !key.startsWith('#') && val.length) {
                process.env[key.trim()] = val.join('=').trim();
            }
        });
    }
} catch (e) {
    // Ignore
}

const { authMiddleware } = require('./middleware/auth');
const storesRouter = require('./routes/stores');
const { metricsHandler } = require('./metrics');
const { startWorker } = require('./worker');

const app = express();
const PORT = parseInt(process.env.PORT || '4000', 10);

// Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(morgan('short'));

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Metrics
app.get('/metrics', metricsHandler);

// API routes (protected by API key)
app.use('/api/stores', authMiddleware, storesRouter);

// Serve frontend static files in production
const frontendPath = path.join(__dirname, '..', '..', 'frontend', 'dist');
const fs = require('fs');
if (fs.existsSync(frontendPath)) {
    app.use(express.static(frontendPath));
    app.get('*', (req, res) => {
        if (!req.path.startsWith('/api') && !req.path.startsWith('/health') && !req.path.startsWith('/metrics')) {
            res.sendFile(path.join(frontendPath, 'index.html'));
        }
    });
}

// Error handler
app.use((err, req, res, _next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`==============================================`);
    console.log(`  KubeCommerce Store Provisioning Platform`);
    console.log(`  Backend API running on port ${PORT}`);
    console.log(`  Health: http://localhost:${PORT}/health`);
    console.log(`  API:    http://localhost:${PORT}/api/stores`);
    console.log(`==============================================`);

    // Start worker
    const worker = startWorker();
    console.log(`  Worker: ${worker.id}`);

    // Graceful shutdown
    process.on('SIGTERM', () => {
        console.log('SIGTERM received. Shutting down...');
        worker.stop();
        process.exit(0);
    });
    process.on('SIGINT', () => {
        console.log('SIGINT received. Shutting down...');
        worker.stop();
        process.exit(0);
    });
});
