# Enka relay

UID import reads a player's public Character Showcase from [Enka.network](https://enka.network). Enka's API doesn't send CORS headers, so a web page can't call it directly. This Cloudflare Worker forwards `GET /uid/<uid>` to Enka and adds the headers.

- It only answers the site's own origins (`ALLOWED` in `enka-worker.js`).
- It caches each profile for as long as Enka's `ttl` says (1–10 minutes), so it never asks Enka twice for the same UID inside that window.
- It runs on Cloudflare's free plan (100,000 requests a day).

## Deploy

```
cd relay
npx wrangler login
npx wrangler deploy
```

Wrangler prints the Worker's URL, for example `https://teyvat-enka.<your-subdomain>.workers.dev`. Put that URL in `ENKA_RELAY` at the top of `js/enka.js`, then run `node tools/stamp.js` and commit.

If you serve the site from somewhere else, add that origin to `ALLOWED` and deploy again.
