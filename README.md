# Borrow Router Prototype

Static prototype that illustrates how a lending router can split borrow or supply orders across multiple protocols. Everything runs client-side and is safe to host on GitHub Pages.

## Stack

- Pure HTML + CSS + vanilla JavaScript
- Mock data stored in `mock-data.json` (fetched at runtime)
- LocalStorage remembers the last selected mode, tokens, and amount

## Running locally

Any static server works. With Python for example:

```bash
cd /Users/velrabe/Documents/swaps.io/borrow-router
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Deploying to GitHub Pages

1. Commit the repository to `main`.
2. In the GitHub repo settings, enable Pages with the `main` branch + `/ (root)` folder.
3. Wait for the Pages workflow to finish. The site becomes available under `https://<user>.github.io/borrow-router/`.

