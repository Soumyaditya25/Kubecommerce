const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { stmts, metrics } = require('../db');

const router = express.Router();

/**
 * POST /api/stores - Create a new store
 */
router.post('/', (req, res) => {
    try {
        const { name, hostname, pvcSize, engine } = req.body;

        // Validate
        if (!name || typeof name !== 'string' || name.trim().length === 0) {
            return res.status(400).json({ error: 'Store name is required' });
        }
        if (name.trim().length > 63) {
            return res.status(400).json({ error: 'Store name must be 63 characters or less' });
        }
        // Only allow alphanum, dashes, underscores
        const sanitizedName = name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');

        const id = uuidv4();
        const namespace = `store-${id.split('-')[0]}`;
        const helmRelease = `wc-${id.split('-')[0]}`;
        const defaultDomain = process.env.DEFAULT_DOMAIN || 'local.test';
        const storeHostname = hostname || `${namespace}.${defaultDomain}`;
        const storeEngine = engine || 'woocommerce';
        const storePvcSize = pvcSize || '1Gi';

        // Create store record
        stmts.createStore.run({
            id,
            name: sanitizedName,
            namespace,
            helmRelease,
            hostname: storeHostname,
            engine: storeEngine,
            status: 'PROVISIONING',
            pvcSize: storePvcSize,
        });

        // Create provision job
        const jobId = uuidv4();
        stmts.createJob.run({
            id: jobId,
            storeId: id,
            type: 'PROVISION',
            maxAttempts: 3,
        });

        // Log event
        stmts.createEvent.run({
            storeId: id,
            message: `Store "${sanitizedName}" creation initiated`,
            level: 'info',
            rawOutput: null,
        });

        metrics.storesCreatedTotal++;

        const store = stmts.getStore.get(id);

        res.status(201).json({
            id: store.id,
            name: store.name,
            namespace: store.namespace,
            hostname: store.hostname,
            status: store.status,
            created_at: store.created_at,
        });
    } catch (err) {
        console.error('Error creating store:', err);
        res.status(500).json({ error: 'Failed to create store', message: err.message });
    }
});

/**
 * GET /api/stores - List all stores
 */
router.get('/', (req, res) => {
    try {
        const stores = stmts.listStores.all();
        const counts = stmts.getStoreCounts.get();

        res.json({
            stores,
            summary: {
                total: counts.total,
                ready: counts.ready,
                provisioning: counts.provisioning,
                failed: counts.failed,
                deleting: counts.deleting,
            },
        });
    } catch (err) {
        console.error('Error listing stores:', err);
        res.status(500).json({ error: 'Failed to list stores' });
    }
});

/**
 * GET /api/stores/:id - Get store detail
 */
router.get('/:id', (req, res) => {
    try {
        const store = stmts.getStore.get(req.params.id);
        if (!store) {
            return res.status(404).json({ error: 'Store not found' });
        }

        const events = stmts.getEventsByStoreId.all(req.params.id);
        const jobs = stmts.getJobsByStoreId.all(req.params.id);

        res.json({ store, events, jobs });
    } catch (err) {
        console.error('Error getting store:', err);
        res.status(500).json({ error: 'Failed to get store details' });
    }
});

/**
 * DELETE /api/stores/:id - Delete a store
 */
router.delete('/:id', (req, res) => {
    try {
        const store = stmts.getStore.get(req.params.id);
        if (!store) {
            return res.status(404).json({ error: 'Store not found' });
        }

        if (store.status === 'DELETING') {
            return res.status(409).json({ error: 'Store is already being deleted' });
        }

        const purge = req.query.purge === 'true';

        // Update status to DELETING
        stmts.updateStoreStatus.run({ id: store.id, status: 'DELETING' });

        // Create delete job
        const jobId = uuidv4();
        stmts.createJob.run({
            id: jobId,
            storeId: store.id,
            type: purge ? 'DELETE_PURGE' : 'DELETE',
            maxAttempts: 3,
        });

        // Log event
        stmts.createEvent.run({
            storeId: store.id,
            message: `Store deletion initiated${purge ? ' (with PVC purge)' : ''}`,
            level: 'info',
            rawOutput: null,
        });

        metrics.storesDeletedTotal++;

        res.status(202).json({
            id: store.id,
            status: 'DELETING',
            message: 'Store deletion initiated',
        });
    } catch (err) {
        console.error('Error deleting store:', err);
        res.status(500).json({ error: 'Failed to delete store' });
    }
});

module.exports = router;
