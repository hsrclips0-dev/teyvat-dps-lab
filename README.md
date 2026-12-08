# Teyvat DPS Lab

A Genshin Impact team builder and DPS calculator. It runs [gcsim](https://github.com/genshinsim/gcsim), the community's open-source combat simulator, compiled to WebAssembly, entirely in your browser. There's no server and no account, and your builds never leave your device.

**Live site:** https://hsrclips0-dev.github.io/teyvat-dps-lab/

## What it does

### Community teams
1. **Pick a character.** You see every team submitted for them to the [KQM gcsim database](https://db.kqm.gg), ranked by DPS. You can filter by teammate or show single-target teams only.
2. **Open a team in the lab.** Change any member's level, constellation, talents, weapon, refinement, artifact sets, main stats and substat rolls. With a scan loaded, **Use my builds** swaps in your own characters.
3. **Simulate.** It plays the fight hundreds of times across your CPU cores, which takes a few seconds, and shows:
   - team DPS with its spread, compared with the submitted result
   - each member's damage share and DPS by element
   - a hit-by-hit breakdown of one representative run: base damage, DMG bonus, crit, DEF and RES multipliers, reaction
   - the rotation as a timeline, and written out as an opener plus the loop to repeat ("Fischl: E N1 → Mona: Q N1 → …"). It also checks whether the community has a higher-scoring rotation for the same four characters.
   - damage per source, plus warnings about waiting on energy, cooldowns or swaps
   - pin-and-compare between builds, and the generated gcsim config, which you can edit as raw text
4. **Share it.** The 🔗 Share button copies a link to the exact team: builds, rotation and enemy settings, plus your DPS if you simulated it. An unchanged community team gets a short `#/lab/<id>` link. Anything else is packed into the link itself (`#/s/<code>`, deflate-compressed), so nothing is uploaded. Whoever opens it can simulate it and see how their result compares with yours.

### Build a team
Pick any four characters and choose a main DPS. Each character gets the build from their best community team. If the community has already tested that exact team, the page links to its best rotation. If not, it writes a simple automatic rotation, labelled as such, that you can simulate and edit.

### Your account (optional)
Importing is optional; everything above works without it. An import copies your characters, with their levels, weapons and artifacts, into the site in one step. There are two ways:

- **Quick: your UID.** Type your UID and the site reads the up-to-12 characters in your in-game Character Showcase from [Enka.network](https://enka.network). "Show Character Details" must be on. Nothing to install, but only showcased characters are included.
- **Whole account: an Irminsul scan.** Export with [Irminsul](https://github.com/konkers/irminsul) (GOOD format, the one Genshin Optimizer uses) and drop the file on the page. The site has a step-by-step guide at `#/guide`.

Then:

1. **Import** with either option above.
2. **Analyse.** The site finds community teams you can put together and simulates each one with your real builds. The most promising ones also get a fully-built run and an AoE run (3 enemies). This takes about a minute.
3. **Get your teams,** ranked by goal: best overall, low investment, Spiral Abyss pairs, single target, AoE, easiest to play, and best use of your built characters. Each team explains roles, the reaction it relies on, energy problems, the rotation, which upgrades add the most DPS, and swaps from your roster. A "What I'd build next" card picks the upgrade with the best return.

No scan yet? **Try a demo account** on the home page: a made-up 26-character account with a pre-computed analysis (`data/`, regenerate with `node tools/make-demo.mjs`). Imports are stored in your browser's localStorage only. An Irminsul file never leaves the browser. A UID import fetches the public showcase through a small relay (see below).

If a showcase is too small for any complete community team, the page lists teams that are one character away and offers to build a team from the showcased characters.

### Beta characters (Version 7.3)
**Tsaritsa**, **Danica** and the **Epochal Advent** artifact set are included ahead of official gcsim support. Their kits come from 7.3 beta leak numbers (V5) and their base stats are estimated, so all results for them are provisional. Some mechanics aren't modelled, including Tsaritsa's sealing and Danica's on-field mode. Their character pages offer suggested teams instead of community submissions.

## Run it locally

Browsers can't load WebAssembly or workers from `file://`, so serve the folder over HTTP:

```
python -m http.server 8790
```

Then open http://localhost:8790. Any static host works (this repo deploys to GitHub Pages). Serve `.wasm` as `application/wasm` and enable gzip or brotli: the engine is about 45 MB uncompressed and about 8 MB gzipped.

## Layout

| Path | What |
| --- | --- |
| `index.html`, `css/app.css` | Page shell and styles (dark and light themes) |
| `js/app.js` | Router, home page with the quick tutorial, character pages, about page |
| `js/team.js` | Build a team: picker, community builds, automatic rotation, suggested beta teams |
| `js/lab.js` | Team lab: build editor, simulation, results tabs, written rotation |
| `js/build.js` | Parses a gcsim config into an editable model and writes it back (only edited lines change) |
| `js/scan.js` | Reads a GOOD scan into a roster (builds, investment score) |
| `js/enka.js` | UID import: fetches an Enka.network profile through the relay and converts it to a GOOD scan |
| `js/share.js` | Share links: packs a team into a compressed URL and unpacks it |
| `js/advisor.js` | Account analysis: candidate teams, simulations, roles, reactions, buffs, energy, upgrade gains |
| `js/account.js` | My account page: roster, rankings by goal, team explanations |
| `js/guide.js` | Irminsul guide |
| `js/db.js` | KQM database API client |
| `js/ui.js` | Shared helpers: icons, number formatting, storage |
| `js/game-data.js` | Names, elements, weapon types, rarities (generated, don't edit) |
| `js/beta.js` | Names and icons of the beta characters, added on top of `game-data.js` |
| `js/engine.js`, `engine/worker.js` | Worker pool around `engine/gcsim.wasm` |
| `engine/gcsim-beta.patch` | Source of the local gcsim changes (beta characters), see below |
| `data/` | Demo account and analysis, talent material costs, `enka-map.json` (Enka IDs to gcsim keys) |
| `relay/` | Cloudflare Worker that relays UID lookups to Enka.network (Enka sends no CORS headers). Deploy steps in `relay/README.md` |
| `tools/stamp.js` | Writes content hashes into `index.html` so visitors never mix old and new files. Run it before every commit |
| `tools/build-data.js` | Regenerates `game-data.js` and icons from a gcsim checkout and a folder of game icons |
| `tools/build-enka-map.js` | Regenerates `data/enka-map.json` from a gcsim checkout and Enka's public avatar list. Run it when new characters, weapons or sets are added |
| `tools/build-mats.mjs` | Regenerates `data/talent-mats.json` and material icons from talent data exported from gi.yatta.moe |
| `tools/make-demo.mjs` | Regenerates the demo account's analysis |

## Updating gcsim

The engine is gcsim commit `cc504297` (see `engine/GCSIM_VERSION.txt`) with `engine/gcsim-beta.patch` applied. To rebuild it:

```
git clone https://github.com/genshinsim/gcsim && cd gcsim
git checkout cc504297
git apply <this repo>/engine/gcsim-beta.patch
cd cmd/wasm
GOOS=js GOARCH=wasm go build -trimpath -o main.wasm .
```

(In PowerShell, set the variables with `$env:GOOS="js"; $env:GOARCH="wasm"` first.) Copy `main.wasm` to `engine/gcsim.wasm`, and copy `wasm_exec.js` from the same Go version (`$(go env GOROOT)/lib/wasm/`) to `engine/`. For newly added characters, run `node tools/build-data.js <gcsim> <icons>`.

When gcsim ships official versions of the beta characters, update to that commit without the patch, delete `js/beta.js` and its import in `js/app.js`, and regenerate `game-data.js`.

## Licence

AGPL-3.0, because the site bundles gcsim, which is AGPL-3.0 (versions up to v2.47.2 were MIT). Anyone who uses the site must be able to get its complete source, which is this repository, including the local gcsim changes in `engine/gcsim-beta.patch`.

Genshin Impact names and art belong to HoYoverse. This is an unofficial fan tool. Team configs belong to their submitters on the KQM database.
