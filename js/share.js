/* Share links: a whole team (config, rotation, builds) packed into the URL itself.
 * Nothing is uploaded anywhere: the link carries a compressed copy of the config. */

const toB64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64u = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const MAX = 60000; // a gcsim config is a few KB; refuse anything absurd

/* { config, chars, from, dps } -> URL-safe code */
export async function encodeShare(t) {
  const json = JSON.stringify({ v: 1, c: t.config, k: t.chars, f: t.from || '', d: Math.round(t.dps || 0) });
  return toB64u(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
}

/* URL-safe code -> { config, chars, from, dps }. Throws if the link is broken. */
export async function decodeShare(code) {
  let o;
  try {
    const raw = await pipe(fromB64u(code), new DecompressionStream('deflate-raw'));
    if (raw.length > MAX) throw new Error('too big');
    o = JSON.parse(new TextDecoder().decode(raw));
  } catch (e) { throw new Error('This share link is broken or was cut off. Ask for the full link again.'); }
  if (!o || typeof o.c !== 'string' || !Array.isArray(o.k)) throw new Error('This share link is broken or was cut off. Ask for the full link again.');
  return { config: o.c, chars: o.k.filter((k) => typeof k === 'string').slice(0, 4), from: typeof o.f === 'string' ? o.f.slice(0, 120) : '', dps: +o.d || 0 };
}

export const siteBase = () => location.origin + location.pathname;
