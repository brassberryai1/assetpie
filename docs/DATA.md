# Data (instead of a database)

There is no server database. Everything is stored in the browser on the device.

## localStorage
| Key | What |
|---|---|
| `fp_state_v1` | **Portfolio state `S`** (JSON). Never rename. |
| `fp_state_v1_auto_backup` | Last automatic local snapshot `{ app:'DugarPortfolio', version, appVersion, exportedAt, sections:['portfolio','settings'], state }`. |
| `fp_cache_v1` | Replaceable market cache: `quotes`, `navs`, `stats`, `events`, `candles`, `avgVol`, `sectors`, `news`, `sig`, `fiiOI`, `msTry`, `lastRefresh`. Safe to clear. |
| `fp_account_v1` | Account profile + key ring for Google Drive sync (encrypted keys only). |
| `fp_secure_v1` | API-key vault (encrypted with the vault passphrase). |
| `fp_bio_v1` | Device-bound fingerprint / Face ID record (never in backups). |
| `fp_live_v1`, `fp_cx_v1` | Live ticker settings, last commodity prices. |
| `fp_net_v1` | Network / relay settings. |
| `fp_push_v1` | 7.10, this device only (never synced or backed up): `{ token (FCM), key (alert list last written), written }`. |
| `fp_seen_new` | "New" dots already seen. |
| `fp_ui_hint` | Theme / name hint for the splash before scripts load. |
| `fp_upd_check`, `fp_dbx_on`, `fp_dbx_pkce` | Update-check time; Dropbox backup state. |

## State shape (`S`, `Core.STATE_VERSION` = 3)
```js
{
  version: 3,
  persons:  [{ id, name, entity: 'Individual'|'HUF'|…, relation, color, profile: { pan, banks[], demats[], … } }],
  members:  [{ id, name, personId, kind: 'demat'|'mf'|'fd'|…, broker, color, depository, dpId, dpClientId, boId }], // folders / accounts
  holdings: [ /* one of: */
    { id, type: 'stock', memberId, symbol, exchange, name, isin, qty, avgPrice, buyDate, position, source, lastPrice, txns? },
    { id, type: 'mf', memberId, schemeCode, name, isin, units, invested, folio, msId?, lastNav, source, txns? },
    { id, type: 'fd', memberId, bank, bankShort, principal, rate, startDate, tenureMonths, tenureDays, compounding,
      maturityAmount?, fdStatus?: 'closed'|'renewed'|'redeemed', renewedFrom?, renewedTo?, remind, source },
    /* SGBs / bonds: debt holdings moved from stock rows (Core.toDebt); other assets: ppf, epf, nps, gold, property … */
  ],
  settings: { theme, layout, menuLayout, font, autoRefresh, sort, sortDir, liveExchange, dataStyle, carved, … }
}
```
`h.txns` holds buy / sell trades (`{ t:'buy'|'sell', … }`); realised P&L uses the average-cost method.

## IndexedDB
| Database | Store | What |
|---|---|---|
| `dugar_portfolio_vault` | `docs` (keyPath `id`, index `personId`) | Documents and FD receipts attached to persons. |
| `dugar_portfolio_keys` | `k` | Non-extractable device key for biometric unlock. |
| `b2_bars` | `bars` | Daily candles for Signals (replaceable). |

## Migrations
- `Core.migrate(st)` runs on every load and on restore: fills missing arrays / ids, creates persons from folder names, tags `source`, moves demat SGB / bond rows (`migrateDemat`), and so on. It must stay **idempotent** (running twice changes nothing).
- When the state shape changes: update `C.migrate()`, keep old keys readable, keep a safety copy for one-time changes, and add an idempotent migration test in `tests/`.
- 4.02 adds no new state fields (an FD imported from a holdings summary uses the existing FD fields).

## Backup / sync payloads
- Backup file: passphrase-encrypted envelope (AES-GCM, optional gzip), sections `portfolio` / `settings`, validated by `Core.validateBackup`.
- Google Drive sync: `dugar-portfolio.enc` in the Drive **appDataFolder** (see SECURITY.md).

## Firestore alert list (7.10, unencrypted on purpose)
`users/{uid}/alerts/config`, written by `pushSyncConfig` (js/app/account.js) after a sync once Phone alerts were turned on, read by `tools/alerts-check.js`:
`{ v, enabled, movePct, fdDays, fdOnDay, stocks: ['TICKER.NS'|'TICKER.BO'], fds: [{ date: 'YYYY-MM-DD', label: bank short name, n }], tokens: [FCM tokens], updated, lastSent: { key: 'YYYY-MM-DD' } }`.
Never quantities, amounts, prices paid, PAN, folio or account numbers (`tests/alerts.test.js`). Prefs live in `S.settings.push = { on, movePct, fdDays, fdOnDay }` (defaults 3 % / 7 days / on the day; no migration needed).
