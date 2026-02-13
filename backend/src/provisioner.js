const { execSync, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { stmts } = require('./db');

const HELM_CHART_PATH = path.resolve(process.env.HELM_CHART_PATH || path.join(__dirname, '..', '..', 'charts', 'woocommerce'));
const HELM_TIMEOUT = process.env.HELM_TIMEOUT || '10m';
const DEFAULT_DOMAIN = process.env.DEFAULT_DOMAIN || 'local.test';
const VALUES_DIR = process.env.VALUES_DIR || path.join(__dirname, '..', 'data', 'values');

// Resolve KUBECONFIG — explicit env var > k3d export > default ~/.kube/config
function resolveKubeconfig() {
    if (process.env.KUBECONFIG && fs.existsSync(process.env.KUBECONFIG)) {
        return process.env.KUBECONFIG;
    }
    const k3dPath = path.join(require('os').homedir(), '.kube', 'kubecommerce-config');
    if (fs.existsSync(k3dPath)) {
        return k3dPath;
    }
    const defaultPath = path.join(require('os').homedir(), '.kube', 'config');
    return defaultPath;
}

const KUBECONFIG = resolveKubeconfig();
console.log(`[provisioner] Using KUBECONFIG: ${KUBECONFIG}`);

// Environment for all kubectl/helm subprocesses
const CMD_ENV = { ...process.env, KUBECONFIG };

// Ensure values directory exists
if (!fs.existsSync(VALUES_DIR)) {
    fs.mkdirSync(VALUES_DIR, { recursive: true });
}

function logEvent(storeId, message, level = 'info', rawOutput = null) {
    try {
        stmts.createEvent.run({ storeId, message, level, rawOutput });
    } catch (err) {
        console.error(`Failed to log event for store ${storeId}:`, err.message);
    }
}

function runCommand(cmd, storeId, description) {
    logEvent(storeId, `Running: ${description}`, 'info');
    console.log(`[${storeId}] ${description}: ${cmd}`);
    try {
        const output = execSync(cmd, {
            encoding: 'utf8',
            timeout: 15 * 60 * 1000, // 15 min max
            maxBuffer: 10 * 1024 * 1024,
            env: CMD_ENV,
        });
        logEvent(storeId, `Success: ${description}`, 'info', output.substring(0, 5000));
        return { success: true, output };
    } catch (err) {
        const errOutput = (err.stderr || err.stdout || err.message || '').substring(0, 5000);
        logEvent(storeId, `Failed: ${description}`, 'error', errOutput);
        console.error(`[${storeId}] Failed: ${description}`, errOutput);
        return { success: false, output: errOutput, error: err };
    }
}

/**
 * Generate per-store values YAML for helm install.
 */
function generateStoreValues(store) {
    const values = {
        storeId: store.id || store.store_id,
        wordpress: {
            siteTitle: `Store ${store.name}`,
            adminUser: 'admin',
            adminEmail: `admin@${store.hostname}`,
            port: process.env.INGRESS_PORT || '80',
        },
        mariadb: {
            persistence: {
                size: store.pvc_size || store.pvcSize || '1Gi',
            },
        },
        persistence: {
            size: store.pvc_size || store.pvcSize || '1Gi',
        },
        ingress: {
            enabled: true,
            host: store.hostname,
        },
        woocommerce: {
            install: true,
            seedSampleProduct: true,
            enableCOD: true,
        },
    };

    const valuesPath = path.join(VALUES_DIR, `values-store-${store.id || store.store_id}.yaml`);
    fs.writeFileSync(valuesPath, yaml.dump(values), 'utf8');
    return valuesPath;
}

/**
 * Create Kubernetes namespace for the store.
 */
function createNamespace(storeId, namespace) {
    // Check if namespace already exists (idempotent)
    const check = runCommand(
        `kubectl get namespace ${namespace} --no-headers 2>/dev/null || true`,
        storeId,
        'Check namespace exists'
    );

    if (check.output && check.output.includes(namespace)) {
        logEvent(storeId, `Namespace ${namespace} already exists`, 'info');
        return { success: true };
    }

    // Label the namespace with store-id for traceability
    return runCommand(
        `kubectl create namespace ${namespace} --dry-run=client -o yaml | kubectl apply -f - && kubectl label namespace ${namespace} kubecommerce.io/store-id=${storeId} --overwrite`,
        storeId,
        `Create namespace ${namespace}`
    );
}

/**
 * Install WooCommerce via Helm.
 */
function helmInstall(store) {
    const valuesPath = generateStoreValues(store);
    const storeId = store.id || store.store_id;
    const namespace = store.namespace;
    const release = store.helm_release || store.helmRelease;

    // Also use values-local.yaml if it exists
    const localValuesPath = path.join(HELM_CHART_PATH, 'values-local.yaml');
    let valuesArgs = '';
    if (fs.existsSync(localValuesPath)) {
        valuesArgs += ` -f ${localValuesPath}`;
    }
    valuesArgs += ` -f ${valuesPath}`;

    const cmd = `helm upgrade --install ${release} ${HELM_CHART_PATH} -n ${namespace} ${valuesArgs} --wait --timeout ${HELM_TIMEOUT} --create-namespace`;
    return runCommand(cmd, storeId, `Helm install ${release} in ${namespace}`);
}

/**
 * Wait for pods to be ready in the store namespace.
 */
function waitForReady(storeId, namespace, timeoutSec = 300) {
    logEvent(storeId, `Waiting for pods to be ready in ${namespace}...`, 'info');

    const startTime = Date.now();
    const pollInterval = 10000; // 10 seconds

    return new Promise((resolve) => {
        const check = () => {
            const elapsed = (Date.now() - startTime) / 1000;
            if (elapsed > timeoutSec) {
                logEvent(storeId, `Timeout waiting for pods in ${namespace}`, 'error');
                resolve({ success: false, output: 'Timeout waiting for pods to be ready' });
                return;
            }

            try {
                const result = execSync(
                    `kubectl get pods -n ${namespace} -o jsonpath='{.items[*].status.conditions[?(@.type=="Ready")].status}'`,
                    { encoding: 'utf8', timeout: 30000, env: CMD_ENV }
                );

                const statuses = result.trim().split(' ');
                const allReady = statuses.length > 0 && statuses.every(s => s === 'True');

                if (allReady) {
                    logEvent(storeId, `All pods ready in ${namespace}`, 'info');
                    resolve({ success: true });
                    return;
                }
            } catch (err) {
                // Pods may not exist yet
            }

            setTimeout(check, pollInterval);
        };

        check();
    });
}

/**
 * Run the full provisioning sequence for a store.
 */
async function provisionStore(store) {
    const storeId = store.id || store.store_id;
    const namespace = store.namespace;

    logEvent(storeId, 'Starting store provisioning', 'info');
    stmts.updateStoreStatus.run({ id: storeId, status: 'PROVISIONING' });

    // Step 1: Create namespace
    const nsResult = createNamespace(storeId, namespace);
    if (!nsResult.success) {
        throw new Error(`Failed to create namespace: ${nsResult.output}`);
    }

    // Step 2: Helm install
    logEvent(storeId, 'Installing WooCommerce via Helm...', 'info');
    const helmResult = helmInstall(store);
    if (!helmResult.success) {
        throw new Error(`Helm install failed: ${helmResult.output}`);
    }

    // Step 3: Wait for pods
    const readyResult = await waitForReady(storeId, namespace);
    if (!readyResult.success) {
        throw new Error(`Pods not ready: ${readyResult.output}`);
    }

    // Step 4: Update store URLs
    const hostname = store.hostname;
    const port = process.env.INGRESS_PORT || '80';
    const portSuffix = (port === '80' || port === '443') ? '' : `:${port}`;
    const storeUrl = `http://${hostname}${portSuffix}`;
    const adminUrl = `http://${hostname}${portSuffix}/wp-admin`;

    stmts.updateStoreUrls.run({
        id: storeId,
        storeUrl,
        adminUrl,
    });

    logEvent(storeId, `Store is READY. Storefront: ${storeUrl}, Admin: ${adminUrl}`, 'info');
    return { storeUrl, adminUrl };
}

/**
 * Delete a store: helm uninstall + namespace deletion.
 */
async function deleteStore(store, purge = false) {
    const storeId = store.id || store.store_id;
    const namespace = store.namespace;
    const release = store.helm_release || store.helmRelease;

    logEvent(storeId, `Deleting store (purge=${purge})...`, 'info');

    // Step 1: Helm uninstall
    runCommand(
        `helm uninstall ${release} -n ${namespace} --wait 2>/dev/null || true`,
        storeId,
        `Helm uninstall ${release}`
    );

    // Step 2: Delete namespace (this removes all resources including PVCs if present)
    if (purge) {
        runCommand(
            `kubectl delete namespace ${namespace} --wait=true 2>/dev/null || true`,
            storeId,
            `Delete namespace ${namespace} (purge)`
        );
    } else {
        // Delete namespace but note PVCs may be retained by storage class
        runCommand(
            `kubectl delete namespace ${namespace} --wait=true 2>/dev/null || true`,
            storeId,
            `Delete namespace ${namespace}`
        );
    }

    // Step 3: Cleanup generated values file
    const valuesPath = path.join(VALUES_DIR, `values-store-${storeId}.yaml`);
    if (fs.existsSync(valuesPath)) {
        fs.unlinkSync(valuesPath);
    }

    // Step 4: Clean up DB records
    stmts.deleteEventsByStoreId.run(storeId);
    stmts.deleteJobsByStoreId.run(storeId);
    stmts.deleteStore.run(storeId);

    logEvent(storeId, 'Store deleted successfully', 'info');
}

module.exports = {
    provisionStore,
    deleteStore,
    generateStoreValues,
    logEvent,
};
