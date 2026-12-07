<<<<<<< HEAD
# Sai Jewellery Store

Full-stack jewellery store application with a React/Vite frontend and Node.js/Express backend using PostgreSQL/Supabase.

## Stack
- Frontend: React 19 + Vite
- Backend: Node.js + Express
- Database: PostgreSQL / Supabase
- Authentication: JWT + bcrypt password hash
- Storage: Supabase Storage
- Security: Helmet, CORS allow-list, rate limiting, upload validation

## Project structure
```text
backend/
  src/server.js
  src/routes/admin.js
  src/middleware/adminAuth.js
  src/db/migrate.js
frontend/
  src/
```

## Backend setup
1. Open a terminal in `backend`.
2. Copy `.env.example` to `.env`.
3. Fill in the required environment variables.
4. Install dependencies:

```bash
npm install
```

5. Run the database migration:

```bash
npm run migrate
```

6. Start development server:

```bash
npm run dev
```

Production start:

```bash
npm start
```

The API runs on port 5000 by default.

## Frontend setup
Open a second terminal in `frontend`:

```bash
npm install
npm run dev
```

Vite normally serves the frontend at `http://localhost:5173`.

## Health check
Once the backend is running, open:

`http://localhost:5000/api/health`

A healthy response is:

```json
{ "success": true, "status": "healthy" }
```

## Security notes
- Never commit `.env` or paste its contents into source control.
- Use `.env.example` as the safe template.
- Keep `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, and `JWT_SECRET` private.
- Keep `DB_SSL_REJECT_UNAUTHORIZED=true` in production.
- Set `TRUST_PROXY=true` only when the application is actually behind a trusted reverse proxy.
- Do not expose database credentials in frontend environment variables.
- The admin password should only be stored as a bcrypt hash. Generate one with:

```bash
node src/scripts/hash-password.js "your-password"
```

## Important deployment configuration
Set `FRONTEND_URL` to the exact frontend origin(s), comma-separated if multiple origins are required. Avoid wildcard CORS for an authenticated API.

## Customer and catalogue features

- Public product catalogue; customer sign-in is not required to browse.
- Google sign-in through Supabase Auth is required for cart, checkout/order requests, and enquiries.
- Checkout records an order request only. No payment gateway or online payment capture is configured.
- Product catalogue metadata supports handmade/machine-made, ready stock/custom order, stock quantity, and sample/reference-only products.
- The store default making charge starts at ₹500 per gram for both gold and silver. Individual product rates can override it.
- Admin can update the default rate, or explicitly apply it to every product (including legacy fixed-charge products).
- Admin can import up to 250 products per CSV file. Save Excel workbooks as CSV UTF-8 before import.
- Sample/reference designs are marked and cannot be ordered.
- Download the import template from the admin Products tab or `frontend/public/catalogue-import-template.csv`.

## Environment files

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then replace placeholders locally. Never commit or share the real environment files. The backend service-role key must never be placed in a `VITE_` frontend variable.

In Supabase Auth, enable the Google provider and add your local and deployed frontend origins to the allowed redirect URLs. Customer endpoints validate the Supabase access token on the backend.

## Development
Backend and frontend are intentionally separate processes. Run both terminals during local development.

## Docker

The project can run as two containers: an Express API and an Nginx-served React frontend. The database remains external for now.

### Build and run

From the project root:

```bash
docker compose build
docker compose up -d
```

Frontend: http://localhost:8080
Backend health: http://localhost:5000/api/health

### Stop

```bash
docker compose down
```

For Docker Compose, copy the root `.env.example` to `.env` and set the frontend build variables. Keep `backend/.env` separate for private backend credentials. Both `.env` files are ignored by Git and Docker images. Never place the Supabase service-role key in a frontend build variable.


## Cashfree payments

See [CASHFREE-PAYMENTS-SETUP.md](./CASHFREE-PAYMENTS-SETUP.md) for sandbox credentials, webhook configuration, migration, and test steps. Keep Cashfree credentials in `backend/.env` only.

## Storefront pages (sidebar redesign)
- `/` Home and Google sign-in, `/dashboard` live gold and silver rates, `/shop` gold and silver catalogue (filters, search, sort, product details with price breakup), `/cart` checkout, `/orders` order history and status, `/contact` enquiries (shown in the admin panel).
- `/classic` keeps the previous storefront. `/admin` is unchanged.
- Checkout offers Cashfree online payment and "request order, pay at store". See `CASHFREE-PAYMENTS-SETUP.md`.
- The frontend build needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set, otherwise the bundler removes the app code.
=======
# Sai-Jewellery-Ecommerce-Webpage
>>>>>>> 85c912ba26c0f467cdc3e596f1ca14c08d364639
