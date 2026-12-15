/* Headless balance simulation: AI vs AI. Usage: node sim/simulate.js [games] [players] [levels csv] */
require("../js/cards.js"); require("../js/engine.js"); require("../js/ai.js");
const BG = globalThis.BG, E = BG.E, AI = BG.AI;
if (process.env.CASH) BG.WIN_CASH = +process.env.CASH;
if (process.env.SHARK) Object.assign(AI.LEVELS.shark, JSON.parse(process.env.SHARK));
const N = +process.argv[2] || 200, NP = +process.argv[3] || 4;
const levels = (process.argv[4] || "normal").split(",");
let r = 12345; AI.rand = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);

function play(seed) {
  const styles = process.env.STYLES ? process.env.STYLES.split(",") : process.env.RANDSTYLE ? AI.pickStyles(NP, AI.rand) : [];
  const players = Array.from({ length: NP }, (_, i) => ({ name: "P" + i, ai: true, level: levels[i % levels.length], style: styles[i] || null }));
  const s = E.newGame({ seed, players });
  let guard = 0;
  while (s.winner == null && guard++ < 20000) {
    const pid = s.prompt ? s.prompt.player : s.turn;
    const m = s.prompt ? AI.respond(s, pid) : AI.move(s, pid);
    const res = E.apply(s, pid, m);
    if (!res.ok) { // fall back to ending the turn so a bad move can't loop
      if (!s.prompt) E.apply(s, pid, { type: "end" }); else { console.error("bad prompt answer", res, s.prompt); break; }
    }
    s.events.length = 0;
    s.players.forEach((p) => { if (p.fc == null && E.cashTotal(p) >= BG.WIN_CASH) p.fc = s.turnCount; if (p.fd == null && E.devCount(p) >= 3) p.fd = s.turnCount; });
  }
  return s;
}
const t0 = Date.now();
const res = { wins: Array(NP).fill(0), turns: [], rounds: [], timeouts: 0, winCash: [], winDev: [], bought: 0, rent: 0, acts: {}, bk: {}, blocked: 0, cashLast: 0, devLast: 0 };
for (let g = 0; g < N; g++) {
  const s = play(1000 + g);
  if (s.winner == null) { res.stuck = (res.stuck || 0) + 1; continue; }
  res.wins[s.winner]++; { const k = s.players[s.winner].style || "none"; res.sw = res.sw || {}; res.sw[k] = (res.sw[k] || 0) + 1; } res.sp = res.sp || {}; s.players.forEach((p) => { const k = p.style || "none"; res.sp[k] = (res.sp[k] || 0) + 1; }); res.turns.push(s.turnCount); res.rounds.push(s.round);
  if (s.timeout) res.timeouts++;
  const w = s.players[s.winner]; res.winCash.push(E.cashTotal(w)); res.winDev.push(E.devCount(w));
   { const w = s.players[s.winner]; if ((w.fc||0) >= (w.fd||0)) res.cashLast++; else res.devLast++; } for (const k in s.stats.acts) (res.acts[k] = (res.acts[k]||0) + s.stats.acts[k]); for (const k in s.stats.banked) (res.bk[k] = (res.bk[k]||0) + s.stats.banked[k]); res.blocked += s.stats.blocked; res.rent += s.stats.rentPaid;
}
const q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(p * (b.length - 1))]; };
console.log(`${N} games, ${NP} players, levels ${levels.join("/")}, ${((Date.now() - t0) / N).toFixed(0)} ms/game`);
console.log("wins by seat:", res.wins.map((w) => (100 * w / N).toFixed(1) + "%").join("  "));
console.log("rounds  p10/median/p90:", q(res.rounds, .1), q(res.rounds, .5), q(res.rounds, .9), " timeouts:", res.timeouts, " stuck:", res.stuck || 0);
console.log("winner bank median:", q(res.winCash, .5), " paid/game: £" + (res.rent / N).toFixed(0) + "m");
console.log("per game played/banked:", Object.keys(BG.ACTIONS).map((k) => k + " " + ((res.acts[k]||0)/N).toFixed(1) + "/" + ((res.bk[k]||0)/N).toFixed(1)).join(", "), " blocks:", (res.blocked/N).toFixed(1));
console.log("winner's last condition met: cash " + (100*res.cashLast/N).toFixed(0) + "%, developments " + (100*res.devLast/N).toFixed(0) + "%");
if (res.sp && Object.keys(res.sp).length > 1) console.log("win rate by style (fair share " + (100 / NP).toFixed(0) + "%):", Object.keys(res.sp).sort((a, b) => (res.sw[b] || 0) / res.sp[b] - (res.sw[a] || 0) / res.sp[a]).map((k) => k + " " + (100 * (res.sw[k] || 0) / res.sp[k]).toFixed(0) + "% (" + res.sp[k] + ")").join(", "));
