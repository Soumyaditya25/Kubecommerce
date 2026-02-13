#!/usr/bin/env bash
# E2E test: Store lifecycle — create → wait → verify → delete
set -euo pipefail

API_URL="${API_URL:-http://localhost:4000/api}"
API_KEY="${API_KEY:-changeme-api-key-for-dev}"

PASS=0
FAIL=0
TESTS=0

assert() {
  TESTS=$((TESTS + 1))
  if [ "$1" = "0" ]; then
    PASS=$((PASS + 1))
    echo "  ✓ $2"
  else
    FAIL=$((FAIL + 1))
    echo "  ✗ $2"
  fi
}

echo "============================================"
echo "  E2E Test: Store Lifecycle"
echo "============================================"

# Test 1: Health check
echo ""
echo "Test 1: API Health Check"
HEALTH_STATUS=$(curl -sf -o /dev/null -w "%{http_code}" "$API_URL/../health")
assert "$([ "$HEALTH_STATUS" = "200" ] && echo 0 || echo 1)" "Health endpoint returns 200 (got $HEALTH_STATUS)"

# Test 2: List stores (initial)
echo ""
echo "Test 2: List Stores"
LIST_RESPONSE=$(curl -sf "$API_URL/stores" -H "X-API-Key: $API_KEY")
assert "$(echo "$LIST_RESPONSE" | grep -q '"stores"' && echo 0 || echo 1)" "List stores returns valid response"

# Test 3: Create store
echo ""
echo "Test 3: Create Store"
STORE_NAME="e2e-test-$(date +%s)"
CREATE_RESPONSE=$(curl -sf -X POST "$API_URL/stores" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d "{\"name\": \"$STORE_NAME\"}")

STORE_ID=$(echo "$CREATE_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
assert "$([ -n "$STORE_ID" ] && echo 0 || echo 1)" "Store created with ID=$STORE_ID"

STATUS=$(echo "$CREATE_RESPONSE" | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)
assert "$([ "$STATUS" = "PROVISIONING" ] && echo 0 || echo 1)" "Initial status is PROVISIONING (got $STATUS)"

NAMESPACE=$(echo "$CREATE_RESPONSE" | grep -o '"namespace":"[^"]*"' | head -1 | cut -d'"' -f4)
assert "$([ -n "$NAMESPACE" ] && echo 0 || echo 1)" "Namespace assigned: $NAMESPACE"

# Test 4: Get store detail
echo ""
echo "Test 4: Get Store Detail"
DETAIL_RESPONSE=$(curl -sf "$API_URL/stores/$STORE_ID" -H "X-API-Key: $API_KEY")
assert "$(echo "$DETAIL_RESPONSE" | grep -q "$STORE_ID" && echo 0 || echo 1)" "Detail endpoint returns store data"
assert "$(echo "$DETAIL_RESPONSE" | grep -q '"events"' && echo 0 || echo 1)" "Detail includes events array"

# Test 5: Wait for provisioning (or timeout)
echo ""
echo "Test 5: Wait for Provisioning (max 10min)"
MAX_WAIT=600
ELAPSED=0
FINAL_STATUS="UNKNOWN"

while [ $ELAPSED -lt $MAX_WAIT ]; do
  STATUS_RESPONSE=$(curl -sf "$API_URL/stores/$STORE_ID" -H "X-API-Key: $API_KEY" 2>/dev/null || echo "")
  CURRENT_STATUS=$(echo "$STATUS_RESPONSE" | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)

  if [ "$CURRENT_STATUS" = "READY" ] || [ "$CURRENT_STATUS" = "FAILED" ]; then
    FINAL_STATUS="$CURRENT_STATUS"
    break
  fi

  echo -ne "  Waiting... $CURRENT_STATUS (${ELAPSED}s)\r"
  sleep 15
  ELAPSED=$((ELAPSED + 15))
done

assert "$([ "$FINAL_STATUS" = "READY" ] && echo 0 || echo 1)" "Store reached READY status (got $FINAL_STATUS)"

# Test 6: Verify storefront accessible (if READY)
echo ""
echo "Test 6: Storefront Access"
if [ "$FINAL_STATUS" = "READY" ]; then
  STORE_URL=$(echo "$STATUS_RESPONSE" | grep -o '"store_url":"[^"]*"' | head -1 | cut -d'"' -f4)
  HOSTNAME=$(echo "$STATUS_RESPONSE" | grep -o '"hostname":"[^"]*"' | head -1 | cut -d'"' -f4)

  # Try accessing via cluster IP (port-forward or direct)
  HTTP_CODE=$(curl -sf -o /dev/null -w "%{http_code}" "http://$HOSTNAME" 2>/dev/null || echo "000")
  assert "$([ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "302" ] && echo 0 || echo 1)" "Storefront HTTP response (got $HTTP_CODE, needs /etc/hosts)"
else
  echo "  ⚠ Skipping storefront test (store not READY)"
fi

# Test 7: Delete store
echo ""
echo "Test 7: Delete Store"
DELETE_RESPONSE=$(curl -sf -X DELETE "$API_URL/stores/$STORE_ID?purge=true" \
  -H "X-API-Key: $API_KEY")
DELETE_STATUS=$(echo "$DELETE_RESPONSE" | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)
assert "$([ "$DELETE_STATUS" = "DELETING" ] && echo 0 || echo 1)" "Delete returns DELETING status"

# Wait for deletion
sleep 30

# Test 8: Verify deletion
echo ""
echo "Test 8: Verify Deletion"
VERIFY_RESPONSE=$(curl -sf -o /dev/null -w "%{http_code}" "$API_URL/stores/$STORE_ID" -H "X-API-Key: $API_KEY" 2>/dev/null || echo "404")
assert "$([ "$VERIFY_RESPONSE" = "404" ] && echo 0 || echo 1)" "Store no longer found (HTTP $VERIFY_RESPONSE)"

# Summary
echo ""
echo "============================================"
echo "  Results: $PASS passed, $FAIL failed, $TESTS total"
echo "============================================"

[ $FAIL -eq 0 ] && exit 0 || exit 1
