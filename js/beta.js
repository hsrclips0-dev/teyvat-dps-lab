/* Version 7.3 beta content, added before official gcsim support.
   The simulator build in engine/ carries local kits for these, written from beta leak numbers (V5),
   so results are provisional. Delete this file (and its import in app.js) once gcsim ships them
   and game-data.js is regenerated. */
import { GAME } from './game-data.js';

export const BETA_NOTE = 'Beta: kit from 7.3 beta leaks (V5), base stats estimated. Numbers may change at release.';

Object.assign(GAME.chars, {
  tsaritsa: { name: 'Tsaritsa', element: 'cryo', weapon: 'bow', rarity: 5, good: 'Anastasya', icon: true, beta: true },
  danica: { name: 'Danica', element: 'electro', weapon: 'claymore', rarity: 5, good: 'Danica', icon: true, beta: true },
});
Object.assign(GAME.sets, {
  epochaladvent: { name: 'Epochal Advent', good: 'EpochalAdvent', icon: false, beta: true },
});
