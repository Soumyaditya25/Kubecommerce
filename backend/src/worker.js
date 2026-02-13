const { v4: uuidv4 } = require('uuid');
const { stmts, metrics } = require('./db');
const { provisionStore, deleteStore, logEvent } = require('./provisioner');

const POLL_INTERVAL = parseInt(process.env.WORKER_POLL_INTERVAL_MS || '5000', 10);
const MAX_PARALLEL = parseInt(process.env.MAX_PARALLEL_PROVISION || '5', 10);
const WORKER_ID = `worker-${uuidv4().split('-')[0]}`;

let activeJobs = 0;
let running = false;

/**
 * Exponential backoff delay in ms based on attempt number.
 */
function backoffDelay(attempt) {
    const base = 5000; // 5 seconds
    const maxDelay = 60000; // 60 seconds
    return Math.min(base * Math.pow(2, attempt - 1), maxDelay);
}

/**
 * Process a single job.
 */
async function processJob(job) {
    const jobId = job.id;
    const storeId = job.store_id;

    console.log(`[Worker ${WORKER_ID}] Processing job ${jobId} (type=${job.type}, attempt=${job.attempts + 1}/${job.max_attempts})`);

    // Claim the job
    const claimed = stmts.claimJob.run({ id: jobId, owner: WORKER_ID });
    if (claimed.changes === 0) {
        console.log(`[Worker ${WORKER_ID}] Job ${jobId} already claimed by another worker`);
        return;
    }

    activeJobs++;
    const startTime = Date.now();

    try {
        if (job.type === 'PROVISION') {
            await provisionStore({
                id: storeId,
                store_id: storeId,
                name: job.store_name,
                namespace: job.namespace,
                helm_release: job.helm_release,
                hostname: job.hostname,
                pvc_size: job.pvc_size,
                engine: job.engine,
            });
        } else if (job.type === 'DELETE' || job.type === 'DELETE_PURGE') {
            const purge = job.type === 'DELETE_PURGE';
            await deleteStore({
                id: storeId,
                store_id: storeId,
                namespace: job.namespace,
                helm_release: job.helm_release,
            }, purge);
        }

        // Mark job completed
        stmts.completeJob.run(jobId);

        const duration = (Date.now() - startTime) / 1000;
        console.log(`[Worker ${WORKER_ID}] Job ${jobId} completed in ${duration.toFixed(1)}s`);

        if (job.type === 'PROVISION') {
            metrics.provisioningTimeSamples.push(duration);
            // Keep only last 100 samples
            if (metrics.provisioningTimeSamples.length > 100) {
                metrics.provisioningTimeSamples.shift();
            }
        }
    } catch (err) {
        const errorMsg = err.message || 'Unknown error';
        console.error(`[Worker ${WORKER_ID}] Job ${jobId} failed:`, errorMsg);

        const attempts = job.attempts + 1;
        if (attempts < job.max_attempts) {
            // Retry with backoff
            const delay = backoffDelay(attempts);
            console.log(`[Worker ${WORKER_ID}] Retrying job ${jobId} in ${delay}ms (attempt ${attempts}/${job.max_attempts})`);
            logEvent(storeId, `Provisioning failed (attempt ${attempts}/${job.max_attempts}), retrying in ${delay / 1000}s: ${errorMsg}`, 'warn');

            setTimeout(() => {
                stmts.retryJob.run(jobId);
            }, delay);

            stmts.failJob.run({ id: jobId, status: 'RETRYING', error: errorMsg });
        } else {
            // Max attempts reached
            stmts.failJob.run({ id: jobId, status: 'FAILED', error: errorMsg });
            stmts.updateStoreError.run({ id: storeId, error: errorMsg });
            logEvent(storeId, `Provisioning failed permanently after ${attempts} attempts: ${errorMsg}`, 'error');
            metrics.provisioningFailuresTotal++;
        }
    } finally {
        activeJobs--;
    }
}

/**
 * Poll for pending jobs and process them.
 */
function pollJobs() {
    if (!running) return;

    try {
        const availableSlots = MAX_PARALLEL - activeJobs;
        if (availableSlots <= 0) {
            return;
        }

        const jobs = stmts.getPendingJobs.all(availableSlots);
        for (const job of jobs) {
            processJob(job).catch(err => {
                console.error(`[Worker ${WORKER_ID}] Unhandled error processing job:`, err);
            });
        }
    } catch (err) {
        console.error(`[Worker ${WORKER_ID}] Error polling jobs:`, err);
    }
}

/**
 * Start the worker polling loop.
 */
function startWorker() {
    running = true;
    console.log(`[Worker ${WORKER_ID}] Started (poll interval: ${POLL_INTERVAL}ms, max parallel: ${MAX_PARALLEL})`);

    const interval = setInterval(() => {
        pollJobs();
    }, POLL_INTERVAL);

    // Initial poll
    pollJobs();

    return {
        stop: () => {
            running = false;
            clearInterval(interval);
            console.log(`[Worker ${WORKER_ID}] Stopped`);
        },
        id: WORKER_ID,
    };
}

module.exports = { startWorker };
