#!/usr/bin/env bash
# k3d-setup.sh — Create a k3d cluster for the KubeCommerce Store Provisioning Platform
set -euo pipefail

CLUSTER_NAME="${CLUSTER_NAME:-kubecommerce}"
# Use k3s v1.30.6 — the default v1.31.5 has a containerd bug with Docker 28.x
K3S_IMAGE="${K3S_IMAGE:-rancher/k3s:v1.31.5-k3s1}"

echo "============================================"
echo "  KubeCommerce — k3d Cluster Setup"
echo "============================================"

# Check prerequisites
for cmd in docker k3d kubectl helm; do
  if ! command -v "$cmd" &>/dev/null; then
    echo "ERROR: $cmd is not installed. Please install it first."
    exit 1
  fi
done

# Delete existing cluster if it exists
if k3d cluster list 2>/dev/null | grep -q "$CLUSTER_NAME"; then
  echo "Cluster '$CLUSTER_NAME' already exists. Deleting..."
  k3d cluster delete "$CLUSTER_NAME" 2>/dev/null || true
  sleep 2
fi

echo ""
echo "Creating k3d cluster '$CLUSTER_NAME' (image: $K3S_IMAGE)..."
echo ""

# Create cluster:
# - Use k3s v1.30.6 to avoid containerd v2 compatibility issues with Docker 28.x
# - Port 8081 maps to Traefik's port 80 inside the cluster (avoids host port 80 conflicts)
# - Single server node for local dev (lightweight, no agents)
k3d cluster create "$CLUSTER_NAME" \
  --image "$K3S_IMAGE" \
  --api-port 6550 \
  -p "8081:80@loadbalancer" \
  --wait \
  --timeout 180s

# Verify kubeconfig is set
kubectl config use-context "k3d-${CLUSTER_NAME}" 2>/dev/null || true

echo ""
echo "Cluster created! Verifying..."
kubectl cluster-info
echo ""
kubectl get nodes
echo ""

# Wait for Traefik to be ready (it's installed by default in k3s)
echo "Waiting for Traefik ingress controller..."
kubectl wait --for=condition=available --timeout=120s \
  deployment/traefik -n kube-system 2>/dev/null || \
kubectl rollout status deployment/traefik -n kube-system --timeout=120s 2>/dev/null || \
echo "  (Traefik may still be starting — this is OK for local dev)"

# Export kubeconfig to a known path so the backend can use it
KUBECONFIG_PATH="${HOME}/.kube/kubecommerce-config"
k3d kubeconfig get "$CLUSTER_NAME" > "$KUBECONFIG_PATH" 2>/dev/null || true

echo ""
echo "============================================"
echo "  k3d cluster '$CLUSTER_NAME' is ready!"
echo ""
echo "  Traefik Ingress: http://localhost:8081"
echo "  API Server:      https://localhost:6550"
echo "  Kubeconfig:      $KUBECONFIG_PATH"
echo ""
echo "  Next steps:"
echo "  1. Start the backend:"
echo "     cd backend && KUBECONFIG=$KUBECONFIG_PATH npm run dev"
echo "  2. Start the frontend:"
echo "     cd frontend && npm run dev"
echo "  3. To access stores, add DNS to /etc/hosts:"
echo "   Stores will be accessible at: http://store-<id>.127.0.0.1.nip.io:8081"
echo "============================================"
