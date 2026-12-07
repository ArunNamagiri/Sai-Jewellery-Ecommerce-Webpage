# Coupon management

The owner dashboard includes a Coupons tab. Admins can create and edit percentage/fixed coupons, set maximum discount and minimum order value, usage and per-customer limits, first-order restriction, gold/silver/category eligibility, COD/pay-at-store eligibility, start/end dates, and active status. Coupons can be assigned to customers found in existing order/enquiry records, revoked, and reviewed through redemption history and discount totals.

Customers can apply a coupon in the redesigned cart. The backend recalculates catalogue prices and validates the coupon again when an order is submitted. Cashfree orders reserve a coupon use while payment is pending; successful payments mark it redeemed, and failed/dropped payments release the reservation. Pay-at-store order requests redeem on order creation. Admin cancellation releases a redemption reservation/use.

## Database migration

The migration adds `coupons`, `customer_coupons`, and `coupon_redemptions`, and adds coupon fields to `customer_orders`. It also adds coupon category eligibility and redemption lifecycle status. Existing customer UUIDs are used; no separate customer table is created.

Run from the `backend` folder only after reviewing the migration and confirming the configured `DATABASE_URL` points to the intended database:

```powershell
npm run migrate
```

## Notes and current constraints

- Customer search uses customer details already present in `customer_orders` and `customer_enquiries`; the project does not maintain a separate customer directory.
- Deleting a coupon with redemption history is blocked. Deactivate it instead to preserve the audit trail.
- The pay-at-store option is an order request with payment status `unpaid`; it is not a captured COD payment.
- Cashfree success/failure depends on valid webhook delivery or the existing payment-status verification endpoint.
- A preview is only an estimate. Final eligibility, current product prices, discount and payable amount are recalculated by the backend at order creation.
