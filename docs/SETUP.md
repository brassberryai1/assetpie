# Setup

## Run locally
The app is static. Service workers do not run from `file:` URLs, so use any static HTTP server from the repo root:
```sh
python3 -m http.server 8080      # or: npx serve .
# open http://localhost:8080/
```
`localhost` counts as a secure origin, so the service worker, WebCrypto and WebAuthn work. Google sign-in works only from an origin listed on the OAuth client.

## Deploy to GitHub Pages
1. Push the repo root to the `main` branch of a Pages repository (here `hellorajiv1008/hellorajiv1008.github.io`, served at the site root `/`). `.nojekyll` keeps Pages from processing files.
2. All paths are relative (`./`, `sw.js` scope `./`, manifest `start_url ./?source=pwa`), so the app works at a root (`user.github.io/`) or a sub-path (`user.github.io/repo/`).
3. Bump the version (`APP_VERSION`, `sw.js` `VERSION`, `version.json`) so installed apps update; check `https://<site>/version.json` after Pages finishes.

## Google OAuth (optional sync)
- `js/config.js` holds the public **web** client ID (`GOOGLE_CLIENT_ID`); it is not a secret. Leave it `''` to run local-only.
- In Google Cloud Console › Credentials › that OAuth client › **Authorized JavaScript origins**, list every origin that runs the app, without a path, e.g. `https://hellorajiv1008.github.io`, `https://brassberrynine.github.io`, `http://localhost:8080`.
- While the consent screen is in *Testing*, only Gmail addresses added as test users can sign in.
- Scopes: `openid email profile`, `drive.appdata`; `gmail.send` only when the user emails the Recovery Key.

## Relay (optional)
Deploy `relay/worker.js` on Cloudflare Workers (free plan; `relay/wrangler.toml`). Set `RELAY_TOKEN` (secret), `ALLOWED_ORIGINS` (comma list of origins, include this site), optionally `BREEZE_SECRET` / `BREEZE_APP_KEY`. Paste the worker URL and token in the app: Settings › Prices, data & reminders › API keys & live data.

## Firebase Hosting and phone alerts (7.10, free Spark plan)
Everything is in the repo and stays switched off until these one-time owner steps are done (project `marketpulse-pro-acc36`, owner Google account brassberry@gmail.com; since 7.11 the VAPID key, Firestore rules, Google provider with the app's OAuth client safelisted, and authorized domain brassberryai1.github.io are already done):
1. **OAuth origins**: Google Cloud Console › Credentials › the OAuth web client in `js/config.js` › Authorized JavaScript origins: add `https://marketpulse-pro-acc36.web.app` and `https://marketpulse-pro-acc36.firebaseapp.com`. If the Firebase **API key** has website restrictions, add both origins there too; if it has API restrictions, allow *Firebase Installations API* and *FCM Registration API* (needed to register a phone).
2. **Service account → repo secret**: Firebase console › Project settings › Service accounts › Generate new private key (JSON). In GitHub › repo › Settings › Secrets and variables › Actions, add it as `FIREBASE_SERVICE_ACCOUNT` (paste the whole JSON). The account needs the roles *Firebase Hosting Admin*, *Cloud Datastore User* and *Firebase Cloud Messaging API Admin* (the default Firebase Admin SDK account has them). Never commit the JSON.
3. **Cloud Messaging API (V1)** must be enabled (Firebase console › Project settings › Cloud Messaging).
4. **VAPID key**: Project settings › Cloud Messaging › Web Push certificates › Generate key pair; paste the **public** key into `FIREBASE.vapidKey` in `js/config.js`, bump the version and push.
5. **Firestore rules** stay own-only; the alerts doc `users/{uid}/alerts/config` already fits:
   `match /users/{uid}/{doc=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }`
   (the checker uses the service account, which bypasses rules).

6. **Family cloud (7.35)**: one shared copy for several Gmail IDs at `shared/{family}/sync/fp_family`. Replace the rules with:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid}/{doc=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }
       match /access/{fam} { allow read: if request.auth != null; allow write: if false; }
       match /shared/{fam}/{doc=**} {
         allow read, write: if request.auth != null
           && request.auth.token.email in get(/databases/$(database)/documents/access/$(fam)).data.emails;
       }
     }
   }
   ```
   Then create collection `access`, document `dugar` (the Family ID), field `emails` (array) with each allowed Gmail in lower case. Only the console can change that list.

After step 2 every push to `main` deploys to Firebase Hosting (`.github/workflows/firebase-hosting.yml`) and the alert checker (`.github/workflows/alerts.yml`, every 15 min Mon–Fri 09:00–15:45 IST, plus 09:00 IST daily for FDs) starts running. Until then both workflows log one line and finish green. GitHub's scheduled runs can be a few minutes late, and GitHub pauses schedules in a repo with no commits for 60 days (re-enable under Actions).
