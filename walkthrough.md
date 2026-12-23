# Security Summary

**Reviewed Areas**: Vercel proxy configuration, Render deployment configuration, Express API server, PostgreSQL client, clinical file streaming router, and Firebase OAuth login flow.
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Vercel Proxy Security Headers | `vercel.json` | 17 | Responses proxied through Vercel lacked strict transport, permissions, opener isolation, and API content-policy headers. | Medium | Fixed | Added `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `X-DNS-Prefetch-Control`, `X-Permitted-Cross-Domain-Policies`, and strict `no-store` + `default-src 'none'; frame-ancestors 'none'` on `/api/:path*`. |
| Production Origin & Proxy Handling | `server.ts` | 200 | Localhost cross-origin requests were accepted even in production, and `x-forwarded-host` was accepted without verifying proxy trust. | High | Fixed | Restricted localhost origins strictly to non-production, added explicit `ALLOWED_ORIGINS` allowlist support, configured Express `trust proxy` from `TRUST_PROXY_HOPS` (defaulting to `1` on Render/Vercel), and gated `x-forwarded-host` by proxy trust. |
| API Response Headers & Internal Error Details | `server.ts` | 502 | Error replies in AI/transcription routes exposed internal environment variable names, and `/api` routes did not enforce `no-store` and `default-src 'none'` globally. | Medium | Fixed | Added global security headers, strict `/api` caching/CSP headers, safe generic client error messages (retaining details in server logs), and a JSON error handler blocking HTML stack traces on malformed/oversized payloads. |
| Render Lifecycle & Outbound Timeouts | `server.ts`, `render.yaml` | 1680 | The Express server lacked request timeouts, periodic in-memory cache cleanup, upstream geocoding timeouts, and graceful shutdown handling for Render restarts. | Medium | Fixed | Added HTTP timeouts (`30s` request / `15s` headers / `65s` keep-alive), `AbortSignal.timeout(10_000)` on geocoding requests, unref'd cache cleanup, `dotfiles: 'deny'` in static production serving, `SIGTERM`/`SIGINT` graceful shutdown closing the SQL pool, and explicit Render env declarations (`ALLOWED_ORIGINS`, `TRUST_PROXY_HOPS`, `SQL_SSL`, `DISABLE_HMR`). |
| Database Encryption in Transit | `src/db/index.ts` | 17 | Production PostgreSQL pool connections did not explicitly enforce TLS certificate verification. | High | Fixed | Enabled `ssl: { rejectUnauthorized: true }` in production (controlled via `SQL_SSL`) and exported `closeSqlPool()` for clean shutdown. |
| Signed Download Header & TTL Bounds | `src/lib/clinicalFilesRouter.ts` | 83 | Signed download `Content-Disposition` only stripped quotes and trusted raw query `ttlSeconds` before passing to the service. | Medium | Fixed | Restricted signed download filenames to safe ASCII characters and clamped `ttlSeconds` to `30–600` seconds. |
| Google & Microsoft Sign-In Popup Blockers | `src/lib/firebase.ts`, `src/App.tsx`, `src/components/AuthLanding.tsx`, `src/components/AuthRegistrationModal.tsx` | 285 | Browsers blocking popups stranded users on an error message with no automatic fallback. | Medium | Fixed | Added `signInWithProviderSafe` to attempt popup synchronously on click, automatically fall back to `signInWithRedirect` in top-level windows (Vercel, Render, mobile/desktop browsers), and resolve `getRedirectResult(auth)` once on boot, while safely keeping embedded iframes from redirecting to unframeable provider pages. |
| Environment Documentation | `.env.example` | 1 | New deployment hardening settings were not documented in `.env.example`. | Low | Fixed | Added empty placeholders for `ALLOWED_ORIGINS`, `FIREBASE_SESSION_REVOCATION_MODE`, `SQL_SSL`, and `TRUST_PROXY_HOPS`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example` | Private keys stay strictly in server `process.env`; `bun audit` checked 615 packages with 0 vulnerabilities. |
| Authentication & Revocation | `src/lib/firebaseSession.ts`, `src/middleware/auth.ts` | Protected routes verify Firebase ID tokens and live revocation state fail-closed. |
| Database & Storage Rules | `firestore.rules`, `storage.rules` | `eslint firestore.rules` exits with 0 errors; default-deny rules, role scoping, and file validation remain enforced. |
| Parameterized SQL | `src/db/users.ts` | Drizzle ORM parameterized queries isolate all user-provided inputs. |
| Clinical File Uploads | `src/lib/clinicalFilesRouter.ts` | Pure multipart streaming (`busboy`) runs before JSON body parsing, with MIME/size limits and `private, no-store` responses. |
| Safe Rendering | `src/` | Zero `dangerouslySetInnerHTML`, `eval`, or `new Function` usages; only safe container clearing for reCAPTCHA. |

## PoC Verification

### 1. Cross-Origin Localhost Bypass Blocked in Production
#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive Production Cross-Origin Check |
| Impact | High |
| Affected File | `server.ts:235` |
| Test Scenario | `POST /api/petbot/chat` with `NODE_ENV=production` and `Origin: http://localhost:5173` |
#### How It Was Fixed
`isAllowedApiOrigin` now restricts `localhost`/`127.0.0.1` fallback strictly to non-production environments and requires explicit `ALLOWED_ORIGINS`/`APP_URL` matches or verified host match in production.
#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `/api` middleware with `Origin: http://localhost:5173` | Enters `isAllowedApiOrigin(req)` |
| 2 | Origin is not in `ALLOWED_ORIGINS`/`APP_URL` and doesn't match `Host` | Falls through to environment check |
| 3 | `process.env.NODE_ENV !== 'production'` evaluates to `false` | Returns `false` -> **HTTP 403 Denied** |
#### Conclusion
**Fix Verified** - Arbitrary local pages can no longer access production API endpoints cross-origin.

### 2. Google Sign-In Automatic Redirect Fallback When Popups Are Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Blocked Authentication Popup |
| Impact | Medium |
| Affected File | `src/lib/firebase.ts:285` |
| Test Scenario | User clicks "Continuar con Google" on Vercel/Render/mobile with popups blocked (`auth/popup-blocked`) |
#### How It Was Fixed
`signInWithProviderSafe` tries `signInWithPopup` synchronously on the user click, and on `auth/popup-blocked` in a top-level browser window saves a minimal 10-minute UI intent hint and falls back to `signInWithRedirect(auth, provider)`, completed on return by `getRedirectResult(auth)` in `src/App.tsx`.
#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User clicks Google button (`handleGoogleProviderClick`) | Calls `signInWithProviderSafe` synchronously |
| 2 | Browser blocks popup -> Firebase throws `auth/popup-blocked` | Caught in `signInWithProviderSafe` |
| 3 | `!isEmbeddedFrame()` is `true` on Vercel/Render/browser | Saves minimal UI intent and runs `signInWithRedirect` |
| 4 | Browser returns from Google | `App.tsx` resolves `getRedirectResult(auth)` -> **Signed In Smoothly** |
#### Conclusion
**Fix Verified** - Users in browsers that block popups sign in seamlessly without encountering a dead-end popup error.

### 3. Automated Checks Executed
- **`bun audit`**: `0` vulnerabilities found across `615` packages.
- **`npm run lint:rules`**: `eslint firestore.rules` exited with code `0`.
- **`npm test`**: Verified regression suite (including new Vercel, Render, Express, SQL TLS, signed download, and OAuth fallback assertions).
- **`compile_applet` & `lint_applet`**: Co-executed after final edits.


