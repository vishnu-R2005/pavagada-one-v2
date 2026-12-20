# Pavagada One
Mobile-first local shopping and cash-on-delivery pilot for Pavagada. Customers can order from one shop. Merchants prepare orders, riders collect cash and hand over the item subtotal, and admins verify the merchant receipt. Delivery fees are tracked separately.

Run node scripts/smoke.mjs after building to check all four dashboards with temporary local accounts. The integration test uses synthetic orders.

Provision the first admin privately. Verify partner identity before changing a customer account to rider or merchant. This ends their existing sessions. Approve shops separately and configure service areas before accepting orders.

Use Node 24. Run npm ci, copy .env.example to .env.local for local development, then npm run db:init and npm run dev. The URL is http://localhost:3000. For a new Turso database set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN privately before initialization. Never commit secrets or database files.

Run npm test, npm run check and npm run build. Production requires HTTPS and explicit database configuration. Registration grants customer access only. Other roles require trusted provisioning. Phone numbers are identifiers and ownership is not verified. Before public deployment review rate limiting, recovery and account verification. Do not use real customer data during testing.

## Customer checkout
The customer route supports search, one shop per cart, saved addresses, COD receipts and order status. Stock is reserved when the order is placed. Cancellation of a pending order restores stock. Before enabling orders for a shop, enter approved service areas in settings. Keys use delivery:<shop ID>:<area name> and values are the distance in km from Pavagada Circle (Shani Mahatma Temple). The server accepts distances above zero through 20 km at ₹2/km, rounded to the nearest paise. The area sets the fee. The server also requires a delivery pin within 20 km of 14.0982, 77.2807. The pin is saved with the order. Verify address-to-area matches manually during pilot operations. No automatic geocoding is performed. Without rates checkout stays unavailable.

## COD reconciliation and rider earnings

Run npm run db:init before using this version. Migration 004 adds payment_events and the rider_accounts view. Historical deliveries with verified shop receipts will need reconciliation. Check actual handovers before entering any records.

1. The assigned rider collects the exact order total. Customers see the recorded cash receipt in their orders.
2. The rider returns the item subtotal to the shop. The merchant confirms receipt and the admin verifies it in Cash.
3. In the pilot workflow the rider returns the full delivery fee to the admin separately. The rider records the handover, then the admin confirms receipt under Payouts. Zero fees skip this step.
4. The admin enters the agreed positive earnings per order in rupees. This amount is independent of the fee. Verify it before saving. The app records each step once, with actor, timestamp and amount in paise.
5. Pay the rider offline. The admin records payment and the assigned rider acknowledges receipt. Review exceptions under Payouts and flag disputed orders for support. Flags pause further payment entries until resolved.

No bank transfers, payment gateway, automatic disbursements or automatic reversals are performed. There is no in-app correction of posted amounts. Resolve discrepancies with the parties before proceeding.

## Responsive layout checks

After npm run build, run node scripts/smoke.mjs --layout with Google Chrome installed. The test starts a loopback server with synthetic accounts and a disposable database. It checks 16 routes at 320, 390, 768 and 1440 CSS pixels for horizontal overflow, clipped controls, control height and a single main landmark. These browser checks supplement physical phone testing.

## Final pilot checks

Run npm run db:init before first use of this revision. Migration 005 adds delivery area history and individual in-app notices. Updates appear while the dashboard is open, with a one-minute refresh interval. The latest 30 are shown. Notifications and account also provides sign-out on all devices.

After building, run node scripts/smoke.mjs --layout --journey with Chrome installed. This uses a disposable local database. The sample order, fee handover and payout do not move real money. Run node --env-file=.env.local scripts/preflight.mjs to check the intended pilot database without changing it. A HOLD means a launch requirement is missing.

Keep production order intake paused until the pilot is authorized. Verify the first administrator privately, then approve the merchant and rider accounts. Approve the shop, add verified delivery areas from Shops, add stock and open the shop. Check the real delivery distance, fee, cash procedure and physical phones. Confirm the support contact, privacy notice, account recovery and manual identity checks before launch.

## Deployment

Use a Netlify site without automatic Git publishing. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN privately for runtime, plus PUBLIC_SUPPORT_CONTACT and ACCEPT_ORDERS=false. Configure the domain and HTTPS. Set production GitHub environment secrets NETLIFY_AUTH_TOKEN, NETLIFY_SITE_ID, TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for the same target. Set PUBLIC_SUPPORT_CONTACT and LAUNCH_DOMAIN as environment variables in GitHub. Keep the repository variable NETLIFY_PRODUCTION_ENABLED unset until release approval.

Pushes run verification only. For a release, enable the production gate and manually dispatch the workflow with the tested full main commit hash. Verify the deployed site before enabling ACCEPT_ORDERS=true in Netlify and releasing again. For rollback, pause orders and restore a known working deploy with intake disabled. Check outstanding orders before resuming.
