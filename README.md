# Disable X For You

A tiny browser extension for Chrome/Chromium and Firefox that hides the
algorithmic **For You** tab on X (formerly Twitter) and keeps the Home timeline
on **Following**.

- No background processes, no network requests, no account access.
- Language-agnostic: tabs are found by their position in X's tab bar, not by
  their translated labels.
- No configuration.

## How it works

X renders the Home timeline tab bar as:

```
nav
└── div[role="tablist"]
    ├── div (For You)     ← first tab
    └── div (Following)   ← second tab
```

`src/content.js` finds that tab bar, hides the first tab's wrapper, and clicks
the second tab when X selects For You (on load, on navigation, or whenever X
moves selection back). A `MutationObserver` re-applies this when X re-renders
or replaces the tab bar.

This only runs on `x.com` and `twitter.com`, and only acts on `/home`.

## Development

```sh
npm run build
```

This produces:

- `dist/chrome/` and `dist/chrome.zip`
- `dist/firefox/` and `dist/firefox.zip`

### Load in Chrome/Chromium

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select `dist/chrome`
4. Reload any open X tab

### Load in Firefox

1. Open `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on…** → select `dist/firefox/manifest.json`
3. Reload any open X tab

## Publishing

- **Chrome Web Store**: upload `dist/chrome.zip`
- **Firefox AMO**: upload `dist/firefox.zip` (or sign with `web-ext sign`)

The version is read from `package.json`, so bump it there before publishing.

Icons are generated from `icons/icon.svg`:

```sh
rsvg-convert -w 128 -h 128 icons/icon.svg -o icons/icon128.png
rsvg-convert -w 48  -h 48  icons/icon.svg -o icons/icon48.png
rsvg-convert -w 16  -h 16  icons/icon.svg -o icons/icon16.png
```

## Limitations

X changes its markup from time to time. If the For You tab reappears, the
selectors in `src/content.js` may need a small update. The extension never
blocks X's network requests; it only changes what the page displays.
