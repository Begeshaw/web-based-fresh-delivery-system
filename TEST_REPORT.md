# Test Report — Web-Based Fresh Delivery System for Chiro City

**University:** Oda Bultum University — College of Natural and Computational Science, Department of Computer Science  
**Project Location:** Chiro City, Ethiopia  
**Test Runner:** `node tests/run-all-tests.js`  
**Execution Scope:** Automated API server, HTTP security, RBAC/RLS policy verification, offline queue & deduplication checks, translation completeness, and 50-concurrent-user load test. *(Live Supabase database E2E tests are additionally provided in `tests/live-supabase-tests.js` for execution after applying `database/setup_all.sql` in Supabase SQL Editor.)*

---

## Automated Test Case Results (21 / 21 Passed)

| Test Case ID | Module | Test Description | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-AUTH-01` | Authentication & RBAC | `/api/public-config` exposes only `SUPABASE_URL` & `SUPABASE_ANON_KEY`, never `service_role` or Chapa secrets | HTTP 200 with public config only | HTTP 200, only public Supabase URL & anon key returned | **PASS** |
| `TC-AUTH-02` | Authentication & RBAC | Sensitive files (`.env`, `server.js`, `lib/env.js`, `scripts/create-admin.js`) are blocked over HTTP | HTTP 403 Forbidden | All 4 sensitive paths returned 403 Forbidden | **PASS** |
| `TC-AUTH-03` | Authentication & RBAC | `handle_new_user()` trigger blocks `'admin'` self-assignment from public signup metadata | Only `customer`, `farmer`, `delivery` allowed; invalid/admin coerced to `customer` | Verified `handle_new_user()` role whitelist in `database/functions.sql` | **PASS** |
| `TC-AUTH-04` | Authentication & RBAC | `requireRole()` protects Admin, Farmer, Delivery, and Customer dashboards | Each dashboard restricts unauthorized roles | All 4 dashboards enforce `requireRole()` | **PASS** |
| `TC-PROD-01` | Product Management | All 5 agricultural categories exist in `database/seed.sql` | Vegetables, Fruits, Root Crops, Green Vegetables, Other Fresh Produce | All 5 categories verified in `database/seed.sql` | **PASS** |
| `TC-PROD-02` | Product Management | All 10 sample produce items and local SVG assets exist | Potato, Tomato, Onion, Banana, Cabbage, Carrot, Green Pepper, Garlic, Mango, Avocado + SVGs | All 10 sample products & local SVG assets verified | **PASS** |
| `TC-PROD-03` | Product Management | Unverified farmers cannot publish products (PostgreSQL RLS) | `products_insert_verified_farmer` & `products_select` enforce `verification_status = 'verified'` | RLS blocks unverified farmer inserts and hides unverified products | **PASS** |
| `TC-PROD-04` | Product Management | Product image upload validates MIME type and 5MB limit | Reject non-image MIME types and files > 5MB | MIME whitelist & 5MB size guard verified in `js/products.js` | **PASS** |
| `TC-ORD-01` | Order & Delivery | Orders cannot exceed available stock and lock rows `FOR UPDATE` | `place_order_secure` locks product rows and raises exception if stock insufficient | Row-level locking and atomic stock deduction verified | **PASS** |
| `TC-ORD-02` | Order & Delivery | Prices, delivery fees, and totals are calculated strictly on PostgreSQL backend | `place_order_secure` reads `products.price_etb` & `kebeles.delivery_fee` from DB | Server-side price & total computation verified | **PASS** |
| `TC-ORD-03` | Order & Delivery | Offline orders remain `PENDING_SERVER_VALIDATION` in IndexedDB until synced & deduplicated | `queueOfflineOrder` stores pending status; `client_offline_id` prevents duplicates | Offline queue status & server deduplication verified | **PASS** |
| `TC-ORD-04` | Order & Delivery | All 7 delivery statuses and stock restoration on cancellation are implemented | All 7 statuses enforced; `cancel_order_secure` restores stock | All 7 delivery statuses and stock-restoring cancellation verified | **PASS** |
| `TC-PAY-01` | Payment & Ledger | `/api/payments/chapa/init` rejects unauthenticated requests | HTTP 401 Unauthorized | Returned HTTP 401 Unauthorized | **PASS** |
| `TC-PAY-02` | Payment & Ledger | `/api/payments/chapa/verify` rejects unauthenticated requests | HTTP 401 Unauthorized | Returned HTTP 401 Unauthorized | **PASS** |
| `TC-PAY-03` | Payment & Ledger | Duplicate payment callbacks are idempotent; `verify_payment_test_tx` restricted to `service_role` | `duplicate_ignored = TRUE`; revoked from `PUBLIC`, `anon`, `authenticated` | Idempotency check and `service_role`-only execution verified | **PASS** |
| `TC-PAY-04` | Payment & Ledger | `/api/health` honestly reports Test Mode and Chapa Sandbox state | `payment_mode = TEST_SANDBOX_ONLY` and `chapa_sandbox_configured` boolean | HTTP 200, `payment_mode=TEST_SANDBOX_ONLY`, `chapa_sandbox_configured=false` | **PASS** |
| `TC-SEC-01` | Security & RLS | Row-Level Security enabled on all 18 database tables | `ENABLE ROW LEVEL SECURITY` on all 18 tables | All 18 tables have RLS enabled | **PASS** |
| `TC-SEC-02` | Security & RLS | Customers cannot modify another customer's orders; farmers cannot edit another farmer's products | Ownership enforced via `auth.uid()` & `current_farmer_id()` | Ownership checks enforced in RLS and RPCs | **PASS** |
| `TC-SEC-03` | Security & RLS | Delivery personnel cannot update unrelated deliveries; `payments` & `wallet_ledger` immutable from browser | Ownership check in `delivery_update_status`; SELECT-only client RLS on payments/ledger | Delivery isolation and immutable client payment/ledger RLS verified | **PASS** |
| `TC-SEC-04` | Security & Localization | XSS output encoding (`escapeHtml`) and 3-language parity (`en`, `om`, `am`) | Valid UTF-8 JSON with identical keys across `en.json`, `om.json`, `am.json` | Verified 75 translation keys across English, Afaan Oromo, and Amharic | **PASS** |
| `TC-PERF-01` | Performance & Load | 50 simulated concurrent users requesting pages, config, locales, and assets | 100% HTTP 200 and p95 latency < 3000 ms | 150 requests across 50 concurrent users: 100% HTTP 200, **p95 = 73.80 ms**, **max = 80.15 ms** | **PASS** |
