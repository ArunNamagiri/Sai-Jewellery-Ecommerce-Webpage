# Backend configuration and admin setup

This is a backend-only configuration update. The `frontend/` directory is unchanged.

## 1. Configure environment

From PowerShell in `backend`:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set the real Supabase PostgreSQL `DATABASE_URL`, Supabase URL and service-role key, `JWT_SECRET`, and admin username/hash. Keep `.env` private and never send it in chat or commit it.

For a Supabase pooler, copy the exact connection string from Supabase. Keep the correct host, port, username and password. Do not guess or reuse credentials from another project.

## 2. Generate the admin password hash

```powershell
npm install
node src/scripts/hash-password.js "YOUR-UNIQUE-ADMIN-PASSWORD"
```

Copy only the printed bcrypt hash into `ADMIN_PASSWORD_HASH` in `backend/.env`. Do not put the plain password in `.env`.

## 3. Apply the existing additive database migration

Back up the database first. Then:

```powershell
npm run migrate
```

This migration creates/updates the tables required by the existing admin portal, including `admin_users`, products, enquiries, orders, rates and product images. Review the migration before running it against production.

The migration seeds the admin username/hash only if that username does not already exist. It does not overwrite an existing admin password.

## 4. Start backend

```powershell
npm run dev
```

Check:

- `GET http://localhost:5000/api/health` — checks both API process and database connectivity.
- `POST http://localhost:5000/api/admin/login` — admin login.
- `GET http://localhost:5000/api/admin/me` — requires `Authorization: Bearer <token>`.
- `GET http://localhost:5000/api/admin/overview` — requires admin token; returns live product, enquiry, order, paid-revenue and low-stock metrics plus latest five enquiries/orders.

## 5. Admin portal capabilities already wired to backend

The existing admin frontend uses protected backend endpoints for:
- Admin login/session validation/password change
- Product create, edit, delete, image upload and CSV import
- Enquiry listing, status update and delete
- Order listing and status update
- Silver rate and default making-charge management

The new `/api/admin/overview` endpoint is available for an admin summary page, but this update intentionally does not modify frontend files.

## 6. Important safety notes

- Do not share `.env`, database URLs, JWT secrets, Supabase service-role keys or Cashfree secrets.
- Do not run `npm audit fix --force` without reviewing breaking changes.
- Do not activate live Cashfree payments until sandbox payment and webhook verification have been tested.
- Keep production CORS `FRONTEND_URL` limited to your actual deployed frontend origin.
