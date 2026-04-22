# GestaoObras

## Overview
Static HTML/CSS/JavaScript app for construction/business management, served locally for preview with Python's built-in HTTP server on port 5000.

## Project structure
- `index.html` — main UI markup
- `style.css` — app styling
- `script.js` — app logic and Firebase integration
- `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png` — PWA support

## Runtime
The app is served as a static website using:

```bash
python3 -m http.server 5000
```

## Notes
- The app uses Firebase CDN scripts and the Firebase project configured in `script.js`.
- Default master login creation in the app code uses user `adc` and password `242723`.
