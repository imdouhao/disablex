# Disable X For You

A browser extension for Chrome/Chromium and Firefox that hides the algorithmic
**For You** tab on X (formerly Twitter) and keeps the Home timeline on
**Following**.

## Features

- Hides the **For You** tab from the Home timeline
- Automatically switches to **Following** whenever X selects For You
- Works with any interface language
- Detects the timeline tabs through accessibility roles and tab order rather
  than X's internal markup, so most X redesigns do not require an update
- No configuration required
- No background processes, no network requests, no account access

## Privacy

The extension does not collect, transmit, or sell any data. It runs entirely
in your browser and only changes what the page displays. See
[PRIVACY.md](PRIVACY.md) for details.

## Development

```sh
npm install
npm test
npm run build
```

This produces `dist/chrome/` and `dist/firefox/` (plus `.zip` archives).

### Load in Chrome/Chromium

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select `dist/chrome`
4. Reload any open X tab

### Load in Firefox

1. Open `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on…** → select `dist/firefox/manifest.json`
3. Reload any open X tab

## Limitations

X changes its page markup from time to time. If the For You tab reappears, the
extension needs an update. The extension does not block X's network requests;
it only changes what the page shows.
