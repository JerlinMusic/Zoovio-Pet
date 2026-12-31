# Firebase Authentication: same-origin OAuth for mobile Safari

Zoovio PET uses `zooviopetcolombia-jerlinmurillomoreno-7594.vercel.app` as its canonical standalone web origin.
Firebase Authentication is configured to use that same origin as `authDomain`, and
Vercel forwards the Firebase helper endpoints through the `/__/auth/*` rewrite.

This avoids relying on third-party storage for the OAuth redirect flow in iOS Safari
and other WebKit-based browsers. The embedded AI Studio preview should open the
canonical Vercel URL before starting Google sign-in.

## Required one-time Firebase / Google Console configuration

The repository change cannot update external console settings:

1. In Firebase Console → Authentication → Settings → Authorized domains, add
   `zooviopetcolombia-jerlinmurillomoreno-7594.vercel.app`.
2. In Google Cloud Console → APIs & Services → Credentials → the OAuth 2.0 Web
   client used by Firebase Authentication, add this authorized redirect URI:
   `https://zooviopetcolombia-jerlinmurillomoreno-7594.vercel.app/__/auth/handler`.
3. Confirm Google is enabled under Firebase Console → Authentication → Sign-in method.
4. Deploy the Vercel change, then test Google sign-in from a normal Safari tab on iPhone,
   not only from the embedded AI Studio preview.

## Expected behavior

- Embedded preview: “Abrir en pestaña nueva” opens the canonical Vercel app, not the
  embedded preview origin.
- Standalone Vercel app: Firebase Auth helper requests stay on the app's first-party
  origin and the popup-blocked fallback can use a full-page redirect.
- Email/password login remains unchanged.

Do not remove the `/__/auth/*` rewrite or restore the Firebase-hosted `authDomain`
without revisiting the iOS Safari redirect behavior.
