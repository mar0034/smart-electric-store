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
- Added WhatsApp Cloud API Utility-template dispatch behind `WHATSAPP_ENABLED=false` by default. It sends order code, customer name/number/address, all item lines, and total to the configured recipient, and records API acceptance/failure. Meta template approval, recipient opt-in, server credentials, and possible message fees remain external setup items.
- Added validation, pricing, stock, AES-GCM integrity, HMAC separation, and rate-limit tests. `npm test` (15 passing), `npm run check`, `npm run build`, Vercel JSON parsing, API module imports, and `dist/robots.txt` copy verified.
- Not deployed or connected: this checkout has no `.firebaserc`, Firebase CLI, Firebase credentials, Meta credentials, product documents, or Git remote. Firestore Emulator tests for successful transaction/concurrent last-item behavior are still pending. Firebase edition/location must be confirmed before connecting the live project.
- Updated checkout validation to accept Egyptian mobile numbers in local and `+20` formats, normalize numbers to `+20`, require a plausible full name, and reject short or vague delivery addresses. Added automated tests for valid and invalid examples; `npm test`, `npm run check`, and `npm run build` pass.
- User chose the shorter free Vercel URL (`smart-electric.vercel.app`). Vercel project access currently returns 403 for the active scope. A single-use team authorization link was generated and is awaiting owner approval; rename and production URL change have not been applied.
- User shared the Vercel project settings URL for `smart-electric-store`; a live deployment URL and status still need verification.
- Vercel API/MCP access still returns 403 for the active personal scope. Team consent authorization returned 404 because this scope is not an authorizable team. The dashboard offers Git provider import or local folder upload. Importing the private GitHub repo requires connecting GitHub to Vercel, which grants additional repo access and needs explicit approval. Folder upload UI did not open a picker through the current browser controls.
- Owner dashboard already exists at `/admin.html`; Firebase email/password login and the `admin: true` Custom Claim guard restrict data access. For a single owner, grant the claim only to that owner's Firebase UID. Firebase configuration and service credentials are still absent, so login/data access are not operational yet.
- Firebase web configuration and the Admin service credential are not configured. A preview can show the storefront, but the admin dashboard and order APIs will not connect to Firebase until those settings are added securely.

## Pending

- Verify Vercel deployment after GitHub access is connected, then deploy a preview only and verify its status and URL.
- Mobile alignment guard and carousel pause/resume fix are on GitHub branch `fix/mobile-layout`; latest commit `6bc02f117b9399f41256627f55849d93ec6b40b7`, Draft PR #2. Vercel's commit check reports success.
- Visual verification on the Vercel preview is still pending: the connected browser account cannot access the project's `marwaneltaweel0-8908s-projects` scope and shows 404, and local browser access to `localhost` is blocked.
- Test Firestore rules in the Firebase Emulator and connect the existing order intake API before treating the store as operational.

- 2026-11-23: Removed the WhatsApp Cloud API sender and all Meta token/template variables. Order confirmation now saves to Firestore/dashboard, then offers a `wa.me` link to the shop number with order ID, products, total, and customer delivery details prefilled. The customer must review and press Send in WhatsApp; no automated WhatsApp message is claimed or sent. Updated dashboard status labels, README, SECURITY.md, and `.env.example`. No paid integration was enabled.
- Pending this turn: run checks; push the local changes to GitHub and merge after inspecting PR/CI; inspect Vercel in the user's existing Chrome tab if possible. Vercel API currently returns 403 for the known project team scope. Do not deploy or change production configuration.
