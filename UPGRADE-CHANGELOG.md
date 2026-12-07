# Sai Jewellery Store — coordinated upgrade

## Included

- Public catalogue browsing without sign-in.
- Existing Supabase Google OAuth is used for customer sign-in.
- Backend verifies the Supabase access token before accepting customer enquiries and order requests.
- Customer cart, checkout/order requests, and order history require sign-in.
- Checkout creates an order request and reserves/decrements ready-stock quantities. Online payment is not integrated.
- Admin order list and order-status management.
- Store-wide making charge default (₹500/g for both gold and silver), individual per-product overrides, and a separately confirmed Apply-to-All operation.
- Legacy fixed making charges remain fixed unless the owner explicitly applies the new per-gram default to all products.
- Catalogue metadata: handmade/machine-made, ready stock/custom order, quantity, SKU, active listing and sample/reference-only marker.
- CSV bulk import supports up to 250 products per upload, including optional HTTPS image URLs.
- Traditional maroon, antique-gold and ivory palette.
- Safe environment example files and catalogue import instructions.

## Before running

1. Keep your original project and verified database dump untouched.
2. Compare this upgraded source with your current working directory before replacing files.
3. Copy `backend/.env.example` to `backend/.env` and fill in real values locally.
4. Copy `frontend/.env.example` to `frontend/.env` and fill in the Supabase URL and publishable key locally.
5. In Supabase Auth, enable Google and add the local/deployed frontend redirect URLs.
6. Run the additive migration from the backend directory:

   ```powershell
   npm install
   npm run migrate
   ```

7. Start backend and frontend in separate terminals:

   ```powershell
   # backend
   npm run dev
   ```

   ```powershell
   # frontend
   npm run dev
   ```

## Catalogue import

Use the admin Products tab to import a CSV UTF-8 file. The importer accepts at most 250 product rows at a time and rolls back the whole import if a row is invalid. Excel workbooks must be saved as CSV UTF-8 first. Use `frontend/public/catalogue-import-template.csv` and `CATALOGUE-IMPORT-GUIDE.md`.

No fake inventory is preloaded. The planned category allocation is a guide; only enter actual product details, weights, stock quantities and photos supplied by the store.

## Important verification limitation

The source was syntax-checked (backend JavaScript and frontend JSX) and the CSV parser was tested for quoted commas and escaped quotes. A full Vite production build and live PostgreSQL/Supabase integration test could not be completed in this environment because dependency installation did not complete and no live database credentials were provided. Run the build and migration against your backed-up development environment before deployment.


## Responsive layout update

- Added `frontend/src/responsive.css` and loaded it from `main.jsx`.
- Added adaptive layout rules for wide desktop, laptop, tablet, mobile, compact phones, and landscape phones.
- Added iOS safe-area support, responsive content gutters, fluid grids, form sizing, image constraints, and horizontally scrollable data tables.
- Added reduced-motion support for accessibility.
- This is a responsive-layout layer; the separately requested new sidebar/landing-page redesign and additional commerce features remain a distinct implementation phase.


## Premium editorial redesign (December 2026)

- Replaced the placeholder homepage hero panel with a full-bleed editorial jewellery image treatment, refined serif typography, campaign-style copy, CTA hierarchy and animated image framing.
- Refined the store navigation, product card surfaces, hover treatments, collection heading and spacing.
- Redesigned customer sign-in/register visuals with editorial imagery, framed panel details and staggered entrance motion; Google OAuth behavior and route links are preserved.
- Added restrained entrance, image drift/zoom, hover and product-card animations.
- Kept responsive breakpoints and iOS safe-area handling; added reduced-motion fallbacks.
- Remote Google Fonts and Unsplash imagery are referenced by URL; internet access is required for those assets. Replace with licensed store-owned photography before commercial launch.
- This is a visual redesign of the existing homepage/catalogue/authentication surfaces. It does not add wishlist, comparison, reviews, tracking, analytics, or other previously discussed features.
\n\n## Backend-only configuration update\n\n- Added `backend/.env.example` with placeholders for required backend settings; no real credentials included.\n- Added protected `GET /api/admin/overview` endpoint for live store metrics and recent admin activity.\n- Health endpoint now probes PostgreSQL and returns HTTP 503 when the database is unavailable.\n- No frontend source files were modified in this update.\n