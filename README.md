# Pavagada One
Mobile-first local shopping and cash-on-delivery pilot for Pavagada. Customers can order from one shop. Merchants prepare orders, riders collect cash and hand over the item subtotal, and admins verify the merchant receipt. Delivery fees are tracked separately.

Run node scripts/smoke.mjs after building to check all four dashboards with temporary local accounts. The integration test uses synthetic orders.

Provision the first admin privately. Verify partner identity before changing a customer account to rider or merchant. This ends their existing sessions. Approve shops separately and configure service areas before accepting orders.

Use Node 24. Run npm ci, copy .env.example to .env.local for local development, then npm run db:init and npm run dev. The URL is http://localhost:3000. For a new Turso database set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN privately before initialization. Never commit secrets or database files.

Run npm test, npm run check and npm run build. Production requires HTTPS and explicit database configuration. Registration grants customer access only. Other roles require trusted provisioning. Phone numbers are identifiers and ownership is not verified. Before public deployment review rate limiting, recovery and account verification. Do not use real customer data during testing.

## Customer checkout
The customer route supports search, one shop per cart, saved addresses, COD receipts and order status. Stock is reserved when the order is placed. Cancellation of a pending order restores stock. Before enabling orders for a shop, enter approved service areas in settings. Keys use delivery:<shop ID>:<area name> and values are the distance in km from that shop. The server accepts distances above zero through 20 km at ₹5/km, rounded to the nearest paise. The customer selects an area. Verify address-to-area matches manually during pilot operations. No automatic geocoding is performed. Without rates checkout stays unavailable.
