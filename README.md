# Web-Based Fresh Delivery System for Chiro City

**Academic Institution:** Oda Bultum University — College of Natural and Computational Science, Department of Computer Science  
**Location:** Chiro City, West Hararghe, Ethiopia  

A complete, modular, Progressive Web Application (PWA) connecting **Customers**, **Farmers**, **Delivery Personnel**, and **System Administrators** in Chiro City using Vanilla HTML5/CSS3/JavaScript, Supabase (PostgreSQL, Auth, Storage, Row-Level Security, Edge Functions), IndexedDB offline queuing, multilingual UI (English, Afaan Oromo, Amharic), Cash on Delivery, and Chapa/Telebirr/CBE Birr Sandbox payment testing.

---

## 1. Architecture & Project Structure

```text
fresh-delivery-system/
├── index.html                  # Public marketplace landing page
├── manifest.json               # PWA Web App Manifest
├── service-worker.js           # Offline asset caching & network-first HTML fallback
├── offline.html                # Offline fallback view
├── server.js                   # Node.js server (.env loader, static files, secure Chapa API proxy)
├── lib/env.js                  # Shared .env parser
├── assets/                     # Product SVG illustrations & PWA PNG icons
├── css/                        # style.css, components.css, dashboard.css, responsive.css
├── js/                         # Modular ES modules (auth, cart, orders, delivery, payments, offline-db, translations)
├── locales/                    # en.json, om.json, am.json (English, Afaan Oromo, Amharic)
├── pages/                      # Public catalog, details, cart, checkout, login, register & 4 role dashboards
├── database/                   # schema.sql, functions.sql, policies.sql, seed.sql, setup_all.sql, migrations/
├── supabase/functions/         # Deno Edge Functions (chapa-init, chapa-verify, chapa-webhook)
├── scripts/                    # setup-supabase.js, seed-demo-users.js, create-admin.js
└── tests/                      # Unit, security, RLS, load (50 concurrent users), and live integration tests
```

---

## 2. Environment & Supabase Setup

### Step 1: Configure `.env`
Copy `.env.example` to `.env` (already configured with your Supabase project URL & keys):
- `SUPABASE_URL` — your Supabase project URL
- `SUPABASE_ANON_KEY` — publishable anon key (safe for browser via `/api/public-config`)
- `SUPABASE_SERVICE_ROLE_KEY` — **server-only** key (NEVER exposed to browser JS or committed to Git)
- `CHAPA_SECRET_KEY`, `CHAPA_PUBLIC_KEY`, `CHAPA_WEBHOOK_SECRET` — optional Chapa Sandbox test keys from Chapa Dashboard (`CHASECK_TEST-...`). When left blank, the app honestly operates in **Local Test-Mode Sandbox Simulator** mode.

### Step 2: Deploy the PostgreSQL Database
1. Open your **Supabase Dashboard -> SQL Editor**.
2. Open [`database/setup_all.sql`](file:///d:/web-based%20fresh%20delivery%20system/database/setup_all.sql) (which combines `schema.sql`, `functions.sql`, `policies.sql`, and `seed.sql`).
3. Paste and run the script once. This creates all **18 tables** (17 core + `system_settings`), `SECURITY DEFINER` RPCs (`place_order_secure`, `cancel_order_secure`, `farmer_respond_order_item`, `delivery_update_status`, `verify_payment_test_tx`, `admin_verify_farmer`, `admin_assign_delivery`, `admin_get_dashboard_stats`), strict RLS policies, storage policies, the 5 agricultural categories, and configurable Chiro City kebele placeholders.

### Step 3: Verify Storage Buckets
Run:
```bash
node scripts/setup-supabase.js
```
This ensures `product-images` (public) and `farmer-documents` (private) buckets exist.

### Step 4: Seed Realistic Demonstration Data (Optional)
Run:
```bash
node scripts/seed-demo-users.js
```
This creates clearly labeled sample accounts (`is_sample_data = true`), 2 verified farmers + 1 pending farmer, 1 sample customer, 1 sample delivery person, the 10 sample products (Potato, Tomato, Onion, Banana, Cabbage, Carrot, Green Pepper, Garlic, Mango, Avocado), and 1 sample order.

### Step 5: Create the Initial Administrator Account Securely
No administrator credentials are hardcoded in the repository. Create your administrator account securely using the interactive CLI script:
```bash
node scripts/create-admin.js
```
Enter your desired admin email, full name, phone, and password (minimum 8 characters).

---

## 3. Running & Testing Locally

Start the application server:
```bash
node server.js
```
Open `http://localhost:3000` in your browser.

Run the automated test suite (includes the 50-concurrent-user load test):
```bash
node tests/run-all-tests.js
```

After running `database/setup_all.sql` and `node scripts/seed-demo-users.js`, run the live Supabase RLS & security integration test:
```bash
node tests/live-supabase-tests.js
```

---

## 4. Security & Payment Mode Notes

- **Row-Level Security (RLS):** Enabled on all 18 tables. Unverified farmers cannot publish products; customers cannot view or cancel other customers' orders; farmers cannot edit another farmer's products; clients cannot directly mutate `orders`, `payments`, `wallet_ledger`, or `settlements`.
- **Server-Side Integrity:** Order subtotals, kebele delivery fees, totals, and atomic inventory deductions (`FOR UPDATE`) execute inside PostgreSQL `place_order_secure`.
- **Payment Test Mode:** Electronic payments (Chapa Sandbox, Telebirr Sandbox, CBE Birr Sandbox) and the internal `wallet_ledger` operate strictly in **TEST MODE** (`is_test_mode = true`). No real money is processed or withdrawn.
- **Offline Queue:** Offline Cash on Delivery orders are stored in IndexedDB with status `PENDING_SERVER_VALIDATION` and are never shown as confirmed until synchronized and validated by PostgreSQL on reconnection.

---

## 5. Deployment Guide

1. **Database & Edge Functions (Supabase):**
   - Run `database/setup_all.sql` in Supabase SQL Editor.
   - Deploy Edge Functions if hosting frontend statically:
     ```bash
     supabase functions deploy chapa-init
     supabase functions deploy chapa-verify
     supabase functions deploy chapa-webhook
     supabase secrets set CHAPA_SECRET_KEY=CHASECK_TEST-...
     ```
2. **Web App + Node API Proxy (Render / Railway / VPS):**
   - Set environment variables from `.env.example` in your hosting provider's dashboard.
   - Start command: `node server.js`.
   - Enable HTTPS so Service Worker registration and PWA installation work on Android and desktop browsers.
