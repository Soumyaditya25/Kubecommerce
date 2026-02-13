#!/usr/bin/env bash
# demo.sh — End-to-end demo script for KubeCommerce Store Provisioning Platform
# Usage: ./scripts/demo.sh [API_URL]
set -euo pipefail

API_URL="${1:-http://localhost:4000/api}"
API_KEY="${API_KEY:-changeme-api-key-for-dev}"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color
BOLD='\033[1m'

log() { echo -e "${BLUE}[demo]${NC} $1"; }
success() { echo -e "${GREEN}[✓]${NC} $1"; }
warn() { echo -e "${YELLOW}[!]${NC} $1"; }
error() { echo -e "${RED}[✗]${NC} $1"; }

echo ""
echo -e "${BOLD}============================================${NC}"
echo -e "${BOLD}  KubeCommerce Store Provisioning Platform${NC}"
echo -e "${BOLD}  End-to-End Demo Script${NC}"
echo -e "${BOLD}============================================${NC}"
echo ""

# Check API health
log "Checking API health..."
HEALTH=$(curl -sf "$API_URL/../health" 2>/dev/null || echo "")
if [ -z "$HEALTH" ]; then
  error "Backend API is not running at $API_URL"
  echo "  Start it with: cd backend && npm run dev"
  exit 1
fi
success "API is healthy"

# Step 1: Create a store
STORE_NAME="demo-store-$(date +%s)"
log "Creating store: $STORE_NAME"

CREATE_RESPONSE=$(curl -sf -X POST "$API_URL/stores" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d "{\"name\": \"$STORE_NAME\"}")

STORE_ID=$(echo "$CREATE_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
STORE_NS=$(echo "$CREATE_RESPONSE" | grep -o '"namespace":"[^"]*"' | head -1 | cut -d'"' -f4)
HOSTNAME=$(echo "$CREATE_RESPONSE" | grep -o '"hostname":"[^"]*"' | head -1 | cut -d'"' -f4)

if [ -z "$STORE_ID" ]; then
  error "Failed to create store"
  echo "$CREATE_RESPONSE"
  exit 1
fi

success "Store created!"
echo "  ID:        $STORE_ID"
echo "  Namespace: $STORE_NS"
echo "  Hostname:  $HOSTNAME"

# Step 2: Wait for store to be READY
log "Waiting for store to be READY (this may take 5-10 minutes)..."

MAX_WAIT=600  # 10 minutes
ELAPSED=0
POLL_INTERVAL=15

while [ $ELAPSED -lt $MAX_WAIT ]; do
  STATUS_RESPONSE=$(curl -sf "$API_URL/stores/$STORE_ID" \
    -H "X-API-Key: $API_KEY" 2>/dev/null || echo "")

  STATUS=$(echo "$STATUS_RESPONSE" | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)

  if [ "$STATUS" = "READY" ]; then
    success "Store is READY!"
    STORE_URL=$(echo "$STATUS_RESPONSE" | grep -o '"store_url":"[^"]*"' | head -1 | cut -d'"' -f4)
    ADMIN_URL=$(echo "$STATUS_RESPONSE" | grep -o '"admin_url":"[^"]*"' | head -1 | cut -d'"' -f4)
    echo "  Store URL: $STORE_URL"
    echo "  Admin URL: $ADMIN_URL"
    break
  elif [ "$STATUS" = "FAILED" ]; then
    error "Store provisioning FAILED!"
    echo "$STATUS_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$STATUS_RESPONSE"
    exit 1
  fi

  echo -ne "  Status: $STATUS (${ELAPSED}s elapsed)...\r"
  sleep $POLL_INTERVAL
  ELAPSED=$((ELAPSED + POLL_INTERVAL))
done

if [ $ELAPSED -ge $MAX_WAIT ]; then
  error "Timeout waiting for store to be READY"
  exit 1
fi

echo ""
log "Add to /etc/hosts if not already done:"
echo "  echo '127.0.0.1 $HOSTNAME' | sudo tee -a /etc/hosts"
echo ""

# Step 3: Test storefront
log "Testing storefront access..."
STORE_HTTP=$(curl -sf -o /dev/null -w "%{http_code}" "http://$HOSTNAME" 2>/dev/null || echo "000")
if [ "$STORE_HTTP" = "200" ] || [ "$STORE_HTTP" = "302" ]; then
  success "Storefront is accessible (HTTP $STORE_HTTP)"
else
  warn "Storefront returned HTTP $STORE_HTTP (may need /etc/hosts entry)"
fi

# Step 4: Display store info
echo ""
echo -e "${BOLD}============================================${NC}"
echo -e "${GREEN}  Demo Store Created Successfully!${NC}"
echo ""
echo "  Open storefront: $STORE_URL"
echo "  Open WP admin:   $ADMIN_URL"
echo "  Username:        admin"
echo "  Password:        (check K8s secret)"
echo ""
echo "  To get the admin password:"
echo "  kubectl get secret -n $STORE_NS -o jsonpath='{.items[0].data.wordpress-password}' | base64 -d"
echo ""
echo -e "${BOLD}  Demo flow:${NC}"
echo "  1. Open storefront → browse products"
echo "  2. Add 'Sample T-Shirt' to cart"
echo "  3. Checkout with Cash on Delivery"
echo "  4. Confirm order in WP Admin → WooCommerce → Orders"
echo -e "${BOLD}============================================${NC}"

# Step 5: Wait for user to test, then clean up
echo ""
read -p "Press Enter to delete the store and clean up, or Ctrl+C to keep it..." -r

# Delete store
log "Deleting store $STORE_ID..."
DELETE_RESPONSE=$(curl -sf -X DELETE "$API_URL/stores/$STORE_ID?purge=true" \
  -H "X-API-Key: $API_KEY" 2>/dev/null || echo "")
success "Store deletion initiated"

# Wait for cleanup
sleep 10
log "Verifying cleanup..."

NS_CHECK=$(kubectl get namespace "$STORE_NS" 2>/dev/null || echo "not found")
if echo "$NS_CHECK" | grep -q "not found"; then
  success "Namespace $STORE_NS deleted"
else
  warn "Namespace $STORE_NS still exists (may take a moment)"
fi

echo ""
echo -e "${GREEN}Demo complete!${NC}"
