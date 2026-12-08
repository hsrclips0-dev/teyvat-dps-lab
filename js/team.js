/* Team builder: pick any four characters, get a ready-to-simulate gcsim config.
   Builds come from each character's best community team (KQM standard); the rotation
   is the community's own one when this exact team was submitted, else a simple auto rotation. */
import { GAME } from './game-data.js';
import { $, $$, esc, icon, nameOf, elementOf, fmt, ago, store, ELEMENTS, cap, shortName } from './ui.js';
import { teamsFor, teamsWhere } from './db.js';

const T = { q: '', el: '' };
const picks = () => store.get('teamPicks', []).filter((k) => GAME.chars[k]).slice(0, 4);
const setPicks = (p) => store.set('teamPicks', p);
const mainOf = (p) => { const m = store.get('teamMain', null); return p.includes(m) ? m : p[0]; };

// a sensible 4-star weapon per type, used only when a character has no community build yet
const FALLBACK_WEAPON = { sword: 'favoniussword', claymore: 'favoniusgreatsword', polearm: 'favoniuslance', bow: 'favoniuswarbow', catalyst: 'favoniuscodex' };
const SUBS = 'def%=0.062*2 def=19.68*2 hp=253.94*2 hp%=0.0496*2 atk=16.54*2 atk%=0.0496*2 er=0.0551*2 em=19.82*2';
// hand-written builds for characters too new for community sims
// (beta characters: her signature bow isn't in the simulator yet, so a 5-star CRIT DMG bow stands in)
const PRESET = {
  tsaritsa: [
    'tsaritsa char lvl=90/90 cons=0 talent=9,9,9;',
    'tsaritsa add weapon="aquasimulacra" refine=1 lvl=90/90; # stand-in for her signature bow',
    'tsaritsa add set="epochaladvent" count=4;',
    'tsaritsa add stats hp=4780 atk=311 atk%=0.466 cryo%=0.466 cr=0.311; #main',
    `tsaritsa add stats ${SUBS} cr=0.0331*8 cd=0.0662*12;`,
  ],
  danica: [
    'danica char lvl=90/90 cons=0 talent=1,9,9;',
    'danica add weapon="wolfsgravestone" refine=1 lvl=90/90;',
    'danica add set="tenacityofthemillelith" count=4;',
    'danica add stats hp=4780 atk=311 atk%=0.466 atk%=0.466 atk%=0.466; #main',
    'danica add stats def%=0.062*2 def=19.68*2 hp=253.94*2 hp%=0.0496*2 atk=16.54*2 atk%=0.0496*6 er=0.0551*8 em=19.82*2 cr=0.0331*4 cd=0.0662*4;',
  ],
};

/* Suggested teams for beta characters, after the leaked recommended teams
   (Tsaritsa · Danica · Mitya · Odette). Mitya isn't in the simulator yet, so Alyosha,
   another Electro Stellar-Conduct character, takes his slot. */
// Tsaritsa on field in Glory (hold skill): supports set up, then she attacks while Danica
// cashes in Excitement for Guardian Maid hits. {key} is replaced by the name the config uses.
const TSARITSA_MAIN = (sups) => [
  'active {danica};',
  '',
  '# Suggested rotation for beta Tsaritsa (Glory mode on field).',
  'while 1 {',
  '  if .{danica}.skill.ready || .{danica}.special-ready { {danica} skill; }',
  '  if .{danica}.burst.ready { {danica} burst; }',
  ...sups.map((k) => `  if .{${k}}.skill.ready { {${k}} skill${k === 'kaedeharakazuha' ? ', high_plunge' : ''}; }\n  if .{${k}}.burst.ready { {${k}} burst; }`),
  '  if .{tsaritsa}.skill.ready { {tsaritsa} skill[hold=1]; }',
  '  if .{tsaritsa}.burst.ready { {tsaritsa} burst; }',
  '  for let j = 0; j < 3; j = j + 1 {',
  '    if .{danica}.special-ready { {danica} skill; }',
  '    {tsaritsa} attack:5;',
  '  }',
  '}',
].join('\n');

export const BETA_TEAMS = [
  { name: 'Stellar-Conduct core', chars: ['tsaritsa', 'danica', 'odette', 'alyosha'], main: 'tsaritsa', rotation: TSARITSA_MAIN(['odette', 'alyosha']),
    why: 'the leaked Tsaritsa + Danica + Odette team. Alyosha stands in for Mitya, who is not playable yet.' },
  { name: 'Conduct + Swirl', chars: ['tsaritsa', 'danica', 'odette', 'kaedeharakazuha'], main: 'tsaritsa', rotation: TSARITSA_MAIN(['odette', 'kaedeharakazuha']),
    why: 'Kazuha adds Stellar Swirl and an elemental damage buff on top of the Stellar-Conduct core.' },
  { name: 'Tsaritsa as support', chars: ['sandrone', 'tsaritsa', 'danica', 'odette'], main: 'sandrone',
    why: 'Tsaritsa taps her skill (Benevolence mode) for off-field Cryo and Stellar damage; Sandrone is the on-field Cryo carry the build guide pairs with Danica.' },
];

/* Set up a team and open it in the lab. */
export async function startTeam(keys, main, rotation, onStatus) {
  const { config, order, sources } = await makeTeamConfig(keys, main, onStatus, rotation);
  store.set('customTeam', { config, chars: order, sources, created: Date.now(), hand: !!rotation });
  location.hash = '#/lab/custom';
}
function fallbackBuild(k) {
  const c = GAME.chars[k];
  return [
    `${k} char lvl=90/90 cons=0 talent=9,9,9;`,
    `${k} add weapon="${FALLBACK_WEAPON[c.weapon] || 'favoniussword'}" refine=3 lvl=90/90;`,
    `${k} add set="noblesseoblige" count=4;`,
    `${k} add stats hp=4780 atk=311 er=0.518 ${c.element === 'physical' ? 'phys%' : c.element + '%'}=0.466 cr=0.311; #main`,
    `${k} add stats ${SUBS} cr=0.0331*8 cd=0.0662*10;`,
  ];
}

/* The character's own lines from their best-scoring community config. */
async function communityBuild(k) {
  if (PRESET[k]) return { lines: PRESET[k], from: 'preset', alias: k };
  try {
    const list = await teamsFor(k);
    for (const t of list.slice(0, 5)) {
      // configs may use a short name ("kazuha" for kaedeharakazuha): the n-th "char" line is the n-th team member
      const all = String(t.config || '').split('\n');
      const charNames = all.map((l) => /^\s*([a-z0-9_]+)\s+char\b/i.exec(l)).filter(Boolean).map((m) => m[1]);
      const at = t.chars.indexOf(k);
      const alias = at >= 0 && charNames.length === t.chars.length ? charNames[at] : (charNames.includes(k) ? k : null);
      if (!alias) continue;
      const lines = all.filter((l) => new RegExp(`^\\s*${alias}\\s+(char|add)\\b`, 'i').test(l));
      if (lines.length) return { lines: lines.map((l) => l.trim()), from: t, alias, style: playStyle(all, alias) };
    }
  } catch (e) { /* offline: fall through */ }
  return { lines: fallbackBuild(k), from: 'default', alias: k };
}

/* How a character is played in a community rotation: their usual skill form and their usual
   filler between skills (e.g. Ganyu "aim", Hu Tao "attack, charge"). Read from "<alias> a, b, c;" lines. */
function playStyle(lines, alias) {
  const skills = {}; const fillers = {};
  lines.forEach((raw) => {
    const m = new RegExp(`^\\s*${alias}\\s+(?!char\\b|add\\b)(.+?);?\\s*(#.*)?$`, 'i').exec(raw); if (!m) return;
    const acts = m[1].split(',').map((x) => x.trim()).filter(Boolean);
    acts.forEach((a) => { if (/^skill/.test(a)) skills[a] = (skills[a] || 0) + 1; });
    const fill = acts.filter((a) => !/^(skill|burst|swap|wait|dash|jump|walk)/.test(a));
    if (fill.length) { const f = fill.join(', '); fillers[f] = (fillers[f] || 0) + 1; }
  });
  const top = (o) => Object.keys(o).sort((a, b) => o[b] - o[a])[0];
  return { skill: top(skills), filler: top(fillers) };
}

/* Simple, safe auto rotation: supports use skill and burst whenever they're ready, the main DPS fills the rest. */
function autoRotation(keys, main, style) {
  const sups = keys.filter((k) => k !== main);
  const mainSkill = /^(tsaritsa|anastasya)$/.test(main) ? 'skill[hold=1]' : (style && style.skill) || 'skill';
  let filler = (style && style.filler) || 'attack:4';
  // several characters (Hu Tao, for one) may only charge straight after a normal attack
  if (/^charge\b/.test(filler)) filler = 'attack, ' + filler;
  return [
    `active ${main};`,
    '',
    '# Auto rotation (made by the team builder). Supports: skill and burst when ready.',
    '# Main DPS: burst and skill when ready, then their usual attacks from community rotations. Edit freely.',
    'while 1 {',
    ...sups.map((k) => `  if .${k}.skill.ready${k === 'danica' ? ' || .danica.special-ready' : ''} { ${k} skill; }\n  if .${k}.burst.ready { ${k} burst; }`),
    `  if .${main}.burst.ready { ${main} burst; }`,
    `  if .${main}.skill.ready { ${main} ${mainSkill}; }`,
    `  ${main} ${filler};`,
    ...(/attack|charge|aim|plunge/.test(filler) && !/:\d|,/.test(filler) ? [`  ${main} ${filler};`] : []), // a lone single action is short: do it twice
    '}',
  ].join('\n');
}

export async function makeTeamConfig(keys, main, onStatus, rotation) {
  onStatus && onStatus('Fetching community builds…');
  const builds = await Promise.all(keys.map(communityBuild));
  const order = [main, ...keys.filter((k) => k !== main)];
  const blocks = order.map((k) => builds[keys.indexOf(k)].lines.join('\n'));
  const alias = (k) => builds[keys.indexOf(k)].alias;
  const config = [
    ...blocks.map((b) => b + '\n'),
    'options iteration=300 duration=90 swap_delay=12;',
    'energy every interval=480,720 amount=1;',
    '',
    'target lvl=100 resist=0.1 radius=2 pos=0,2.4;',
    '',
    rotation ? rotation.replace(/\{([a-z0-9]+)\}/g, (m, k) => (keys.includes(k) ? alias(k) : m))
      : autoRotation(order.map(alias), alias(main), builds[keys.indexOf(main)].style),
  ].join('\n');
  const sources = order.map((k) => { const b = builds[keys.indexOf(k)].from; return { k, from: typeof b === 'object' ? `best community team (${fmt(b.dps)} DPS)` : b === 'preset' ? 'beta preset' : 'basic default' }; });
  return { config, order, sources };
}

/* Community submissions with exactly these four characters, best first. */
async function exactTeams(keys) {
  try {
    const l = await teamsWhere({ $and: keys.map((k) => ({ 'summary.char_names': k })) }, 5);
    return (l || []).filter((t) => t.chars.length === 4);
  } catch (e) { return []; }
}

export function renderTeam(app) {
  document.title = 'Build a team · Teyvat DPS Lab';
  const p = picks(); const main = mainOf(p);
  const chars = Object.entries(GAME.chars).filter(([k]) => !/^lumine/.test(k))
    .sort((a, b) => (b[1].rarity - a[1].rarity) || a[1].name.localeCompare(b[1].name));
  app.innerHTML = `<a class="back" href="#/">← Home</a>
    <section class="tb-head"><div class="lbl">Team builder</div><h1>Build your own team</h1>
      <p class="muted">Pick any four characters and press <b>Set up team</b>. Each one gets the build from their best community team. If the community has already tested this exact team, you get their rotation. If not, the site writes a simple automatic one. Then simulate it, swap in your own builds, or edit anything.</p></section>
    <div class="panel tb-slots">${[0, 1, 2, 3].map((i) => { const k = p[i];
      return k ? `<div class="tb-slot filled" data-el="${elementOf(k)}">${icon('char', k)}<b>${esc(shortName(k))}</b>
          <button class="tb-main ${k === main ? 'on' : ''}" data-main="${k}" type="button" title="Main DPS: the character who stays on field the most">${k === main ? '★ Main DPS' : '☆ Make main'}</button>
          <button class="tb-x" data-rm="${k}" type="button" aria-label="Remove ${esc(nameOf('char', k))}">×</button></div>`
        : `<div class="tb-slot empty"><span>${i + 1}</span>Pick a character</div>`; }).join('')}
      <div class="tb-go"><button class="btn primary big-btn" id="tbGo" ${p.length === 4 ? '' : 'disabled'}>Set up team →</button>
        ${p.length ? '<button class="btn small ghost" id="tbClear" type="button">Clear</button>' : ''}<span class="status" id="tbStat">${p.length === 4 ? '' : `${4 - p.length} more to pick`}</span></div>
    </div>
    <div id="tbExact"></div>
    <div class="tb-beta"><span class="lbl">New in 7.3 (beta)</span>${BETA_TEAMS.map((t, i) => `<button type="button" class="chip" data-bteam="${i}" title="${esc(t.why)}">${t.chars.map((k) => icon('char', k)).join('')} ${esc(t.name)}</button>`).join('')}</div>
    <div class="filters" style="margin-top:16px">
      <input class="input" id="tq" type="search" placeholder="Search characters…" value="${esc(T.q)}" aria-label="Search characters">
      <button class="chip ${T.el ? '' : 'on'}" data-tel="">All</button>
      ${ELEMENTS.map((e) => `<button class="chip ${T.el === e ? 'on' : ''}" data-tel="${e}" data-el="${e}"><span class="el-dot"></span>${cap(e)}</button>`).join('')}
    </div>
    <div class="grid" id="tgrid"></div>`;
  const draw = () => {
    const q = T.q.toLowerCase();
    $('#tgrid').innerHTML = chars.filter(([k, c]) => (!T.el || c.element === T.el) && (!q || c.name.toLowerCase().includes(q)))
      .map(([k, c]) => `<button type="button" class="cc r${c.rarity}${p.includes(k) ? ' picked' : ''}" data-pick="${k}" data-el="${c.element}" title="${esc(c.name)}">
        <span class="el-dot"></span><span class="art">${icon('char', k)}</span><span class="nm">${esc(c.name.replace(/^Aether \((\w+)\)$/, 'Traveler ($1)'))}</span>${c.beta ? '<span class="beta-tag">beta</span>' : ''}</button>`).join('');
    $$('[data-pick]').forEach((b) => { b.onclick = () => {
      const k = b.dataset.pick; let n = picks();
      if (n.includes(k)) n = n.filter((x) => x !== k);
      else if (n.length < 4) n.push(k);
      else { $('#tbStat').textContent = 'Four picked already. Remove one first (×).'; return; }
      setPicks(n); renderTeam(app);
    }; });
  };
  draw();
  $('#tq').oninput = (e) => { T.q = e.target.value; draw(); };
  $$('[data-tel]').forEach((b) => { b.onclick = () => { T.el = b.dataset.tel; $$('[data-tel]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }; });
  $$('[data-rm]').forEach((b) => { b.onclick = () => { setPicks(picks().filter((k) => k !== b.dataset.rm)); renderTeam(app); }; });
  $$('[data-main]').forEach((b) => { b.onclick = () => { store.set('teamMain', b.dataset.main); renderTeam(app); }; });
  const clr = $('#tbClear'); if (clr) clr.onclick = () => { setPicks([]); renderTeam(app); };
  if (p.length === 4) {
    exactTeams(p).then((l) => {
      const box = $('#tbExact'); if (!box || !l.length) return;
      const b = l[0];
      box.innerHTML = `<div class="panel tb-exact"><span class="good-tag">✓ Community rotation found</span>
        <div>The community has tested this exact team. Its best rotation scores <b>${fmt(b.dps)} DPS</b>${b.targets > 1 ? ` (${b.targets} targets)` : ''}, by ${esc(b.submitter)}, ${ago(b.created)}. That beats an automatic rotation, so start there.</div>
        <a class="btn primary" href="#/lab/${encodeURIComponent(b.id)}">Open the best rotation →</a></div>`;
    });
  }
  const go = $('#tbGo');
  if (go) go.onclick = async () => {
    go.disabled = true;
    const st = (s) => { $('#tbStat').textContent = s; };
    const preset = BETA_TEAMS.find((t) => t.rotation && t.chars.length === p.length && t.chars.every((k) => p.includes(k)) && t.main === main);
    try { await startTeam(p, main, preset && preset.rotation, st); } catch (e) { st('Could not set up the team: ' + e.message); go.disabled = false; }
  };
  $$('[data-bteam]').forEach((b) => { b.onclick = () => { const t = BETA_TEAMS[+b.dataset.bteam]; setPicks(t.chars); store.set('teamMain', t.main); renderTeam(app); }; });
}
