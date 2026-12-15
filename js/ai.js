/* BG27 Property Wars: AI opponents. Greedy one-play look-ahead on cloned states, using only public
   information plus card counting (no peeking at hands or the draw pile). Attaches to globalThis.BG.AI */
(function (G) {
  const BG = G.BG, E = BG.E;
  const { GROUPS, CARDS } = BG;
  const C = (id) => CARDS[id];
  const AI = (BG.AI = {});

  const LEVELS = {
    easy:   { lam: 0.1, mu: 0, noise: 0.55, aware: false, wilds: false, depth: 1 },
    normal: { lam: 0.5,  mu: 0.05, noise: 0.06, aware: true, wilds: true, depth: 1 },
    shark:  { lam: 0.8,  mu: 0.15, noise: 0, aware: true, wilds: true, depth: 2, width: 10, threat: 1 },
  };
  const W0 = { dev: 40, cash: 32, mix: 30, inc: 0.9, part: 0.8, oth: 0.35 };

  // ---------- personalities ----------
  // Ten opponents, each with their own style on top of the difficulty level. A game never has two of the same style.
  // act: bonus for playing that action; rent: bonus for any rent card; bankAct / bankCash: bonus for banking;
  // place / newGroup: bonus for placing property (in a group they don't have yet); you / leader: bonus for aiming at
  // the human player / whoever is ahead; keepObj: extra value of holding a Planning Objection; block: readier to block
  // (lowers the bar); threat: extra weight on a rival close to winning; noise: extra randomness; w: evaluation weights.
  const STYLES = {
    raider:    { name: "Ava",   title: "The Raider",    desc: "Takes properties whenever she can.", act: { gazump: 4, swap: 3.5, compulsory: 5 }, bankAct: -0.5 },
    banker:    { name: "Kofi",  title: "The Banker",    desc: "Banks cash early and races to £20m.", w: { cash: 42, dev: 36 }, bankCash: 1.2, bankAct: 0.3 },
    builder:   { name: "Priya", title: "The Builder",   desc: "Completes developments and upgrades them.", w: { dev: 50, cash: 26, part: 1.1 }, act: { approval: 5, penthouse: 5, gazump: -2, swap: -2, compulsory: -2, debt: -1.5 }, place: 1.5 },
    landlord:  { name: "Leo",   title: "The Landlord",  desc: "Charges rent at every chance, often doubled.", w: { inc: 1.4 }, rent: 4, act: { review: 3, gazump: -1.5, swap: -1.5 }, bankAct: -1 },
    guardian:  { name: "Mei",   title: "The Guardian",  desc: "Plays safe: keeps Planning Objections and blocks often.", keepObj: 4, block: 3, bankCash: 0.4, act: { gazump: -2.5, swap: -2.5, compulsory: -2, debt: -2.5, service: -1.5 }, w: { oth: 0.6 } },
    hustler:   { name: "Tom",   title: "The Hustler",   desc: "Sends Bailiff Notices and Service Charges.", act: { debt: 6, service: 5, gazump: -1.5, swap: -1.5 }, bankAct: -1 },
    hunter:    { name: "Zara",  title: "The Hunter",    desc: "Goes after whoever is winning.", threat: 1.5, leader: 5 },
    gambler:   { name: "Sam",   title: "The Gambler",   desc: "Takes risks and draws extra cards.", act: { loan: 4 }, noise: 0.08, bankCash: -0.3 },
    collector: { name: "Nia",   title: "The Collector", desc: "Starts lots of groups and plays wildcards cleverly.", w: { part: 1.0 }, newGroup: 1.0 },
    rival:     { name: "Omar",  title: "The Rival",     desc: "Has it in for you: aims most attacks at you.", you: 5 },
  };
  AI.STYLES = STYLES;
  const ST = (p) => STYLES[p.style] || {};
  const WP = (p) => Object.assign({}, (LEVELS[p.level] || LEVELS.normal).w || W0, ST(p).w || {});
  // Choose n different personalities. rand() is the game's own random source, so a Daily deal gets the same line-up.
  AI.pickStyles = function (n, rand = Math.random) {
    const keys = Object.keys(STYLES);
    for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    return keys.slice(0, n);
  };
  // How much a move suits this player's style.
  function styleBonus(s, pid, m) {
    const p = s.players[pid], st = ST(p);
    if (!p.style) return 0;
    const c = C(m.card);
    let b = 0;
    if (m.type === "action") {
      b += (st.act && st.act[c.act]) || 0;
      if (BG.ACTIONS[c.act].rent) b += st.rent || 0;
      if (m.review != null) b += (st.act && st.act.review) || 0;
      if (m.target != null) {
        const t = s.players[m.target];
        if (st.you && !t.ai) b += st.you;
        if (st.leader) {
          const lead = (q) => E.devCount(q) * 8 + Math.min(E.cashTotal(q), BG.WIN_CASH) * 0.5;
          const top = Math.max(...s.players.filter((q) => q.id !== pid).map(lead));
          if (lead(t) >= top) b += st.leader;
        }
      }
    } else if (m.type === "bank") b += c.kind === "money" ? st.bankCash || 0 : st.bankAct || 0;
    else if (m.type === "place") {
      b += st.place || 0;
      if (st.newGroup && !p.sets.some((x) => x.group === m.group)) b += st.newGroup;
    }
    return b;
  }
  AI.LEVELS = LEVELS;
  AI.rand = Math.random;
  let movedKey = null, moved = new Set();

  // ---------- evaluation ----------
  function evalP(s, p, withHand) {
    if (E.hasWon(p)) return 10000;
    const bank = E.cashTotal(p), other = E.bankTotal(p) - bank;
    const best = {};
    let income = 0;
    p.sets.forEach((set) => {
      const g = GROUPS[set.group];
      const comp = E.isComplete(set);
      const real = set.cards.filter((id) => !C(id).any).length;
      const f = comp ? 1 : Math.min(0.95, set.cards.length / g.size) * (real ? 1 : 0.5);
      best[set.group] = Math.max(best[set.group] || 0, f);
      income += E.rentOf(set) * (comp ? 1 : 0.35);
    });
    const fr = Object.values(best);
    const complete = fr.filter((f) => f === 1).length;
    const partial = fr.filter((f) => f < 1).sort((a, b) => b - a);
    const need = Math.max(0, BG.WIN_SETS - complete);
    const W = WP(p);
    const devProg = Math.min(complete, 3) + partial.slice(0, need).reduce((t, f) => t + f * f * W.part, 0);
    const devF = devProg / 3, cashF = Math.min(bank, BG.WIN_CASH) / BG.WIN_CASH;
    // banked action cards don't count for the goal but still shield cash from debts
    let sc = W.dev * devF + W.cash * cashF + W.mix * devF * cashF + W.inc * income + (W.oth != null ? W.oth : 0.35) * Math.min(other, 15) + Math.max(0, complete - 3) * 4 + 0.05 * Math.max(0, bank - 20);
    if (complete >= 3) sc += 15 * cashF;
    if (bank >= BG.WIN_CASH) sc += 15 * devF;
    if (withHand) sc += p.hand.reduce((t, id) => t + handVal(s, p, id), 0);
    return sc;
  }
  function handVal(s, p, id) {
    const c = C(id);
    if (c.kind === "money") return 0.25 * c.value;
    if (c.kind === "prop") return 1.5;
    if (c.kind === "wild") return 1.2;
    switch (c.act) {
      case "objection": return 4.5 + (ST(p).keepObj || 0);
      case "compulsory": return s.players.some((o) => o.id !== p.id && o.sets.some(E.isComplete)) ? 3.5 : 2.5;
      case "approval": case "penthouse": return 1.5;
      default: return 1 + 0.15 * c.value;
    }
  }
  function evalFor(s, pid) {
    const L = LEVELS[s.players[pid].level] || LEVELS.normal;
    const me = evalP(s, s.players[pid], true);
    if (me >= 10000) return 1e6;
    // Shark weighs a rival close to winning much more heavily (attack the leader, deny the last piece).
    const opp = s.players.filter((o) => o.id !== pid).map((o) => {
      let v = evalP(s, o, false);
      const th = (L.threat || 0) + (ST(s.players[pid]).threat || 0);
      if (th) { const d = E.devCount(o), cash = Math.min(E.cashTotal(o), BG.WIN_CASH) / BG.WIN_CASH; v += th * (d >= 2 ? 12 * cash + (d >= 3 ? 18 : 0) : 0); }
      return v;
    });
    if (opp.some((v) => v >= 10000)) return -1e6;
    const mx = Math.max(...opp), mean = opp.reduce((a, b) => a + b, 0) / opp.length;
    return me - L.lam * mx - L.mu * mean;
  }
  AI.evalFor = evalFor;

  // ---------- quick heuristics for payments and discards ----------
  function importance(p, id) {
    const set = E.setOf(p, id);
    const g = GROUPS[set.group];
    if (E.isComplete(set)) return 50 + E.rentOf(set) + (set.cards.length > g.size ? -40 : 0);
    return (set.cards.length / g.size) * 10 + C(id).value * 0.5 + (C(id).kind === "wild" ? 1 : 0);
  }
  function choosePay(s, pid, remaining) {
    const p = s.players[pid];
    const payable = E.tableCards(p).filter((id) => C(id).value > 0).sort((a, b) => importance(p, a) - importance(p, b));
    const out = []; let tot = 0;
    for (const id of payable) { if (tot >= remaining) break; out.push(id); tot += C(id).value; }
    // drop any card we no longer need (overpay trim, keep most important)
    for (let i = out.length - 1; i >= 0; i--) { const v = C(out[i]).value; if (tot - v >= remaining) { tot -= v; out.splice(i, 1); } }
    return out;
  }
  function chooseDiscard(s, pid, n) {
    const p = s.players[pid];
    return p.hand.slice().sort((a, b) => handVal(s, p, a) - handVal(s, p, b)).slice(0, n);
  }

  // Resolve prompts inside a look-ahead clone without peeking: nobody objects, payers use the heuristic.
  function settle(c) {
    for (let i = 0; i < 60 && c.prompt && c.winner == null; i++) {
      const pr = c.prompt;
      if (pr.kind === "object") E.apply(c, pr.player, { type: "object", yes: false });
      else if (pr.kind === "pay") E.apply(c, pr.player, { type: "payProps", cards: choosePay(c, pr.player, pr.remaining) });
      else if (pr.kind === "discard") E.apply(c, pr.player, { type: "discard", cards: chooseDiscard(c, pr.player, pr.n) });
    }
    return c;
  }
  // The AI thinks ahead on a copy of the game in which everything it can't see is scrambled: the draw pile and the
  // other players' hands are pooled, shuffled and dealt back in the same numbers. So no look-ahead can use a card it
  // hasn't seen; it only knows how many cards each opponent holds and which cards are already out in the open.
  const simClone = (s, pid) => {
    const c = E.clone(s); c.sim = true; c.log = []; c.events = [];
    if (pid == null) return c;
    const others = c.players.filter((p) => p.id !== pid);
    const pool = c.deck.concat(...others.map((p) => p.hand));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(AI.rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    others.forEach((p) => { p.hand = pool.splice(0, p.hand.length); });
    c.deck = pool;
    c.rng = (AI.rand() * 2 ** 32) >>> 0;
    return c;
  };

  // Chance a target is holding a Planning Objection, from cards we can't see.
  function pObj(s, pid, t) {
    const all = BG.ACTIONS.objection.n;
    const seen = s.discard.filter((id) => C(id).act === "objection").length +
      s.players.reduce((n, p) => n + p.bank.filter((id) => C(id).act === "objection").length, 0) +
      s.players[pid].hand.filter((id) => C(id).act === "objection").length;
    const k = Math.max(0, all - seen);
    const unseen = s.deck.length + s.players.filter((p) => p.id !== pid).reduce((n, p) => n + p.hand.length, 0);
    if (!k || !unseen) return 0;
    const h = s.players[t].hand.length;
    return 1 - Math.pow(1 - k / unseen, h);
  }

  // ---------- candidate moves ----------
  function candidates(s, pid) {
    const p = s.players[pid], L = LEVELS[p.level] || LEVELS.normal;
    const out = [];
    const opps = E.opponents(s, pid);
    const playsLeft = BG.PLAYS - s.plays;
    p.hand.forEach((id) => {
      const c = C(id);
      if (c.kind === "money") out.push({ type: "bank", card: id });
      else if (c.kind === "prop") out.push({ type: "place", card: id, group: c.group });
      else if (c.kind === "wild") {
        c.groups.forEach((g) => {
          if (c.any && !p.sets.some((x) => x.group === g && !E.isComplete(x))) return;
          out.push({ type: "place", card: id, group: g });
        });
      } else {
        if (c.value > 0) out.push({ type: "bank", card: id });
        if (!E.actionPlayable(s, pid, c.act)) return;
        const review = playsLeft >= 2 ? p.hand.find((x) => C(x).act === "review") : undefined;
        switch (c.act) {
          case "loan": case "service": out.push({ type: "action", card: id }); break;
          case "approval": case "penthouse":
            p.sets.filter((x) => E.buildable(x) && (c.act === "approval" ? x.approval == null : x.approval != null && x.penthouse == null))
              .forEach((x) => out.push({ type: "action", card: id, sid: x.sid }));
            break;
          case "debt": opps.forEach((t) => out.push({ type: "action", card: id, target: t })); break;
          case "gazump":
            opps.forEach((t) => E.stealable(s.players[t]).forEach((pr) => out.push({ type: "action", card: id, target: t, prop: pr })));
            break;
          case "swap": {
            const mine = E.stealable(p).sort((a, b) => importance(p, a) - importance(p, b)).slice(0, 3);
            opps.forEach((t) => E.stealable(s.players[t]).slice(0, 8).forEach((pr) =>
              mine.forEach((m) => out.push({ type: "action", card: id, target: t, prop: pr, mine: m }))));
            break;
          }
          case "compulsory":
            opps.forEach((t) => s.players[t].sets.filter(E.isComplete).forEach((x) => out.push({ type: "action", card: id, target: t, sid: x.sid })));
            break;
          default:
            if (BG.ACTIONS[c.act].rent === "all") {
              E.rentGroups(s, pid, c.act).forEach((r) => {
                out.push({ type: "action", card: id, group: r.group });
                if (review != null) out.push({ type: "action", card: id, group: r.group, review });
              });
            } else if (BG.ACTIONS[c.act].rent === "one") {
              const rg = E.rentGroups(s, pid, c.act).sort((a, b) => b.rent - a.rent)[0];
              opps.forEach((t) => {
                out.push({ type: "action", card: id, group: rg.group, target: t });
                if (review != null) out.push({ type: "action", card: id, group: rg.group, target: t, review });
              });
            }
        }
      }
    });
    if (L.wilds) p.sets.forEach((set) => set.cards.forEach((id) => {
      const c = C(id);
      if (c.kind === "wild" && !E.isComplete(set))
        c.groups.forEach((g) => { if (g !== set.group && p.sets.some((x) => x.group === g && !E.isComplete(x))) out.push({ type: "moveWild", card: id, group: g }); });
    }));
    return out;
  }

  function valueOf(s, pid, m, base) {
    const p = s.players[pid], L = LEVELS[p.level] || LEVELS.normal;
    const c = simClone(s, pid);
    if (m.type === "action" && C(m.card).act === "loan") {
      // Drawing is hidden information: value it as two average cards rather than peeking at the pile.
      return base - handVal(s, p, m.card) + 2 * 2.2;
    }
    const r = E.apply(c, pid, m);
    if (!r.ok) return -Infinity;
    settle(c);
    let v = evalFor(c, pid) + styleBonus(s, pid, m);
    if (m.type === "action" && m.target != null || (m.type === "action" && (C(m.card).act === "service" || BG.ACTIONS[C(m.card).act].rent === "all"))) {
      if (L.aware) {
        const ts = m.target != null ? [m.target] : E.opponents(s, pid);
        const pb = ts.reduce((t, x) => t + pObj(s, pid, x), 0) / ts.length;
        const blocked = base - handVal(s, p, m.card) - (m.review != null ? handVal(s, p, m.review) : 0);
        v = blocked + (v - blocked) * (1 - pb);
      }
    }
    return v;
  }

  // ---------- public API ----------
  AI.move = function (s, pid) {
    if (!E.canAct(s, pid)) return { type: "end" };
    const p = s.players[pid], L = LEVELS[p.level] || LEVELS.normal;
    const base = evalFor(s, pid);
    let endV = base;
    const extra = p.hand.length - BG.HAND_LIMIT;
    if (extra > 0) endV -= p.hand.map((id) => handVal(s, p, id)).sort((a, b) => a - b).slice(0, extra).reduce((a, b) => a + b, 0);
    // Free wildcard moves: each wildcard at most once per turn, so the AI can't shuffle one back and forth forever.
    const key = s.seed + ":" + s.turnCount;
    if (movedKey !== key) { movedKey = key; moved = new Set(); }
    const scored = candidates(s, pid).filter((m) => m.type !== "moveWild" || !moved.has(m.card)).map((m) => ({ m, v: valueOf(s, pid, m, base) - (m.type === "moveWild" ? 0.5 : 0) }))
      .filter((x) => x.v > -Infinity).sort((a, b) => b.v - a.v);
    if (!scored.length) return { type: "end" };
    if (L.depth > 1 && s.plays < BG.PLAYS - 1) {
      scored.slice(0, L.width || 6).forEach((x) => {
        if (x.m.type === "action" && C(x.m.card).act === "loan") return;
        const c = simClone(s, pid);
        if (!E.apply(c, pid, x.m).ok) return;
        settle(c);
        if (c.winner != null || c.turn !== pid) return;
        const b2 = evalFor(c, pid);
        let best2 = b2;
        candidates(c, pid).forEach((m2) => { const v2 = valueOf(c, pid, m2, b2); if (v2 > best2) best2 = v2; });
        x.v2 = x.v + 0.6 * (best2 - x.v);
      });
      scored.forEach((x) => { if (x.v2 == null) x.v2 = x.v; });
      scored.sort((a, b) => b.v2 - a.v2);
    }
    let pick = scored[0];
    const noise = (L.noise || 0) + (ST(p).noise || 0);
    if (noise && AI.rand() < noise) pick = scored[Math.floor(AI.rand() * Math.min(4, scored.length))];
    if (pick.v <= endV + 0.01) return { type: "end" };
    if (pick.m.type === "moveWild") moved.add(pick.m.card);
    return pick.m;
  };

  AI.respond = function (s, pid) {
    const pr = s.prompt;
    if (pr.kind === "pay") return { type: "payProps", cards: choosePay(s, pid, pr.remaining) };
    if (pr.kind === "discard") return { type: "discard", cards: chooseDiscard(s, pid, pr.n) };
    if (pr.kind === "object") {
      const L = LEVELS[s.players[pid].level] || LEVELS.normal;
      const a = simClone(s, pid), b = simClone(a);
      E.apply(a, pid, { type: "object", yes: true }); settle(a);
      E.apply(b, pid, { type: "object", yes: false }); settle(b);
      let yes = evalFor(a, pid) > evalFor(b, pid) + (L === LEVELS.easy ? 3 : 0.5) - (ST(s.players[pid]).block || 0);
      if (L === LEVELS.easy && AI.rand() < 0.25) yes = !yes;
      return { type: "object", yes };
    }
    return { type: "end" };
  };

  AI.choosePay = choosePay;
  AI.chooseDiscard = chooseDiscard;
  AI.handVal = handVal;
})(typeof window !== "undefined" ? window : globalThis);
