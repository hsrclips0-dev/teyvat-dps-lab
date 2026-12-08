/* Quick import by UID: reads the public Character Showcase from Enka.network and turns it into
 * the same GOOD-format scan an Irminsul export gives, so the rest of the site treats it the same way.
 * Enka's API doesn't allow calls from web pages, so requests go through a tiny relay
 * (relay/enka-worker.js, a Cloudflare Worker) that only forwards /uid/<number> lookups. */
import { GAME } from './game-data.js';

// a different relay can be set for local testing: localStorage['dpslab.enkaRelay'] = '"http://127.0.0.1:8787"'
const relayOverride = () => { try { return JSON.parse(localStorage.getItem('dpslab.enkaRelay')); } catch (e) { return null; } };
export const ENKA_RELAY = relayOverride() || 'https://teyvat-enka.hsrclips0.workers.dev';

const STAT = {
  FIGHT_PROP_HP: 'hp', FIGHT_PROP_HP_PERCENT: 'hp_', FIGHT_PROP_ATTACK: 'atk', FIGHT_PROP_ATTACK_PERCENT: 'atk_',
  FIGHT_PROP_DEFENSE: 'def', FIGHT_PROP_DEFENSE_PERCENT: 'def_', FIGHT_PROP_ELEMENT_MASTERY: 'eleMas',
  FIGHT_PROP_CHARGE_EFFICIENCY: 'enerRech_', FIGHT_PROP_CRITICAL: 'critRate_', FIGHT_PROP_CRITICAL_HURT: 'critDMG_',
  FIGHT_PROP_HEAL_ADD: 'heal_', FIGHT_PROP_FIRE_ADD_HURT: 'pyro_dmg_', FIGHT_PROP_WATER_ADD_HURT: 'hydro_dmg_',
  FIGHT_PROP_ICE_ADD_HURT: 'cryo_dmg_', FIGHT_PROP_ELEC_ADD_HURT: 'electro_dmg_', FIGHT_PROP_WIND_ADD_HURT: 'anemo_dmg_',
  FIGHT_PROP_ROCK_ADD_HURT: 'geo_dmg_', FIGHT_PROP_GRASS_ADD_HURT: 'dendro_dmg_', FIGHT_PROP_PHYSICAL_ADD_HURT: 'physical_dmg_',
};
const SLOT = { EQUIP_BRACER: 'flower', EQUIP_NECKLACE: 'plume', EQUIP_SHOES: 'sands', EQUIP_RING: 'goblet', EQUIP_DRESS: 'circlet' };

let MAP = null;
async function idMap() {
  if (!MAP) { const r = await fetch('data/enka-map.json', { cache: 'no-cache' }); if (!r.ok) throw new Error("Couldn't load the character list. Check your connection and try again."); MAP = await r.json(); }
  return MAP;
}

export const validUid = (s) => /^[1-9]\d{8,9}$/.test(String(s).trim());

/* Fetch a profile through the relay. Throws with a message a player can act on. */
export async function fetchEnka(uid) {
  uid = String(uid).trim();
  if (!validUid(uid)) throw new Error('A UID is the 9 or 10 digit number at the bottom right of your game screen (or under your name in the Paimon menu).');
  let r;
  try { r = await fetch(`${ENKA_RELAY}/uid/${uid}`); } catch (e) { throw new Error("Couldn't reach the UID lookup service. Check your connection, or load an Irminsul scan instead."); }
  if (r.status === 400) throw new Error("That UID doesn't look right. Check the number at the bottom right of your game screen.");
  if (r.status === 404) throw new Error('No player found with that UID. Check the number and your server.');
  if (r.status === 429) throw new Error('Too many lookups right now. Wait a minute and try again.');
  if (r.status === 424) throw new Error('Enka.network is updating for a new game version. Try again later, or load an Irminsul scan.');
  if (!r.ok) throw new Error(`The UID lookup failed (error ${r.status}). Try again in a minute, or load an Irminsul scan.`);
  return r.json();
}

/* Enka profile -> GOOD export (characters, their equipped weapons and artifacts). */
export async function enkaToGood(data) {
  const map = await idMap();
  const list = data.avatarInfoList || [];
  const info = data.playerInfo || {};
  if (!list.length) {
    const hidden = (info.showAvatarInfoList || []).length > 0;
    throw new Error(hidden
      ? `${info.nickname || 'This player'} has characters in the showcase, but "Show Character Details" is off. In game: Paimon menu → your profile → Edit Profile → turn on Show Character Details. Then wait a few minutes and try again.`
      : `${info.nickname || 'This player'} has no characters in their Character Showcase. In game: Paimon menu → your profile → Character Showcase, add up to 12 characters and turn on Show Character Details. Then wait a few minutes and try again.`);
  }
  const good = { format: 'GOOD', version: 2, source: 'Enka.network', characters: [], weapons: [], artifacts: [] };
  const skipped = []; const gaps = [];
  list.forEach((a) => {
    const m = map.c[a.skillDepotId && map.c[`${a.avatarId}-${a.skillDepotId}`] ? `${a.avatarId}-${a.skillDepotId}` : a.avatarId];
    const key = m && m[0]; const ci = key && GAME.chars[key];
    if (!ci) { skipped.push((map.x || {})[a.avatarId] || `character #${a.avatarId}`); return; }
    // Traveler: GOOD has one key per element; the trailing F marks Lumine
    const goodKey = /^lumine/.test(key) ? ci.good + 'F' : ci.good;
    const prop = (id) => +((a.propMap || {})[id] || {}).val || 0;
    const lvl = (sid) => Math.max(1, Math.min(10, (a.skillLevelMap || {})[sid] || 1));
    const ids = m[1] || [];
    good.characters.push({ key: goodKey, level: prop(4001) || 1, constellation: (a.talentIdList || []).length, ascension: prop(1002),
      talent: { auto: lvl(ids[0]), skill: lvl(ids[1]), burst: lvl(ids[2]) } });
    (a.equipList || []).forEach((e) => {
      const f = e.flat || {};
      if (e.weapon) {
        const wk = map.w[e.itemId];
        if (!wk) { gaps.push(`${ci.name}'s weapon`); return; }
        const aff = Object.values(e.weapon.affixMap || {})[0];
        good.weapons.push({ key: wk, level: e.weapon.level || 1, ascension: e.weapon.promoteLevel || 0, refinement: (aff || 0) + 1, location: goodKey, lock: false });
      } else if (e.reliquary) {
        // a set the simulator doesn't know yet still counts for its stats, just not its set bonus
        let sk = map.s[f.setId] || map.s[(/_(\d{5})_/.exec(f.icon || '') || [])[1]];
        if (!sk) { sk = `UnknownSet${f.setId || ''}`; gaps.push(`a set on ${ci.name}`); }
        const main = STAT[(f.reliquaryMainstat || {}).mainPropId];
        if (!main || !SLOT[f.equipType]) return;
        good.artifacts.push({ setKey: sk, slotKey: SLOT[f.equipType], level: Math.max(0, (e.reliquary.level || 1) - 1), rarity: f.rankLevel || 5,
          mainStatKey: main, location: goodKey, lock: false,
          substats: (f.reliquarySubstats || []).filter((s) => STAT[s.appendPropId]).map((s) => ({ key: STAT[s.appendPropId], value: s.statValue })) });
      }
    });
  });
  if (!good.characters.length) throw new Error(`None of the showcased characters are in the simulator yet (${skipped.join(', ')}).`);
  return { good, nickname: info.nickname || '', uid: data.uid, shown: list.length, skipped, gaps: [...new Set(gaps)], ttl: data.ttl || 0 };
}
