# System Design & Tradeoffs — Store Provisioning Platform (WooCommerce)

---

## 1. Recommended Architecture (high level)

### Overview
The platform is an **infrastructure-first provisioning system** that automates creation of isolated WooCommerce stores on Kubernetes using Helm-based deployments. The architecture separates three logical layers:

- **Presentation layer**: React dashboard for create/list/delete and status.
- **Control plane / Orchestrator**: Backend API that records state and executes Kubernetes-native provisioning via Helm and the Kubernetes API.
- **Data plane (tenant namespaces)**: Each store runs in its own Kubernetes namespace using a Helm release that provisions WordPress + WooCommerce, MariaDB (StatefulSet/PVC), Service, and Ingress.

This design prioritizes end-to-end correctness (store → order → cleanup) while keeping the orchestration engine-agnostic for future Medusa support.

### Component responsibilities
- **Dashboard (React)**: CRUD UI, polling store status, displaying URLs and events.
- **Backend / Orchestrator**:
  - REST APIs: `POST /stores`, `GET /stores`, `GET /stores/:id`, `DELETE /stores/:id`
  - Persists store metadata (id, namespace, helm release, status, timestamps, errors)
  - Executes provisioning (`helm upgrade --install --wait`) and teardown (`helm uninstall`)
  - Emits provisioning events and metrics
- **Kubernetes cluster**: Namespaces, Deployments/StatefulSets, Services, PVCs, Secrets, Ingress, ResourceQuota, LimitRange.
- **Ingress Controller**: Traefik (default in k3s) to route HTTP traffic.
- **Storage**: PVC-backed MariaDB for order and product persistence.

---

## 1.a Ingress Controller
- **Controller**: Traefik (bundled with k3s; enabled in k3d for local parity)
- **Domains**: `store-<id>.127.0.0.1.nip.io` for local development (auto-resolves via nip.io wildcard DNS — no `/etc/hosts` needed)
- **Reasoning**: Keeps local and production environments identical and avoids extra ingress setup.

---

## 2. Key Data Model

- **Store**: id, name, namespace, helm_release, engine, hostname(s), created_at, status, last_error
- **ProvisionEvent**: store_id, timestamp, message, level
- **User (optional)**: id, email, max_stores_allowed

These map directly to Kubernetes namespaces and Helm releases.

---

## 3. API Surface

- `POST /stores` — create a store. Body: { name, hostname (optional), values: { ingress.host, pvc.size, resources } }  
  - Behavior: create DB Store record (PROVISIONING), create namespace, run `helm upgrade --install` with templated values in namespace, stream events to ProvisionEvent, set status READY on success, FAILED on error.
- `GET /stores` — list all stores with status and URLs.
- `GET /stores/:id` — store details and recent events.
- `DELETE /stores/:id` — teardown: `helm uninstall` then delete namespace (behavior documented; PVCs retained or deleted per retained policy).

---

## 4. Caching, Queueing & Provisioning Flow

### Provisioning strategy
- Use an **orchestrator process** that performs synchronous orchestration with retries:
  1. Insert Store record with status=PROVISIONING.
  2. Create namespace and apply ResourceQuota/LimitRange templates.
  3. Run `helm upgrade --install` with `--wait` and per-release values file (namespace-specific).
  4. Poll Kubernetes for pod readiness (readiness probes). On success, mark READY; on timeout/helm failure, mark FAILED and include logs.
- For concurrency and durability, implement a simple **work queue** backed by the orchestration DB: push a job per store and have worker(s) pop jobs and execute steps. This avoids using external messaging systems while ensuring idempotency and retry semantics.

### Why this approach?
- Using Helm CLI/API and Kubernetes primitives aligns with the task requirement (Helm mandatory).  
- A DB-backed work queue keeps the system lightweight and recoverable: if orchestrator restarts, workers resume from DB state.
**Idempotent provisioning (exact):** The orchestrator uses `helm upgrade --install <release> ./charts/woocommerce -n <namespace> -f values-<store>.yaml --wait --timeout 10m`. This command installs if absent or upgrades if present, making retries safe.

**Worker durability & concurrency:** Jobs are persisted in the orchestration DB (jobs table). Workers claim jobs (single active owner) and implement leader-election/claim semantics so two workers cannot provision the same store concurrently. Configurable `maxParallelProvision` (default 5) throttles concurrency. Retries: 3 attempts with exponential backoff.


---

## 5. Inventory & Order Consistency (WooCommerce specifics)

- **Order flow**: WooCommerce handles cart, checkout, and order persistence within WordPress + MySQL/MariaDB. The platform does not need to mediate order processing.
- **Inventory model**: For Round 1, default WooCommerce stock management is sufficient. Any system-level inventory consistency (e.g., distributed stock across stores) is out of scope.
- **DB persistence**: Ensuring PVCs are used for MariaDB is critical to preserve orders and products across pod restarts.

---

## 6. Observability & Failure Handling

- **Events & logs**: ProvisionEvent captures key orchestration steps. Backend stores helm/kubectl error output for post-mortem.
- **Health checks**: WordPress and MariaDB deployments include readiness/liveness probes (HTTP probe for WordPress pod, TCP for DB).
- **Failure modes**:
  - Helm/chart misconfig → mark FAILED, include helm output.
  - PVC or storage class not available → FAILED.
  - Ingress not resolvable locally → document local host mapping; mark store READY if service targets ready pods but warn on DNS.
- **Minimal metrics:** Orchestrator exposes Prometheus-style metrics: `stores_created_total`, `provisioning_time_seconds` (histogram), `provisioning_failures_total`, `stores_deleted_total`. These plus basic pod metrics (CPU/memory) are sufficient to alert on provisioning regressions.


---

## 7. Security, Multi-tenant Isolation & Guardrails

- **Isolation**: Namespace-per-store; per-namespace ResourceQuota and LimitRange to limit CPU/memory and number of pods. Namespaces reduce blast radius.
- **Secrets**: No hardcoded secrets in repo. Use Kubernetes Secrets for DB credentials (generated per-store by Helm chart). For production, recommend sealed-secrets or external secret manager (documented as operational step).
- **RBAC**: Provisioner service account uses minimal permissions: namespace create, helm-relevant permissions (create/list/watch deployments, statefulsets, services, secrets, pvcs), and delete within created namespaces.
- **NetworkPolicies**: Deny-by-default per namespace allowing traffic only from ingress controller and within namespace (optional advanced hardening).
- **Resource quotas**: Enforce default PVC size limit and CPU/memory request/limit to prevent abuse.
- **Secrets & Secret Management:** Per-store credentials (DB user/password, WordPress admin password) are generated at provisioning time and stored in Kubernetes Secrets. For production we recommend Sealed Secrets (git-friendly encrypted secrets) or ExternalSecrets (sync from Vault / cloud secret manager). The orchestrator only stores secret *names* (not plaintext) and injects them into Helm values at install time. No plaintext secrets are kept in the repo.

---

## 8. Upgrade, Rollback & Teardown

- **Upgrade path**: Use Helm upgrade for chart changes. Values files determine local vs prod differences (`values-local.yaml` vs `values-prod.yaml`).
- **Rollback**: Helm rollback to previous release if upgrade fails. Orchestrator tracks release versions and can initiate `helm rollback`.
- **Teardown**: `helm uninstall` followed by namespace deletion. PVC retention behavior must be explicit (default: retain; operator/admin can purge on explicit request). Backups/snapshots recommended for production data retention.
- **Backups & Restore:** Use Velero or the storage-provider snapshot feature to schedule daily snapshots of MariaDB PVCs. Restore process (high-level): (1) create a new namespace `store-<id>-restore`, (2) restore PVC snapshot to a new PVC, (3) install WordPress Helm chart pointing to restored PVC (or reattach PVC to MariaDB StatefulSet). Default policy: retain PVCs on `DELETE` and require explicit `DELETE ?purge=true` to remove data.

---

## 9. Tradeoffs & Rationale

### Monolith (WooCommerce) vs Headless (Medusa) — decision
- **Choice**: Use **WooCommerce** (WordPress + WooCommerce) as the Round 1 engine.  
- **Rationale**:
  - **Faster time-to-DOD**: WooCommerce provides an out-of-the-box storefront, admin UI, and checkout flows—minimizing application work and focusing effort on orchestration, isolation, persistence, and Helm-based deployments (the core evaluation criteria).
  - **Lower operational surface**: Single codebase (PHP), established Helm charts (WordPress + MariaDB) reduce failure modes during demo.
  - **Engine-agnostic orchestration**: The orchestrator works at namespace/helm-release level; swapping Medusa later requires providing a Medusa Helm chart and values—no architectural changes to orchestration logic.
- **Tradeoffs**:
  - **Scalability**: WooCommerce is less naturally horizontally scalable than a headless Node.js backend in certain high-concurrency scenarios. However, for Round 1 demos and typical small stores this is acceptable.
  - **Customization**: WooCommerce customizations rely on PHP plugins/themes; deeper programmatic integrations are harder than headless APIs.
  - **Operational complexity**: WordPress plugins/upgrades require careful management; however established charts and lifecycle practices mitigate risks.

### Using Helm CLI/Release per-store vs Operator/CRD
- **Helm per-store (Recommended for Round 1)**:
  - **Pros**: Simpler to implement; aligns with requirement to use Helm; predictable mapping between release and namespace.
  - **Cons**: Less declarative than CRD-based controller; orchestrator must handle idempotency and retries.
- **Operator / CRD (Long-term option)**:
  - **Pros**: Declarative reconciliation, automatic recovery on orchestrator restarts.
  - **Cons**: Higher implementation complexity and learning curve; increased delivery risk for Round 1.

### Work queue: DB-backed vs External MQ
- **DB-backed queue (Recommended)**:
  - **Pros**: Simpler, fewer moving parts; restarts recoverable.
  - **Cons**: Less performant for extreme concurrency.
- **External MQ (Rabbit/Kafka)** is unnecessary for Round 1 and would add complexity.

---

## 10. Explicit Constraints (from brief & WooCommerce)
- Must use Helm charts for store provisioning.  
- Must run on local Kubernetes (k3d) and be deployable to k3s via values changes.  
- Each store must have persistent DB storage to support orders.  
- Namespace-per-store isolation preferred.

---

## 11. CI & Testing

- `helm lint` and `helm template`
- E2E test: create store → checkout → delete store
- Orchestrator restart recovery test
**CI E2E (example):**
- `helm lint ./charts/woocommerce`
- `helm template ./charts/woocommerce -f values-local.yaml`
- Create ephemeral k3d cluster, deploy orchestrator:
  - `k3d cluster create kubecommerce-test && helm install orchestrator ./charts/orchestrator -f values-local.yaml`
- Scripted test:
  1. `POST /stores { "name":"ci-demo", "hostname":"store-ci.127.0.0.1.nip.io" }`
  2. wait for `GET /stores/:id` status READY (poll)
  3. `curl http://store-ci.127.0.0.1.nip.io:8081` -> add product to cart -> checkout (COD) via HTTP script
  4. confirm order via WordPress admin API
  5. `DELETE /stores/:id?purge=true`


---

## 12. Defaults

- Local domain: `store-<id>.127.0.0.1.nip.io:8081`
- PVC retention: retain
- Backup: daily (prod)
- Helm timeout: 10m
- Max parallel provisioning: 5
**Example per-namespace ResourceQuota (recommended defaults):**
- cpu requests sum: 500m
- memory requests sum: 1Gi
- max pods: 10
- max persistent volume size: 10Gi
These are configurable via Helm values per-store.


---



