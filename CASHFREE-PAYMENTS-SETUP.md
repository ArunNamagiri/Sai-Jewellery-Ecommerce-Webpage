# Cashfree Payments setup

This integration uses Cashfree hosted checkout. The backend creates orders with server-only credentials and verifies signed webhooks. Never put Cashfree secrets in frontend/.env or expose them to Vite.

## Configure backend/.env

```dotenv
CASHFREE_CLIENT_ID=your_sandbox_app_id
CASHFREE_CLIENT_SECRET=your_sandbox_secret_key
CASHFREE_ENV=sandbox
CASHFREE_API_VERSION=2025-01-01
FRONTEND_URL=http://localhost:5173
BACKEND_PUBLIC_URL=https://your-public-backend-domain.example
```

Use sandbox credentials first. `BACKEND_PUBLIC_URL` must be a publicly reachable HTTPS URL for webhook delivery. For local webhook testing, use a secure HTTPS tunnel.

## Migration

Back up Supabase first, then run from backend/:

```powershell
npm run migrate
```

This adds Cashfree order references to `customer_orders` without deleting existing orders.

## Cashfree dashboard

Configure the webhook URL as `https://YOUR_BACKEND_HOST/api/payments/cashfree/webhook` and enable payment success/failure notifications. Verify the webhook signing secret configuration against the current Cashfree documentation for your account.

## Test checklist

- Keep `CASHFREE_ENV=sandbox` and use sandbox credentials/test instruments.
- Confirm successful payment updates `customer_orders.payment_status` to `paid`.
- Confirm failed/cancelled payments do not appear as paid.
- Do not enable production until KYC, bank settlement, webhook delivery, refund handling, reconciliation, and live testing are complete.

The backend recalculates prices from the database; the browser does not set the payable amount. The browser receives only a payment session ID. Payment success is confirmed by Cashfree webhook or server-side payment status lookup. Refund automation and complete stock reservation/release workflows still require implementation before live launch.
