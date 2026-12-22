# Data ownership

This repository, **brassberryai1/assetpie**, is a mirror of the app. It serves the same code and the same data files as **brassberryai1/marketpulse-pro**, and it does not fetch anything itself.

marketpulse-pro owns the data. Its workflows generate every file under `data/` and it is the only repository allowed to call the price sources. On every publish the four generated files (`data/nse/eod.json`, `data/nse/live.json`, `data/nse/candles.json`, `data/nse/candle-flags.json`) are copied here from marketpulse-pro, so this site never shows a build or a close that the other one does not have.

The four scheduled workflows here are disabled on purpose:

- NSE live quotes (nse-live)
- Phone alerts (alerts)
- Candle scan (candle-scan)
- NSE end-of-day data (nse-eod)

Two repositories pulling the same free sources at the same time earns 429 refusals and inflates the "waiting" count on the price-gap sheet. If one of these needs to run again, it means the roles have swapped, and that swap is a decision, not a maintenance step.

Do not add the `FIREBASE_SERVICE_ACCOUNT` secret to this repository. Its hosting workflow names the same Firebase project as marketpulse-pro (`marketpulse-pro-acc36`), so a deploy from here would overwrite the live site with the mirror.

When the owner switches to assetpie, the roles swap: marketpulse-pro freezes, its schedules come off, and assetpie becomes the fetcher. Until that is said explicitly, marketpulse-pro owns the data.
