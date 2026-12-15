# BG27 Property Wars

A London property trading card game for one player against 1–3 AI opponents. It's inspired by fast "deal" card games,
with its own deck, rules and look. Win by owning **3 completed developments** and having **£20m in cash cards** banked at the same time.

- **Play:** open `index.html` through any static server (`python3 -m http.server`), or host the folder as-is.
- **Rules:** [RULES.md](RULES.md). In the game, How to play and the Card glossary (with screenshots) are at the top of the start screen and the menu.
- **Balance:** [BALANCE.md](BALANCE.md), from AI-vs-AI simulations (`node sim/simulate.js 400 4`).

## Hosting
It's a static site with no build step and no backend.
- **Live:** https://bg27-property-wars.fc27-fpl.workers.dev (a Cloudflare Worker serving these files; redeploy with `scripts/deploy_worker.sh`).
- **Cloudflare Pages:** connect this repo, with no build command and `/` as the output directory. Works with a private repo.
- **GitHub Pages:** Settings → Pages → deploy from `main` / root. A private repo needs a paid GitHub plan for Pages.

## Code
| File | What it does |
|---|---|
| `js/cards.js` | Groups, rents, action cards and the deck list |
| `js/engine.js` | Rules engine: pure state and moves, seeded RNG, no DOM |
| `js/ai.js` | AI opponents (Easy, Normal, Shark): one- or two-play look-ahead on cloned states, using only public information and card counting |
| `js/ui.js` | Interface: opponents row, play panel (the card just played, what it did, this turn's numbered plays, last turn's summary, Pause/Next), payment receipts, pause button and paused screen, stats page (game history in store "history"), danger warnings (`danger()`), cards-in-hand count on each opponent chip, opponent personalities (`AI.STYLES`, Opponents help tab), animations, pacing (Game speed in the menu), help, saves, stats and sound |
| `css/style.css` | Flat, minimal dark design: solid-colour cards and player colours; phone, tablet and desktop |
| `sw.js`, `manifest.webmanifest`, `img/icon/` | Offline copy (service worker, network first for pages and scripts), home screen app settings and icons. Bump `CACHE` in `sw.js` if you ever need old copies cleared |
| `sim/simulate.js` | Headless AI-vs-AI balance runs |
| `scripts/help_shots.cjs` | Rebuilds the help screenshots in `img/help/` (run after changing the look) |

Saves, stats and settings are kept in the browser's `localStorage` (`bg27.*`).
