# Frigo

A small private kitchen app: mark what is in the fridge, see what you can cook, what is missing and what it costs. English and French.

- The app: React + Vite, published with GitHub Pages. The fridge and plans stay on the device.
- The server: `proxy/worker.js`, a Cloudflare Worker that holds the keys and access codes as secrets. Setup: `proxy/README.md`.
- `npm run dev`, `npm test`, `npm run build`.

Signing in needs an access code. Prices are collected on the date shown and may differ in the shop.
