# Pavagada One
Mobile-first local shopping and cash-on-delivery pilot for Pavagada. Phase 1 provides account access. Shopping is not enabled.

Use Node 24. Run npm ci, copy .env.example to .env.local for local development, then npm run db:init and npm run dev. The URL is http://localhost:3000. For a new Turso database set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN privately before initialization. Never commit secrets or database files.

Run npm test, npm run check and npm run build. Production requires HTTPS and explicit database configuration. Registration grants customer access only. Other roles require trusted provisioning. Phone numbers are identifiers and ownership is not verified. Before public deployment review rate limiting, recovery and account verification. Do not use real customer data during testing.

## Customer checkout
The customer route supports search, one shop per cart, saved addresses, COD receipts and order status. Stock is reserved when the order is placed. A future cancellation flow must restore it once. Before enabling orders for a shop, enter approved service areas in settings. Keys use delivery:<shop ID>:<area name> and values are the distance in km from that shop. The server accepts distances above zero through 20 km at ₹5/km, rounded to the nearest paise. The customer selects an area. Verify address-to-area matches manually during pilot operations. No automatic geocoding is performed. Without rates checkout stays unavailable.
