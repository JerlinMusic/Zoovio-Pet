# Firebase Authentication: Google OAuth configuration

Zoovio PET currently initializes Firebase Auth with the Firebase-hosted auth domain
from `firebase-applet-config.json`:

`quantum-house-43rp2.firebaseapp.com`

The app is served from Vercel, but it does **not** currently proxy Firebase's
`/__/auth/*` helper endpoints through Vercel. Do not configure the Vercel hostname
as Firebase's `authDomain` or as Google's OAuth redirect URI unless a matching
Firebase helper proxy is implemented and verified.

## Required Google OAuth client settings

In Google Cloud Console → APIs & Services → Credentials, open the **Web application
OAuth 2.0 client used by Firebase Authentication** for project `quantum-house-43rp2`.

Add this exact authorized redirect URI:

`https://quantum-house-43rp2.firebaseapp.com/__/auth/handler`

The authorized JavaScript origin for the production web app is:

`https://zooviopetcolombia.vercel.app`

If the app is also used directly from the AI Studio host, add its exact HTTPS origin
as an additional authorized JavaScript origin:

`https://zooviopetcolombia.ai.studio`

Do not substitute the Vercel origin in the redirect URI field. The redirect URI must
match the Firebase `authDomain` configured in the deployed client.

## Firebase Console checks

- Authentication → Sign-in method: Google is enabled.
- Authentication → Settings → Authorized domains: `zooviopetcolombia.vercel.app`
  is present for the hosted application.
- The Google provider's Web SDK configuration corresponds to the same Firebase
  project and OAuth web client.

## Deployment

Vercel uses the npm lockfile because the checked-in `bun.lock` is lockfile version 2,
which the current Vercel Bun installer rejects as an unknown lockfile version.
Use `npm install --no-audit --no-fund` and `npm run build`.

## Verification limits

A successful frontend build cannot validate Google's external OAuth client settings.
After updating the OAuth client, test the complete popup flow in Safari and Chrome:
Google account selection → popup callback → Firebase currentUser → authenticated Zoovio
workspace. Keep email/password login available as an independent method.
