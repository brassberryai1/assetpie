# Security and privacy

## What never leaves the device
Portfolio state, profiles, documents, API keys and the app PIN stay in this browser (localStorage / IndexedDB). Nothing is uploaded unless the user turns on Google Drive sync, Dropbox backup, or exports a file. The relay and price sources only see which symbols are requested, never holdings or amounts. No analytics, no tracking.

## Google sign-in and sync (`js/account.js`, `js/gdrive.js`)
- Google Identity Services token model, scopes `openid email profile` + `drive.appdata` (hidden app folder; the app cannot see other Drive files). `gmail.send` is asked separately, only to email the Recovery Key to the user's own Gmail.
- Google requests go directly to Google, never through the relays, and are never cached by the service worker.
- The synced file `dugar-portfolio.enc` is an encrypted envelope: `ct = AES-GCM(DEK, gzip(JSON))`.

## Keys
- A random 256-bit **data key (DEK)** encrypts the portfolio.
- The DEK is wrapped twice with AES-GCM: by a PBKDF2-SHA256 key from the **sync password** and by one from the **Recovery Key**. The key ring travels with the envelope, so a new device needs Google sign-in + password (or Recovery Key).
- **Recovery Key**: shown once at sign-up; the user must confirm they saved it. It is the only way back if the password is forgotten (sign-in › *Forgot password?*). Nobody else can recover it.
- Biometric unlock: the DEK wrapped by a key from the WebAuthn PRF extension, or by a non-extractable device key in IndexedDB `dugar_portfolio_keys` behind a platform-authenticator check (`fp_bio_v1`, never in backups). The PIN / passphrase always works as fallback.

## API-key vault (`js/secure.js`)
AES-GCM-256 with a PBKDF2-SHA256 (310 000 rounds) passphrase key; stored as `fp_secure_v1`. While unlocked, the key lives only in memory.

## Masking
PAN (first 2 and last 3 characters kept, e.g. `ABXXXXX34F`), Aadhaar, bank account, DP / BO / client IDs and folios are masked in lists and PDFs (`mask`, `maskPan` in `js/pdfdocs.js` and screen helpers). Test fixtures must not contain real account numbers (the Angel One fixture has its client code replaced by `RXXXXXXXX`).

## Rules for contributors
- Never log, display or commit passwords, Recovery Keys, OAuth tokens, API secrets or decrypted data.
- `js/config.js` holds only public values (OAuth web client ID, file names).
- Escape user-derived HTML with `esc()`.
- Keep `sw.js` and `net.js` from intercepting Google / Drive / Gmail origins.
- Relay: origin allow-list + `X-Relay-Token`; nothing logged or stored.

## Phone alerts (7.10): the one unencrypted cloud doc
With Phone alerts on, `users/{uid}/alerts/config` in Firestore holds the Yahoo symbols of held stocks, FD maturity dates with the bank's short name, thresholds and FCM device tokens, without encryption, so the scheduled checker can read it (the owner agreed to this). No quantities, amounts, PAN or account numbers. Rules keep it own-only; the checker reads it with the service account kept in the GitHub secret `FIREBASE_SERVICE_ACCOUNT`. Turning alerts off removes this phone's token and sets `enabled` false.

## Family cloud (7.35)
With Family cloud on, the portfolio state (no API-key vault, no documents) is stored in Firestore at `shared/{family}/sync/fp_family` without end-to-end encryption, so every allowed person can read it. Firestore rules let only the Gmail IDs listed in `access/{family}.emails` read or write it, and only the Firebase console can edit that list.
