const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { execSync } = require('child_process');
const yaml = require('js-yaml');

// Load environment variables manually since we aren't using dotenv
// Path: backend/scripts -> backend -> Urumi -> .env
const envPath = path.join(__dirname, '..', '..', '.env');
if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split('\n').forEach(line => {
        const [key, ...val] = line.split('=');
        if (key && !key.startsWith('#') && val.length) {
            process.env[key.trim()] = val.join('=').trim();
        }
    });
}

const DEFAULT_DOMAIN = process.env.DEFAULT_DOMAIN || '127.0.0.1.nip.io';
const INGRESS_PORT = process.env.INGRESS_PORT || '8081';
// Path: backend/scripts -> backend -> data -> db
const DB_PATH = path.join(__dirname, '..', 'data', 'kubecommerce.db');

console.log(`[Fix DNS] Using Domain: ${DEFAULT_DOMAIN}, Port: ${INGRESS_PORT}`);
console.log(`[Fix DNS] DB Path: ${DB_PATH}`);

const db = new Database(DB_PATH);

// Get all stores
const stores = db.prepare('SELECT * FROM stores').all();

console.log(`[Fix DNS] Found ${stores.length} stores to migrate.`);

// Path: backend/scripts -> backend -> Urumi -> charts
const HELM_CHART_PATH = path.join(__dirname, '..', '..', 'charts', 'woocommerce');
// Path: backend/scripts -> backend -> data -> values
const VALUES_DIR = path.join(__dirname, '..', 'data', 'values');

// Ensure KUBECONFIG
let kubeconfigPath = process.env.KUBECONFIG || path.join(require('os').homedir(), '.kube', 'kubecommerce-config');
if (kubeconfigPath.startsWith('~/')) {
    kubeconfigPath = path.join(require('os').homedir(), kubeconfigPath.slice(2));
}
process.env.KUBECONFIG = kubeconfigPath;
console.log(`[Fix DNS] Using KUBECONFIG: ${process.env.KUBECONFIG}`);

stores.forEach(store => {
    console.log(`\n[${store.name}] Processing...`);

    // Update hostname if it uses local.test
    let newHostname = store.hostname;
    // Strip .local.test or old domain
    if (store.hostname.includes('.local.test')) {
        newHostname = store.hostname.replace('.local.test', `.${DEFAULT_DOMAIN}`);
        // Handle case where hostname was just "store-xyz.local.test" -> "store-xyz.127.0.0.1.nip.io"
        // If replace logic is simple, assume suffix replacement.
        // Better: force rebuild from namespace/name
        const subdomain = store.namespace;
        newHostname = `${subdomain}.${DEFAULT_DOMAIN}`;
        console.log(`[${store.name}] Updating hostname: ${store.hostname} -> ${newHostname}`);
    } else if (!store.hostname.includes(DEFAULT_DOMAIN)) {
        const subdomain = store.namespace;
        newHostname = `${subdomain}.${DEFAULT_DOMAIN}`;
        console.log(`[${store.name}] Updating hostname to match default domain: ${store.hostname} -> ${newHostname}`);
    } else {
        console.log(`[${store.name}] Hostname already correct: ${store.hostname}`);
    }

    // Update URLs
    const portSuffix = (INGRESS_PORT === '80' || INGRESS_PORT === '443') ? '' : `:${INGRESS_PORT}`;
    const newStoreUrl = `http://${newHostname}${portSuffix}`;
    const newAdminUrl = `http://${newHostname}${portSuffix}/wp-admin`;

    // Update DB
    try {
        db.prepare('UPDATE stores SET hostname = ?, store_url = ?, admin_url = ? WHERE id = ?')
            .run(newHostname, newStoreUrl, newAdminUrl, store.id);
        console.log(`[${store.name}] DB Updated.`);
    } catch (err) {
        console.error(`[${store.name}] DB Update Failed:`, err.message);
        return;
    }

    // Generate new values file
    const values = {
        storeId: store.id,
        wordpress: {
            siteTitle: `Store ${store.name}`,
            adminUser: 'admin',
            adminEmail: `admin@${newHostname}`,
            port: INGRESS_PORT,
        },
        mariadb: { persistence: { size: store.pvc_size } },
        persistence: { size: store.pvc_size },
        ingress: { enabled: true, host: newHostname },
        woocommerce: { install: true, seedSampleProduct: true, enableCOD: true }
    };

    const valuesPath = path.join(VALUES_DIR, `values-store-${store.id}.yaml`);
    fs.writeFileSync(valuesPath, yaml.dump(values));
    console.log(`[${store.name}] Values file updated.`);

    // Helm Upgrade
    // Use values-local.yaml if exists
    const localValuesPath = path.join(HELM_CHART_PATH, 'values-local.yaml');
    let valuesArgs = `-f ${valuesPath}`;
    if (fs.existsSync(localValuesPath)) valuesArgs = `-f ${localValuesPath} ${valuesArgs}`;

    const cmd = `helm upgrade ${store.helm_release} ${HELM_CHART_PATH} -n ${store.namespace} ${valuesArgs} --wait --timeout 5m`;
    console.log(`[${store.name}] Running Helm Upgrade...`);
    try {
        execSync(cmd, { stdio: 'inherit', env: process.env });
        console.log(`[${store.name}] Helm Upgrade Success! Access at: ${newStoreUrl}`);
    } catch (err) {
        console.error(`[${store.name}] Helm Upgrade Failed:`, err.message);
    }
});

console.log('\n[Fix DNS] Migration Complete.');
