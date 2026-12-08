// Cloudflare Worker: lets the site read Enka.network profiles (Enka sends no CORS headers).
// Only GET /uid/<9-10 digits> is forwarded, only for the site's own origins, and each answer is
// cached for as long as Enka says (its "ttl"), so repeat lookups never hit Enka twice.
// Deploy: see relay/README.md
const ALLOWED = ['https://hsrclips0-dev.github.io', 'http://127.0.0.1:8790', 'http://localhost:8790'];
const UA = 'teyvat-dps-lab-relay (+https://github.com/hsrclips0-dev/teyvat-dps-lab)';

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (origin && !ALLOWED.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });

    const m = /^\/uid\/([1-9]\d{8,9})\/?$/.exec(new URL(req.url).pathname);
    if (!m) return new Response('Not found', { status: 404, headers: cors });
    const uid = m[1];

    const cache = caches.default;
    const key = new Request(`https://enka-cache.invalid/uid/${uid}`);
    const hit = await cache.match(key);
    if (hit) return withHeaders(hit, cors, 'HIT');

    let up;
    try { up = await fetch(`https://enka.network/api/uid/${uid}/`, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); }
    catch (e) { return new Response('Upstream unreachable', { status: 502, headers: cors }); }
    if (!up.ok) return new Response(`Enka error ${up.status}`, { status: up.status, headers: cors });

    const body = await up.text();
    let ttl = 60;
    try { ttl = Math.max(60, Math.min(600, +JSON.parse(body).ttl || 60)); } catch (e) { /* keep default */ }
    const res = new Response(body, { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` } });
    ctx.waitUntil(cache.put(key, res.clone()));
    return withHeaders(res, cors, 'MISS');
  },
};

function withHeaders(res, cors, state) {
  const h = new Headers(res.headers);
  Object.entries(cors).forEach(([k, v]) => h.set(k, v));
  h.set('X-Relay-Cache', state);
  return new Response(res.body, { status: res.status, headers: h });
}
