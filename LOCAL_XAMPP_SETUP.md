# Local Windows + XAMPP Development & Database Guide

## 1. Prerequisites
- **Node.js 22+** installed (`node -v`)
- **XAMPP for Windows** installed (MySQL + phpMyAdmin)

---

## 2. Starting XAMPP MySQL & Verifying phpMyAdmin
1. Open **XAMPP Control Panel** from the Start Menu (or `C:\xampp\xampp-control.exe`).
2. Next to **MySQL**, click **Start**.
   - Confirm the status turns green and the **Port(s)** column shows **`3306`** (default).
   - If your XAMPP MySQL runs on a different port (for example `3307`), note that port for step 4.
3. *(Optional)* Start **Apache** in XAMPP Control Panel **only** if you want to open **phpMyAdmin** at `http://localhost/phpmyadmin`.
   - You do **not** need Apache to run the Node.js Express backend.
4. Open `http://localhost/phpmyadmin` in your browser to inspect databases and tables.
   - To create the database manually in phpMyAdmin, click **New**, enter `ecommerce_db`, select collation `utf8mb4_unicode_ci`, and click **Create** (or import `ecommerce-backend/database/schema.sql`).
   - Running `npm.cmd run db:migrate` also creates `ecommerce_db` automatically if it does not exist.

---

## 3. Environment Configuration (`ecommerce-backend/.env`)
1. Copy `ecommerce-backend/.env.example` to `ecommerce-backend/.env` (never commit `.env` to Git):
   ```powershell
   Copy-Item ecommerce-backend\.env.example ecommerce-backend\.env
   ```
2. Update `ecommerce-backend/.env` with your XAMPP MySQL credentials and a strong random `SESSION_SECRET`:
   ```env
   PORT=3000
   NODE_ENV=development
   FRONTEND_URL=http://localhost:5173

   DB_DIALECT=mysql
   DB_HOST=localhost
   DB_PORT=3306
   DB_NAME=ecommerce_db
   DB_USER=root
   DB_PASSWORD=

   SESSION_SECRET=<generate-at-least-64-hex-characters>
   ```
   Generate a strong secret in PowerShell:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
3. Password recovery email delivery is not implemented. The request API returns the same response whether an account exists and tells the user to contact the store administrator; no unusable reset token is created. Configure an email provider before enabling customer self-service password recovery. The reset endpoint accepts only hashed, single-use, time-limited database token records.

---

## 4. Install Dependencies & Migrate SQLite Data to MySQL
Open PowerShell in the project root (`c:\Users\hp\Desktop\React-course\Ecomerince-project`):

```powershell
# Install backend dependencies
cd ecommerce-backend
npm.cmd install

# Create MySQL tables and safely migrate existing SQLite records
npm.cmd run db:migrate

# Run non-destructive enterprise RBAC, pricing, finance, delivery & support schema upgrade
npm.cmd run db:migrate:enterprise

# Create the initial Business Owner / Super Admin account interactively
npm.cmd run create-admin

# Seed remaining management accounts idempotently, including General and Website Managers
npm.cmd run seed:managers
```

If you already registered the account that should be an administrator, run
`npm.cmd run promote-admin` from `ecommerce-backend` in PowerShell. Enter that account's email,
then type the same email again to confirm. This promotes only that existing,
active account and does not change its password. Do not promote an account
unless you control it.

With MySQL and the backend running, `npm.cmd run test:auth` runs authentication
integration checks using randomly named temporary accounts. The script removes
those test accounts and their sessions when it finishes. `npm.cmd test` runs
the database-independent login lockout policy tests.

New General Manager and Website Manager accounts receive randomly generated,
hashed initial passwords that are not printed. After signing in as Owner, open
**Staff & Permissions**, find each account, and use **Reset Password** to set a
temporary password. The employee must change it at first sign-in. Existing
accounts and passwords are preserved; the seed process does not reset them.

Login failures lock an account after five consecutive attempts: 15 minutes for
the first lockout and 24 hours thereafter. The Owner can review events and
manually unlock accounts at **Security Settings**; each manual unlock requires
a reason and is audited.

In a second PowerShell terminal, install frontend dependencies:
```powershell
cd ecommerce-project
npm.cmd install
```

---

## 5. Run Backend and Frontend (Two Separate Terminals)

**Terminal 1 — Node.js / Express Backend (`http://localhost:3000`):**
```powershell
cd ecommerce-backend
npm.cmd run dev
```

**Terminal 2 — React + Vite Frontend (`http://localhost:5173`):**
```powershell
cd ecommerce-project
npm.cmd run dev
```

Keep **XAMPP MySQL** running whenever the backend is active.

---

## 6. Verify Everything Works
1. Backend health check: open `http://localhost:3000/api/health` → `{"status":"ok","database":"mysql"}`.
2. Storefront: open `http://localhost:5173` → products load from MySQL `ecommerce_db`.
3. Customer auth: click **Register** / **Sign in**, add items to cart, refresh page (session persists), go to **Checkout**, place order, and view **Orders** & **Tracking**.
4. Admin dashboard: open `http://localhost:5173/admin/login` and sign in with the administrator account created via `npm.cmd run create-admin`.
5. Website Manager: open **Website Management**, save and preview a draft, then publish it. Published branding, navigation, homepage banner, informational pages and footer are read by the storefront API without a frontend rebuild.
6. Finance Manager: record a low-value expense and a threshold-triggering expense; verify the latter appears in **Staff & Permissions → Approvals** and the approved total appears in reports.
7. Customer Relations Manager: inspect a customer record and edit permitted name, phone, or shipping address fields; verify the activity log records the change.
