// Builds data/enka-map.json: turns the numeric IDs in an Enka.network profile into gcsim keys.
//   characters: avatarId (or "avatarId-skillDepotId" for the Traveler) -> [gcsim key, [normal, skill, burst] skill IDs]
//   weapons:    itemId -> gcsim key
//   sets:       artifact setId -> gcsim key
//   x:          avatarId -> English name, for characters gcsim doesn't have yet (so the import can name them)
// IDs come from the gcsim checkout's generated data; the talent skill IDs come from Enka's public store file.
// Run: node tools/build-enka-map.js <path-to-gcsim-checkout> [path-to-enka-avatars.json] [path-to-enka-locs.json]
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const GCSIM = process.argv[2];
if (!GCSIM) { console.error('Usage: node tools/build-enka-map.js <path-to-gcsim-checkout> [path-to-enka-avatars.json]'); process.exit(1); }
const ENKA_URL = 'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/gi/avatars.json';
const LOCS_URL = 'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/gi/locs.json';
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const DATA = path.join(GCSIM, 'ui', 'packages', 'ui', 'src', 'data');

(async () => {
  const enka = process.argv[3] ? read(process.argv[3]) : await (await fetch(ENKA_URL)).json();
  const locs = process.argv[4] ? read(process.argv[4]) : await (await fetch(LOCS_URL)).json();
  const chars = read(path.join(DATA, 'character.dm.json')).data;
  const weapons = read(path.join(DATA, 'weapon.dm.json')).data;
  const sets = read(path.join(DATA, 'artifact.dm.json')).data;

  const out = { c: {}, w: {}, s: {}, x: {} };
  const noSkills = [];
  Object.values(chars).forEach((c) => {
    if (!c.id) return;
    const id = /^(aether|lumine)/.test(c.key) ? `${c.id}-${c.sub_id}` : String(c.id);
    const e = enka[id];
    const order = e && Array.isArray(e.SkillOrder) && e.SkillOrder.length === 3 ? e.SkillOrder : null;
    if (!order) noSkills.push(c.key);
    out.c[id] = order ? [c.key, order] : [c.key];
  });
  Object.entries(enka).forEach(([id, e]) => {
    if (id.includes('-') || out.c[id]) return;
    const name = (locs.en || {})[e.NameTextMapHash];
    if (name) out.x[id] = name;
  });
  Object.values(weapons).forEach((w) => { if (w.id) out.w[w.id] = w.key; });
  Object.values(sets).forEach((s) => { if (s.id) out.s[s.id] = s.key; });

  const file = path.join(ROOT, 'data', 'enka-map.json');
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`enka-map: ${Object.keys(out.c).length} characters, ${Object.keys(out.w).length} weapons, ${Object.keys(out.s).length} sets, ${Object.keys(out.x).length} not in gcsim yet -> ${path.relative(ROOT, file)}`);
  if (noSkills.length) console.log('no Enka skill order (talents will read as 1):', noSkills.join(', '));
})();
