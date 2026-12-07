# Sai Jewellery Store — Shopping and Checkout Update

## Changes
- Design-reference/sample products are now treated as made-to-order and purchasable in the redesigned catalogue.
- Stock checks and stock deductions are skipped for design-reference products; ready-stock items retain their normal stock checks.
- Product cards now expose Add to Cart and Order Now. Order Now adds the selected product/quantity and navigates to the cart.
- Product details open in a positioned panel anchored near the clicked product on desktop, with a viewport-fitted layout on smaller screens.
- Checkout now presents an explicit Cashfree online payment choice and Pay at Store / COD choice. Coupon validation receives the selected payment method and is cleared when the payment method changes so it can be revalidated for the new method.

## Important database step
The updated backend expects the coupon schema migration to have been run. Back up the target PostgreSQL database, verify `backend/.env` points to the intended database, then run from `backend`:

```powershell
npm run migrate
```

## Local verification
From `backend`:

```powershell
node --check .\src\server.js
node --check .\src\routes\admin.js
node --check .\src\db\migrate.js
npm run dev
```

From `frontend` in a second terminal:

```powershell
npm install
npm run build
npm run dev
```

Cashfree requires valid server-side credentials and the configured return URL. COD is an order request for store confirmation, not an immediate online charge.
