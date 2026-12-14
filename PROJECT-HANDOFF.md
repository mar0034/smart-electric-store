# Smart Electric project handoff

Updated: 2026-12-14

## Repository and deployment

- Primary repository: https://github.com/mar0034/smart-electric-store
- Current primary branch: `main`
- Latest merged change: PR #3, commit `e8ca8a7583a389705c25c083fd34db3f3c48aafe`
- Intended customer URL: https://smart-electric-store.vercel.app/
- The store URL responded with HTTP 200 after the merge, but its HTML still referenced the older asset bundle and did not include the recently merged map or account-history markup. Do not send this URL to a customer as the finished release until the new production build is confirmed.
- PR preview: https://smart-electric-store-git-195184-marwaneltaweel0-8908s-projects.vercel.app/ . Vercel reported it Ready, but deployment protection redirects unauthenticated checks to Vercel login. It is not a customer link.

## Implemented and merged

- Arabic RTL storefront design, logo, responsive layout, product/category presentation, cart, and guest checkout UI.
- Store Facebook page and Google Maps directions links.
- Owner product/order dashboard, product hide/edit controls, order status lifecycle, low-stock controls, and cancellation with transactional stock restoration and required reason.
- New orders receive sequential Cairo-day invoice numbers. Confirmation, dispatch, and delivery timestamps are recorded.
- Signed-in customers' new orders are associated with their verified Firebase UID and listed in their account. Existing guest orders are not automatically linked by phone.
- Superadmin-only user administration: create accounts, provide a Firebase password setup link, change roles, and disable accounts. Disabled accounts and their order history are retained.
- Manual per-invoice points and EGP value, with a Firestore audit entry for each change. Point rules are not hardcoded.
- Admin authorization uses Firebase custom claims (`role: admin|superadmin`), with temporary compatibility for legacy `admin: true` claims.

## Verification completed

- `npm run check`: passed.
- `npm test`: 31 tests passed.
- `npm run build`: passed.
- PR #3 was merged successfully to `main`.
- The merged production URL returned HTTP 200, but still served the old front-end bundle when checked. Vercel's PR preview status showed Ready; the preview itself requires Vercel authentication.

## Vercel release follow-up

The merge did not make the new bundle appear at the intended production URL during verification. In the Vercel project, inspect **Settings → Git → Production Branch** and **Deployments**. Confirm that `main` is the production branch and that a deployment for commit `e8ca8a7` completed as **Ready** and is assigned to `smart-electric-store.vercel.app`. If the production branch differs, do not push the code to another branch blindly; select the intended production branch or promote the reviewed deployment in Vercel, then verify the public HTML references the new assets and includes the current Facebook/Maps links before sharing it.

## Explicitly deferred: Firebase and Firestore

Firebase project configuration, service credentials, App Check, real product/order data, Firebase Auth users/custom claims, and Firestore rule deployment were not available and were not changed in this task. Do not create owner accounts or accept real orders until the owner and engineer review Firebase settings together. When ready, configure Firebase Web values and server-only Admin credentials in Vercel, deploy reviewed Firestore rules to the correct project, bootstrap the first superadmin from a trusted environment, then test guest/registered orders, authorization, cancellation, invoice numbering, and points with the Firebase Emulator before using real customer data.

Never put passwords, service-account JSON, Vercel tokens, or other secrets in this file or in GitHub.

