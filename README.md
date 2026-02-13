# KubeCommerce — Store Provisioning Platform

A production-capable platform that automatically provisions isolated **WooCommerce** stores on **Kubernetes** via **Helm**. Create, manage, and tear down fully functional ecommerce stores with a single click or API call.

![Dashboard](https://img.shields.io/badge/Dashboard-React-61DAFB?style=flat-square&logo=react)
![Backend](https://img.shields.io/badge/Backend-Node.js-339933?style=flat-square&logo=nodejs)
![Kubernetes](https://img.shields.io/badge/Infra-Kubernetes-326CE5?style=flat-square&logo=kubernetes)
![Helm](https://img.shields.io/badge/Deploy-Helm-0F1689?style=flat-square&logo=helm)

---

## 🏗️ Architecture

```
┌──────────────┐     ┌──────────────────────────────────────────┐
│   Dashboard   │────▶│  Backend / Orchestrator (Node.js)         │
│   (React)     │     │  ├── REST API (Express)                   │
│               │     │  ├── SQLite metadata DB                   │
│               │     │  ├── Worker (job queue + provisioner)      │
│               │     │  └── Helm CLI + kubectl                   │
└──────────────┘     └──────────────┬───────────────────────────┘
                                    │
                     ┌──────────────▼───────────────────────────┐
                     │       Kubernetes Cluster (k3d / k3s)      │
                     │                                            │
                     │  ┌─ store-abc ─────────────────────┐      │
                     │  │  WordPress Deployment             │      │
                     │  │  MariaDB StatefulSet + PVC         │      │
                     │  │  Ingress → store-abc.127.0.0.1.nip.io:8081 │   │
                     │  │  Secrets, ResourceQuota, LimitRange│      │
                     │  └───────────────────────────────────┘      │
                     │                                            │
                     │  ┌─ store-def ─────────────────────┐      │
                     │  │  (same per-store isolation)       │      │
                     │  └───────────────────────────────────┘      │
                     └────────────────────────────────────────────┘
```

**Key design principles:**
- **Namespace-per-store isolation** — each store runs in its own K8s namespace
- **Helm-driven provisioning** — `helm upgrade --install` for idempotent deploys
- **PVC-backed persistence** — MariaDB data survives pod restarts
- **DB-backed job queue** — workers claim jobs with retry and exponential backoff
- **No hardcoded secrets** — Kubernetes Secrets with auto-generated credentials

---

## 📋 Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Docker | 20.10+ | [docker.com](https://docs.docker.com/get-docker/) |
| k3d | 5.x | `curl -s https://raw.githubusercontent.com/k3d-io/k3d/main/install.sh \| bash` |
| kubectl | 1.27+ | [kubernetes.io](https://kubernetes.io/docs/tasks/tools/) |
| Helm | 3.12+ | `curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 \| bash` |
| Node.js | 20+ | [nodejs.org](https://nodejs.org/) |

---

## 🚀 Quick Start (Local with k3d)

### 1. Clone and setup

```bash
git clone <repo-url> && cd KubeCommerce
cp .env.example .env
```

### 2. Create k3d cluster

```bash
bash scripts/k3d-setup.sh
```

This creates a k3d cluster named `kubecommerce` with Traefik ingress mapped to port **8081**.

### 3. Install dependencies

```bash
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
```

### 4. Start backend

```bash
cd backend
npm run dev
```

The API starts at `http://localhost:4000`. Check health: `curl http://localhost:4000/health`

### 5. Start frontend

```bash
cd frontend
npm run dev
```

Dashboard available at `http://localhost:3000`.

### 6. Create your first store

**Option A: Dashboard UI**
1. Open `http://localhost:3000`
2. Click **Create Store**
3. Enter a name (e.g., `my-shop`)
4. Click **Create Store** and wait for READY status

**Option B: API**
```bash
curl -X POST http://localhost:4000/api/stores \
  -H "Content-Type: application/json" \
  -H "X-API-Key: changeme-api-key-for-dev" \
  -d '{"name": "my-shop"}'
```

### 7. Access the store

After the store reaches READY status, visit the URL shown in the dashboard. No `/etc/hosts` changes needed — we use `nip.io` for DNS resolution.

- **Storefront**: `http://store-<id>.127.0.0.1.nip.io:8081`
- **WP Admin**: `http://store-<id>.127.0.0.1.nip.io:8081/wp-admin`
- **Credentials**: `admin` / `admin123`

### 8. Demo: Order Flow

1. Visit the storefront URL
2. Add the "Sample T-Shirt" to cart
3. Proceed to checkout
4. Fill in billing details, select **Cash on Delivery**
5. Place the order
6. Confirm the order appears in WP Admin → WooCommerce → Orders

### 9. Delete the store

```bash
curl -X DELETE http://localhost:4000/api/stores/<store-id>?purge=true \
  -H "X-API-Key: changeme-api-key-for-dev"
```

Or use the **Delete** button in the dashboard.

---

## 📄 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/metrics` | Prometheus metrics |
| `GET` | `/api/stores` | List all stores with KPI summary |
| `GET` | `/api/stores/:id` | Store detail with events and jobs |
| `POST` | `/api/stores` | Create a new store |
| `DELETE` | `/api/stores/:id?purge=bool` | Delete a store |

**Authentication:** Include `X-API-Key` header. Set `API_KEY` env var (default: `changeme-api-key-for-dev`).

### Create Store Request

```json
{
  "name": "my-shop",
  "hostname": "my-shop.127.0.0.1.nip.io",
  "pvcSize": "1Gi"
}
```

Only `name` is required. `hostname` and `pvcSize` are optional.

---

## 📁 Project Structure

```
KubeCommerce/
├── backend/                  # Node.js orchestrator
│   ├── src/
│   │   ├── index.js          # Express app + worker startup
│   │   ├── db.js             # SQLite schema + prepared statements
│   │   ├── provisioner.js    # Namespace, Helm, readiness logic
│   │   ├── worker.js         # Job queue polling + retry
│   │   ├── metrics.js        # Prometheus-style metrics
│   │   ├── middleware/
│   │   │   └── auth.js       # API key middleware
│   │   └── routes/
│   │       └── stores.js     # REST API routes
│   └── Dockerfile
├── frontend/                 # React dashboard
│   ├── src/
│   │   ├── App.jsx           # Layout + routing
│   │   ├── api.js            # API client
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx # KPI cards + store table
│   │   │   └── StoreDetail.jsx
│   │   └── components/
│   │       ├── Sidebar.jsx
│   │       ├── KpiCard.jsx
│   │       ├── StatusBadge.jsx
│   │       ├── StoreTable.jsx
│   │       ├── CreateStoreModal.jsx
│   │       ├── ConfirmDialog.jsx
│   │       └── LogsPanel.jsx
│   └── Dockerfile
├── charts/
│   └── woocommerce/          # Helm chart for per-store deployment
│       ├── Chart.yaml
│       ├── values.yaml
│       ├── values-local.yaml
│       ├── values-prod.yaml
│       └── templates/
│           ├── deployment.yaml      # WordPress
│           ├── statefulset.yaml     # MariaDB + PVC
│           ├── service.yaml         # ClusterIP services
│           ├── ingress.yaml         # Traefik ingress
│           ├── secret.yaml          # DB + WP credentials
│           ├── configmap.yaml       # WP/WC config
│           ├── pvc.yaml             # WordPress data PVC
│           ├── resourcequota.yaml   # Namespace quotas
│           ├── setup-job.yaml       # WP-CLI WooCommerce setup
│           ├── _helpers.tpl         # Template helpers
│           └── NOTES.txt            # Post-install notes
├── scripts/
│   ├── k3d-setup.sh          # k3d cluster creation
│   └── demo.sh               # Interactive demo script
├── e2e/
│   └── test-store-lifecycle.sh  # Automated E2E tests
├── .github/workflows/
│   └── ci.yml                # GitHub Actions (lint + E2E)
├── .env.example
├── .gitignore
├── PRD.md                    # Product Requirements
├── system_design.md          # System Design & Tradeoffs
├── Techstack.md              # Technology Stack
└── README.md                 # This file
```

---

## ⚙️ Helm Chart Details

The `charts/woocommerce/` chart deploys per-store:

| Resource | Purpose |
|----------|---------|
| **Deployment** | WordPress 6.4 (Apache) with readiness/liveness probes |
| **StatefulSet** | MariaDB 10.11 with PVC for persistent data |
| **PVC** | WordPress wp-content (uploads, plugins) |
| **Service** | ClusterIP for WordPress (HTTP) + headless for MariaDB |
| **Ingress** | Traefik with configurable hostname |
| **Secret** | Auto-generated DB + WP admin credentials |
| **Job** | Post-install WP-CLI setup (WooCommerce + sample product + COD) |
| **ResourceQuota** | CPU, memory, pod, PVC limits per namespace |
| **LimitRange** | Default container resource constraints |

### Local vs Production Values

| Setting | `values-local.yaml` | `values-prod.yaml` |
|---------|---------------------|---------------------|
| Storage class | `local-path` | cluster default |
| DB PVC size | 1Gi | 5Gi |
| WP CPU limit | 300m | 1 |
| WP Memory limit | 384Mi | 1Gi |
| Resource quota | Disabled | Enabled |
| TLS | None | Placeholder |

---

## 🔒 Security

- **No hardcoded secrets** — Kubernetes Secrets with auto-generated random passwords
- **RBAC** — Provisioner uses minimum-privilege service account
- **ResourceQuota + LimitRange** — resource isolation per namespace
- **API key auth** — configurable via environment variable
- **Production secrets** — document SealedSecrets/ExternalSecrets as placeholders

### RBAC Policies

The provisioner service account needs:
```yaml
rules:
  - apiGroups: [""]
    resources: ["namespaces"]
    verbs: ["create", "delete", "get", "list"]
  - apiGroups: [""]
    resources: ["pods", "services", "secrets", "persistentvolumeclaims", "configmaps"]
    verbs: ["*"]
  - apiGroups: ["apps"]
    resources: ["deployments", "statefulsets"]
    verbs: ["*"]
  - apiGroups: ["networking.k8s.io"]
    resources: ["ingresses"]
    verbs: ["*"]
  - apiGroups: ["batch"]
    resources: ["jobs"]
    verbs: ["*"]
```

---

## 🧪 Testing

### Helm lint
```bash
helm lint ./charts/woocommerce
helm template test ./charts/woocommerce -f ./charts/woocommerce/values-local.yaml
```

### E2E test
```bash
# With backend running and k3d cluster active:
bash e2e/test-store-lifecycle.sh
```

### Interactive demo
```bash
bash scripts/demo.sh
```

---

## 🚢 Production Deployment (Automated VPS)

We provide a script to automate deployment on any Ubuntu/Debian VPS (e.g., AWS EC2, DigitalOcean, Hetzner).

**Prerequisites:**
- A fresh VPS (Ubuntu 22.04+ recommended) with at least 2GB RAM / 2 vCPUs.
- Root or sudo access.
- Ports 80 and 443 open.

**Steps:**
1. SSH into your VPS.
2. Clone the repo:
   ```bash
   git clone https://github.com/Soumyaditya25/Kubecommerce.git
   cd Kubecommerce
   ```
3. Run the deployment script:
   ```bash
   sudo bash scripts/deploy-vps.sh
   ```
4. The script will:
   - Install Docker, K3s, and Helm.
   - Build backend/frontend images locally.
   - Import images to K3s.
   - Deploy the platform with your **Public IP** (via `nip.io`).
5. Access your dashboard at `http://kubecommerce.<your-public-ip>.nip.io`

**Manual method:** See `scripts/deploy-vps.sh` for exact commands.

---

## 📊 Observability

- **Provisioning events** — stored in SQLite, displayed in dashboard timeline
- **Metrics endpoint** — `/metrics` exposes Prometheus-compatible counters:
  - `stores_created_total`
  - `provisioning_failures_total`
  - `stores_deleted_total`
  - `provisioning_time_seconds` (avg/min/max)
- **Health check** — `/health` for load balancer probes
- **WordPress probes** — readiness (30s) and liveness (120s) HTTP probes
- **MariaDB probes** — `mysqladmin ping` readiness and liveness

---


