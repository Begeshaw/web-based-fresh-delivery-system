# Web-Based Fresh Delivery System for Chiro City

**Academic Institution:** Oda Bultum University — College of Natural and Computational Science, Department of Computer Science  
**Location:** Chiro City, West Hararghe, Ethiopia  

Full-stack migration to **React.js + Vite + Tailwind CSS / CSS3**, **Node.js + Express.js REST API**, and **Supabase (PostgreSQL, Auth, Storage, Row-Level Security)** — preserving every feature, workflow, multilingual translation (`en`, `om`, `am`), PWA/IndexedDB offline support, and Test-Mode payment flow of the original HTML/CSS/JS system.

---

## Project Structure

```text
fresh-delivery-system/
├── frontend/                   # React + Vite + React Router + Tailwind/CSS3 + PWA
│   ├── .env.example
│   ├── vercel.json             # Vercel SPA fallback rewrite
│   ├── public/                 # assets/, locales/ (en, om, am), manifest.json, service-worker.js, offline.html
│   └── src/
│       ├── components/         # Navbar, Footer, ProductCard, ProtectedRoute, NotificationsModal, SandboxPayModal, StatusBadge
│       ├── context/            # AuthContext, CartContext, LanguageContext, ToastContext
│       ├── pages/              # HomePage, ProductsPage, ProductDetailsPage, CartPage, CheckoutPage, LoginPage, RegisterPage, 4 Dashboards
│       ├── services/           # api.js (Express client), supabase.js, offlineDb.js (IndexedDB)
│       ├── styles/             # Preserved style.css, components.css, dashboard.css, responsive.css + main.css
│       └── utils/              # formatters.js
│
├── backend/                    # Node.js + Express.js REST API
│   ├── .env.example
│   ├── server.js
│   └── src/
│       ├── config/             # env.js, supabase.js (anon + admin + user-scoped JWT client)
│       ├── middleware/         # auth.js (requireAuth, requireRole), errorHandler.js, validate.js
│       ├── services/           # authService, productService, cartService, orderService, farmerService, deliveryService, paymentService, adminService
│       ├── controllers/        # 8 Express controllers
│       └── routes/             # 8 modular Express route files
│
├── database/                   # PostgreSQL schema.sql, functions.sql, policies.sql, seed.sql, setup_all.sql, fix_rls_recursion.sql
├── render.yaml                 # Render backend deployment blueprint
└── tests/                      # migration-api-tests.js, live-supabase-tests.js, run-all-tests.js
```

---

## Running Locally

### 1. Backend (`http://localhost:5000`)
```bash
cd backend
cp .env.example .env   # fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
npm install
npm start
```

### 2. Frontend (`http://localhost:5173`)
```bash
cd frontend
cp .env.example .env   # fill in VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_API_BASE_URL=http://localhost:5000
npm install
npm run dev
```

---

## Database & Security Setup
1. Execute [`database/setup_all.sql`](file:///d:/web-based%20fresh%20delivery%20system/database/setup_all.sql) in **Supabase Dashboard → SQL Editor** (or [`database/fix_rls_recursion.sql`](file:///d:/web-based%20fresh%20delivery%20system/database/fix_rls_recursion.sql) if upgrading an earlier run).
2. Verify Storage buckets: `node scripts/setup-supabase.js`.
3. Seed sample Chiro City users & 10 produce items: `node scripts/seed-demo-users.js`.
4. Create an Administrator account securely: `node scripts/create-admin.js`.

---

## Deployment (Vercel Frontend + Render Backend)
- **Backend (Render)**: Deploy [`render.yaml`](file:///d:/web-based%20fresh%20delivery%20system/render.yaml) (`rootDir: backend`, `buildCommand: npm install`, `startCommand: npm start`). Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CHAPA_SECRET_KEY` (optional), and `FRONTEND_URL=https://your-app.vercel.app`.
- **Frontend (Vercel)**: Import repo with Root Directory `frontend`, Build Command `npm run build`, Output Directory `dist`. [`frontend/vercel.json`](file:///d:/web-based%20fresh%20delivery%20system/frontend/vercel.json) handles React Router SPA rewrites. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_API_BASE_URL=https://your-render-api.onrender.com`.
