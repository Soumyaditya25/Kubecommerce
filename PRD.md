
# Store Provisioning Platform — PRD (WooCommerce engine)

---

## Executive Summary

This document specifies a minimal viable **Store Provisioning Platform** that provisions isolated, production-capable WooCommerce stores on Kubernetes using Helm-based deployments. The platform's primary goal is to automate store provisioning (create, monitor, delete) so users can obtain a working WooCommerce storefront (including product catalog and checkout) with persistence, stable HTTP URLs, and clean teardown. . 

---

## Scope

### In scope
- Provisioning fully functional **WooCommerce** stores (WordPress + WooCommerce plugin) on Kubernetes.
- Helm-based deployment charts and values files for **local** (k3d) and **VPS** (k3s) environments.
- Namespace-per-store isolation, PVC-backed database persistence (MariaDB), Ingress-based HTTP exposure with documented local domain approach.
- Dashboard (React) and backend API to trigger create/delete/list operations, show provisioning status (Provisioning / Ready / Failed), store URLs, and timestamps.
- Clean teardown: deleting a store removes Helm release resources and, by default, the namespace and release artifacts.
- Acceptance testing to demonstrate end-to-end order flow using WooCommerce checkout (test-friendly payment method). (Source: WooCommerce getting started).

### Out of scope
- Full MedusaJS implementation (may be added later; out of scope for this PRD).
- Non-WooCommerce engines, advanced multi-tenant SaaS features beyond namespace isolation.
- Custom payment gateway integration beyond WooCommerce default/test-friendly options.
- Company-specific AI features beyond provisioning (Urumi.ai branding only referenced).

---

## Target users & personas

- **Developer / DevOps engineer**: needs a reproducible, helm-driven way to provision customer stores in a Kubernetes environment.
- **Store owner / merchant (technical or assisted)**: desires a fast way to obtain a working WooCommerce storefront.
- **Urumi evaluator / reviewer**: will validate the platform against the Round 1 test criteria.

---

## Target user flows

> Note: UX focuses on minimal steps to fulfill the requirements: create → use → delete.

### 1. Browse → Store List
- User opens Dashboard; backend lists existing stores with: name, status (Provisioning/Ready/Failed), store URL(s), created timestamp, and delete action.

### 2. Create new store
- User clicks **Create New Store**.
- User provides minimal metadata: store name / identifier, desired public hostname (or default generated hostname).
- Backend triggers Kubernetes-native provisioning (namespace creation, Helm release install of WordPress + WooCommerce, PVC creation, Ingress).
- Dashboard shows status updates (Provisioning → Ready or Failed).
- On Ready, dashboard presents store URL(s) for storefront and admin.

### 3. Store Use: browse → cart → checkout
- User visits the store storefront (public URL).
- Add a product to cart (sample product created by installer or via WP admin).
- Checkout using a test-friendly payment method (e.g., Cash on Delivery / dummy gateway).
- Confirm order is visible in WooCommerce admin dashboard.

### 4. Admin
- Admin URL (WordPress admin) is provided on Ready; merchant logs in and views orders via WooCommerce admin UI.

### 5. Delete
- User clicks **Delete** on a store.
- Backend executes safe teardown: `helm uninstall` for release, optional PVC deletion policy, and namespace removal. Dashboard updates status until deleted.

---

## Features (user stories & acceptance criteria)

### Feature 1 — List stores
**User story:** As a user, I want to see all provisioned stores and their status so I can manage them.  
**Acceptance criteria:** Dashboard shows table of stores with status, URL(s), created timestamp, and actions (open, delete). Backend `GET /stores` returns stores and statuses.

### Feature 2 — Create store (WooCommerce)
**User story:** As a user, I want to create a WooCommerce store that is functioning end-to-end.  
**Acceptance criteria:** `POST /stores` accepts store name and hostname (optional). System creates namespace, Helm release with WordPress + WooCommerce, PVC(s) for DB and uploads, Service, and Ingress. On success, status becomes Ready and storefront + admin URLs are reachable. An order can be placed and is visible in WooCommerce admin. (Based on WooCommerce getting started). citeturn0search5

### Feature 3 — Delete store
**User story:** As a user, I want to delete a store and remove all related resources.  
**Acceptance criteria:** `DELETE /stores/:id` uninstalls Helm release and deletes namespace and associated ephemeral data as per retention policy. Dashboard removes entry or marks as Deleted.

### Feature 4 — Provisioning status & logs
**User story:** As a user, I want to view provisioning status and a short activity log for debugging.  
**Acceptance criteria:** Dashboard displays provisioning state transitions and recent events (create, helm install output, success/failure reason).

---

## Non-functional requirements

### Performance
- Provisioning time: practical target — document measured times during testing. (No fixed SLA given by provided materials.)

### Reliability
- Idempotent create operations: repeating `POST /stores` for same identifier should not produce conflicting resources; use `helm upgrade --install` pattern.
- Provisioning components must handle partial failures and present a clear failure reason.

### Security
- No hardcoded secrets in repository. Use Kubernetes Secrets for runtime credentials and document secret injection strategy (e.g., use external secret management in production). (Derived from Helm and Kubernetes patterns; WooCommerce stores require DB credentials). citeturn0search1

### Persistence & Data protection
- At minimum, DB (MySQL/MariaDB) must use PVC to preserve orders and store data across pod restarts. (WooCommerce requires persistent DB). citeturn0search2

### Compliance & Ownership
- User/merchant retains ownership of store data (WooCommerce is open-source and owners retain data control).

---

## Migration needs
- From local (k3d) to VPS (k3s), differences are primarily values files for Helm (ingress host, storageClass, and secrets). Provide `values-local.yaml` and `values-prod.yaml`. Document DNS strategy for production (real domains or DNS records) and local host mapping (e.g., /etc/hosts). (Pattern follows Helm best practices and local vs prod values).

---

## Testing & rollout checklist

### Pre-deployment (dev)
- [ ] Confirm k3d cluster and Helm CLI installed.
- [ ] Validate Helm charts with `helm lint`.
- [ ] Deploy sample WordPress + WooCommerce release in a namespace and confirm PVs bound and Ingress reachable (local host mapping).
- [ ] Create a sample product and place an order; confirm order shows in WooCommerce admin.

### Deployment (system)
- [ ] Deploy dashboard + backend, validate API endpoints (create/list/delete).
- [ ] Run `POST /stores` with test payload; observe namespace and release creation.
- [ ] Validate readiness/liveness for application pods.
- [ ] Test delete flow and resource cleanup.

### Production readiness
- [ ] Provide `values-prod.yaml` with production storageClass and ingress host.
- [ ] Document secrets management strategy (no in-repo secrets).
- [ ] Perform disaster recovery test: simulate node or pod failure, ensure data (PVC) persists.

---

## Risks & Mitigations

1. **Risk:** Provisioning failures due to Helm chart misconfiguration or resource limits.  
   **Mitigation:** Use `helm lint`, `helm install --wait`, and expose detailed provisioning logs in dashboard.

2. **Risk:** Data loss due to PVC deletion on teardown.  
   **Mitigation:** Implement clear retention policy; by default keep PVCs or snapshot them before deletion. Document behavior in README.

3. **Risk:** Hardcoded secrets accidentally committed.  
   **Mitigation:** Use Kubernetes Secrets, and in production use sealed-secrets or external secret manager. Enforce `.gitignore` rules and pre-commit hooks.

4. **Risk:** Ingress DNS mismatch between local and VPS.  
   **Mitigation:** Provide clear docs for `values-local.yaml` and `values-prod.yaml`; recommend /etc/hosts mapping for local and real DNS for prod.

---


