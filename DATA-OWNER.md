# Data ownership

This repository, **brassberryai1/marketpulse-pro**, is the one that fetches data. Its workflows generate every file under `data/` - the NSE end-of-day close, the live snapshot, candles, candle flags - and it is the only repository allowed to call the price sources.

**brassberryai1/assetpie** is a mirror of the app: same code, same data files, no fetching. Its four scheduled workflows (nse-live, alerts, candle-scan, nse-eod) are disabled on purpose, because two repositories pulling the same free sources at the same time earns 429 refusals and inflates the "waiting" count on the price-gap sheet.

Publishing rule while both sites are live: every build is pushed to both repositories, and the four generated data files (`data/nse/eod.json`, `data/nse/live.json`, `data/nse/candles.json`, `data/nse/candle-flags.json`) are copied from here into assetpie in the same pass. assetpie must never be the one that is behind.

When the owner switches to assetpie, the roles swap: this repository freezes, its schedules come off, and assetpie becomes the fetcher. Until that is said explicitly, marketpulse-pro owns the data.
