# Worklog

Updated: 2026-11-23

## Completed

- Reviewed the project README, security notes, package settings, Vercel settings, Firestore rules, storefront files, and API files.
- Implemented and tested Phase 1 locally: owner order dashboard, real-time order list and stats, status transitions, atomic cancellation stock restoration, and editable low-stock thresholds.
- Added `.gitignore`, environment example, Firestore rules prototype, and security documentation. No Firebase secrets are present in the repository.
- Created the private GitHub repository `mar0034/smart-electric-store`, uploaded 25 project files, and verified it is private with zero collaborators.

## Current task

- Replaced the browser-only receipt prototype with a public `POST /api/order` flow that validates customer data, checks price changes, reads Firestore product price/stock on the server, decrements stock and creates an order atomically, and deduplicates network retries.
- Customer name, phone, and delivery address are encrypted with AES-256-GCM before Firestore storage. The real-time dashboard fetches/decrypts them through `POST /api/admin-orders` after Firebase Auth and the `admin: true` custom claim; added order address, item totals, and WhatsApp state to dashboard cards.
- Added Firebase App Check verification by default, origin validation, five requests per IP per minute with HMAC-keyed identifiers, idempotency expiry fields, `noindex` metadata/headers, and `robots.txt` exclusion. No customer PII or credentials are logged or committed.
- WhatsApp uses a free customer-initiated `wa.me` handoff. The order is saved to Firestore first; the customer reviews the prepared text and presses Send. There is no Cloud API sender or WhatsApp credential in the app.
- Added validation, pricing, stock, AES-GCM integrity, HMAC separation, and rate-limit tests. `npm test` (15 passing), `npm run check`, `npm run build`, Vercel JSON parsing, API module imports, and `dist/robots.txt` copy verified.
- A Vercel preview is deployed from `fix/mobile-layout`, but Firebase service credentials/config and real product documents are still absent. Firestore Emulator tests for successful transaction/concurrent last-item behavior remain pending.
- Updated checkout validation to accept Egyptian mobile numbers in local and `+20` formats, normalize numbers to `+20`, require a plausible full name, and reject short or vague delivery addresses. Added automated tests for valid and invalid examples; `npm test`, `npm run check`, and `npm run build` pass.
- User chose the shorter free Vercel URL (`smart-electric.vercel.app`). Vercel project access currently returns 403 for the active scope. A single-use team authorization link was generated and is awaiting owner approval; rename and production URL change have not been applied.
- User shared the Vercel project settings URL for `smart-electric-store`; a live deployment URL and status still need verification.
- Vercel API/MCP access returns 403 for the project team scope, but the user's existing Chrome session can read the dashboard and preview deployment.
- Owner dashboard already exists at `/admin.html`; Firebase email/password login and the `admin: true` Custom Claim guard restrict data access. For a single owner, grant the claim only to that owner's Firebase UID. Firebase configuration and service credentials are still absent, so login/data access are not operational yet.
- Firebase web configuration and the Admin service credential are not configured. A preview can show the storefront, but the admin dashboard and order APIs will not connect to Firebase until those settings are added securely.

## Pending

- Configure Firebase web/Admin/App Check settings in Vercel and load confirmed product records; keep secrets out of GitHub and chat.
- Run Firestore Emulator tests for rules and concurrent orders on the last item before accepting real orders.
- PR #2 (`4289a9dc`) is a draft with the local checks passing and the Vercel preview ready. Merging to `main` triggers production deployment; wait until Firebase is configured and Marwan approves that production step.

- 2026-11-23: Removed the WhatsApp Cloud API sender and all Meta token/template variables. Order confirmation now saves to Firestore/dashboard, then offers a `wa.me` link to the shop number with order ID, products, total, and customer delivery details prefilled. The customer must review and press Send in WhatsApp; no automated WhatsApp message is claimed or sent. Updated dashboard status labels, README, SECURITY.md, and `.env.example`. No paid integration was enabled.
- 2026-11-23: `npm test` passed (15 tests), `npm run check` passed, and `npm run build` succeeded. Pushed the reconciled project snapshot (22 changed/added files) to `fix/mobile-layout` as `4289a9dcf111d36134e06a0529d7809f7e0456bc`; PR #2 is updated and remains a draft. Vercel preview deployment `smart-electric-store-a30rrjmj6-marwaneltaweel0-8908s-projects.vercel.app` is Ready and was opened in Chrome. The current production admin page reports Firebase config incomplete. The preview and production Firebase environment still need credentials/product data before end-to-end orders can work; merge to `main` triggers a production deployment, so it is intentionally waiting for Firebase setup and user approval.

