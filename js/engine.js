/* BG27 Property Wars: rules engine. Pure state + moves, no DOM. Attaches to globalThis.BG.E */
(function (G) {
  const BG = G.BG;
  const { GROUPS, ACTIONS, CARDS } = BG;
  const E = (BG.E = {});

  // ---------- seeded RNG (state kept in s.rng so clones replay identically) ----------
  function rnd(s) {
    let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  E.seedFrom = (str) => { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

  // ---------- helpers ----------
  const C = (id) => CARDS[id];
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
  E.bankTotal = (p) => sum(p.bank, (id) => C(id).value);
  // Only cash cards count towards the £20m goal; banked action cards still pay debts and buy from the market.
  E.cashTotal = (p) => sum(p.bank, (id) => (C(id).kind === "money" ? C(id).value : 0));
  E.isComplete = (set) => {
    const g = GROUPS[set.group];
    return set.cards.length >= g.size && set.cards.some((id) => !C(id).any);
  };
  E.rentOf = (set) => {
    const g = GROUPS[set.group];
    const n = Math.min(set.cards.length, g.size);
    if (!n || set.cards.every((id) => C(id).any)) return 0;
    let r = g.rents[n - 1];
    if (E.isComplete(set)) r += (set.approval != null ? BG.APPROVAL_RENT : 0) + (set.penthouse != null ? BG.PENTHOUSE_RENT : 0);
    return r;
  };
  E.completeGroups = (p) => new Set(p.sets.filter(E.isComplete).map((s) => s.group));
  E.devCount = (p) => E.completeGroups(p).size;
  E.hasWon = (p) => E.devCount(p) >= BG.WIN_SETS && E.cashTotal(p) >= BG.WIN_CASH;
  E.tableCards = (p) => p.sets.flatMap((s) => s.cards);
  E.setOf = (p, cid) => p.sets.find((s) => s.cards.includes(cid));
  E.marketPrice = (s, idx) => Math.max(1, GROUPS[C(s.market[idx]).group].price - (s.discount || 0));
  E.cur = (s) => s.players[s.turn];
  E.clone = (s) => { const c = JSON.parse(JSON.stringify(s)); return c; };

  function log(s, text, pid) {
    if (s.sim) return;
    s.log.push({ t: text, p: pid == null ? -1 : pid, n: s.turnCount });
    if (s.log.length > 120) s.log.shift();
  }
  function ev(s, e) { if (!s.sim) s.events.push(e); }
  // One "play" event per card a player plays, for the interface's spotlight and recap.
  function played(s, pid, card, verb, detail, targets) { ev(s, { type: "play", p: pid, card, verb, detail, targets: targets || [] }); }
  E.name = (s, pid) => s.players[pid].name;

  // ---------- game setup ----------
  E.newGame = function (opts) {
    const s = {
      v: 2, seed: opts.seed >>> 0, rng: opts.seed >>> 0,
      players: opts.players.map((p, i) => ({ id: i, name: p.name, ai: !!p.ai, level: p.level || "normal", hand: [], bank: [], sets: [] })),
      deck: BG.DECK_IDS.slice(), discard: [], marketDeck: BG.MARKET_IDS.slice(), market: [],
      turn: 0, plays: 0, phase: "play", action: null, prompt: null, winner: null, timeout: false,
      turnCount: 0, round: 1, discount: 0, nextSid: 1, log: [], events: [], stats: { rentPaid: 0, bought: 0, acts: {}, banked: {}, blocked: 0 },
    };
    shuffle(s, s.deck); shuffle(s, s.marketDeck);
    for (let i = 0; i < BG.MARKET_SIZE; i++) s.market.push(s.marketDeck.shift());
    s.players.forEach((p) => draw(s, p, 5));
    s.turn = opts.first || 0;
    startTurn(s);
    return s;
  };

  function draw(s, p, n) {
    let got = 0;
    for (let i = 0; i < n; i++) {
      if (!s.deck.length) {
        if (!s.discard.length) break;
        s.deck = shuffle(s, s.discard); s.discard = [];
        log(s, "The discard pile was shuffled into a new draw pile.");
      }
      p.hand.push(s.deck.shift()); got++;
    }
    return got;
  }

  function startTurn(s) {
    const p = E.cur(s);
    s.plays = 0; s.discount = 0; s.phase = "play";
    s.turnCount++;
    // Opening turn of the game: the first player makes 2 plays, not 3 (offsets the first-move edge).
    if (s.turnCount === 1) s.plays = 1;
    const n = draw(s, p, p.hand.length === 0 ? 5 : 2);
    log(s, p.name + " drew " + n + " card" + (n === 1 ? "" : "s") + ".", p.id);
    ev(s, { type: "turn", p: p.id });
  }

  // ---------- table management ----------
  function addToTable(s, p, cid, group) {
    const g = GROUPS[group];
    let set = p.sets.find((x) => x.group === group && x.cards.length < g.size && !E.isComplete(x));
    if (!set) { set = { sid: s.nextSid++, group, cards: [], approval: null, penthouse: null }; p.sets.push(set); }
    set.cards.push(cid);
    return set;
  }
  // Remove one card from a player's table. Upgrades on a set that's no longer complete go to the bank.
  function removeFromTable(s, p, cid) {
    const set = E.setOf(p, cid);
    if (!set) return null;
    set.cards.splice(set.cards.indexOf(cid), 1);
    tidySet(s, p, set);
    return set.group;
  }
  function tidySet(s, p, set) {
    if (!E.isComplete(set)) {
      if (set.penthouse != null) { p.bank.push(set.penthouse); set.penthouse = null; }
      if (set.approval != null) { p.bank.push(set.approval); set.approval = null; }
    }
    if (!set.cards.length) p.sets.splice(p.sets.indexOf(set), 1);
  }

  // Smallest-overpay subset of bank cards covering amount (DP over sums). Returns card ids.
  const cashIn = (ids) => ids.reduce((n, id) => n + (C(id).kind === "money" ? C(id).value : 0), 0);
  function pickBank(bank, amount) {
    const best = new Map(); best.set(0, []);
    for (const id of bank) {
      const v = C(id).value;
      for (const [t, ids] of [...best.entries()]) {
        const nt = t + v;
        const cand = ids.concat(id), cur = best.get(nt);
        if (!cur || cashIn(cand) < cashIn(cur) || (cashIn(cand) === cashIn(cur) && cand.length < cur.length)) best.set(nt, cand);
      }
    }
    let pick = null, pv = Infinity;
    for (const [t, ids] of best) if (t >= amount && (t < pv || (t === pv && (cashIn(ids) < cashIn(pick) || (cashIn(ids) === cashIn(pick) && ids.length < pick.length))))) { pv = t; pick = ids; }
    return pick || bank.slice();
  }
  E.pickBank = pickBank;

  // ---------- payments ----------
  // Pay from bank first. Only if the bank can't cover the debt does the payer hand over properties (their choice).
  // Returns true if settled, false if waiting on a property choice prompt.
  function collect(s, from, to, amount, bankOnly) {
    const P = s.players[from], R = s.players[to];
    const bt = E.bankTotal(P);
    if (amount <= 0) return true;
    let paid = 0;
    if (bt >= amount) {
      const ids = pickBank(P.bank, amount);
      ids.forEach((id) => { P.bank.splice(P.bank.indexOf(id), 1); R.bank.push(id); paid += C(id).value; });
      log(s, P.name + " paid " + R.name + " £" + paid + "m.", from);
      ev(s, { type: "pay", from, to, amt: paid });
      s.stats.rentPaid += paid;
      return true;
    }
    P.bank.forEach((id) => R.bank.push(id)); paid = bt; P.bank = [];
    if (paid) { ev(s, { type: "pay", from, to, amt: paid }); s.stats.rentPaid += paid; }
    const remaining = amount - bt;
    const payable = E.tableCards(P).filter((id) => C(id).value > 0);
    if (bankOnly || !payable.length) {
      log(s, P.name + " paid " + R.name + " £" + paid + "m" + (paid < amount ? " (all they had)" : "") + ".", from);
      return true;
    }
    if (sum(payable, (id) => C(id).value) <= remaining) {
      payable.forEach((id) => giveProp(s, P, R, id));
      log(s, P.name + " paid £" + paid + "m and every property: " + payable.map((id) => C(id).name).join(", ") + ".", from);
      return true;
    }
    s.prompt = { kind: "pay", player: from, to, remaining, paidCash: paid };
    return false;
  }
  function giveProp(s, P, R, id) {
    const set = E.setOf(P, id);
    const group = set.group;
    removeFromTable(s, P, id);
    addToTable(s, R, id, group);
    ev(s, { type: "prop", from: P.id, to: R.id, card: id });
  }

  // ---------- validation helpers used by UI and AI ----------
  E.canAct = (s, pid) => !s.winner && !s.prompt && !s.action && s.phase === "play" && s.turn === pid && s.plays < BG.PLAYS;
  E.stealable = (p) => p.sets.filter((x) => !E.isComplete(x)).flatMap((x) => x.cards);
  E.rentGroups = (s, pid, act) => {
    const band = ACTIONS[act].band;
    const p = s.players[pid];
    const out = [];
    band.forEach((g) => {
      const sets = p.sets.filter((x) => x.group === g);
      if (sets.length) { const r = Math.max(...sets.map(E.rentOf)); if (r > 0) out.push({ group: g, rent: r }); }
    });
    return out;
  };
  E.opponents = (s, pid) => s.players.filter((p) => p.id !== pid).map((p) => p.id);

  // Is this action playable right now (ignoring play count)? Used to grey out options.
  E.actionPlayable = function (s, pid, act) {
    const p = s.players[pid];
    const opps = E.opponents(s, pid).map((i) => s.players[i]);
    switch (act) {
      case "objection": case "review": return false;
      case "gazump": return opps.some((o) => E.stealable(o).length);
      case "swap": return E.stealable(p).length > 0 && opps.some((o) => E.stealable(o).length);
      case "compulsory": return opps.some((o) => o.sets.some(E.isComplete));
      case "rentOuter": case "rentInner": case "rentOne": return E.rentGroups(s, pid, act).length > 0;
      case "approval": return p.sets.some((x) => E.isComplete(x) && x.approval == null);
      case "penthouse": return p.sets.some((x) => E.isComplete(x) && x.penthouse == null);
      case "crash": return s.market.length > 0 || s.marketDeck.length > 0;
      default: return true;
    }
  };

  // ---------- applying moves ----------
  // move types: bank, place, moveWild, action, buy, end, discard, object, payProps
  E.apply = function (s, pid, m) {
    if (s.winner) return err("Game over");
    const p = s.players[pid];
    if (s.prompt) {
      if (s.prompt.player !== pid) return err("Waiting for " + E.name(s, s.prompt.player));
      return answerPrompt(s, p, m);
    }
    if (s.turn !== pid) return err("Not your turn");
    if (m.type === "moveWild") return moveWild(s, p, m);
    if (m.type === "end") return endTurn(s, p);
    if (s.plays >= BG.PLAYS) return err("No plays left");
    const inHand = (id) => p.hand.includes(id);

    if (m.type === "buy") {
      const idx = m.idx; if (s.market[idx] == null) return err("Nothing there");
      const price = E.marketPrice(s, idx);
      if (E.bankTotal(p) < price) return err("Not enough in the bank");
      const ids = pickBank(p.bank, price);
      ids.forEach((id) => { p.bank.splice(p.bank.indexOf(id), 1); s.discard.push(id); });
      const cid = s.market.splice(idx, 1)[0];
      addToTable(s, p, cid, C(cid).group);
      s.plays++; s.stats.bought++;
      log(s, p.name + " bought " + C(cid).name + " (" + GROUPS[C(cid).group].name + ") for £" + price + "m.", pid);
      ev(s, { type: "buy", p: pid, card: cid });
      played(s, pid, cid, "Bought", "From the market for £" + price + "m");
      return done(s);
    }

    if (!inHand(m.card)) return err("Card not in hand");
    const c = C(m.card);
    if (m.type === "bank") {
      if (c.kind === "prop" || c.kind === "wild") return err("Properties can't be banked");
      takeFromHand(p, m.card); p.bank.push(m.card); s.plays++;
      if (c.kind === "action") s.stats.banked[c.act] = (s.stats.banked[c.act] || 0) + 1;
      log(s, p.name + " banked " + (c.kind === "money" ? c.name : c.name + " as £" + c.value + "m") + ".", pid);
      ev(s, { type: "bank", p: pid, card: m.card });
      played(s, pid, m.card, "Banked", c.kind === "money" ? "+£" + c.value + "m cash" : "As £" + c.value + "m (not cash)");
      return done(s);
    }
    if (m.type === "place") {
      if (c.kind === "prop") m.group = c.group;
      if (c.kind !== "prop" && c.kind !== "wild") return err("Not a property");
      if (c.kind === "wild" && !c.groups.includes(m.group)) return err("Wrong group");
      takeFromHand(p, m.card); addToTable(s, p, m.card, m.group); s.plays++;
      log(s, p.name + " placed " + c.name + " in " + GROUPS[m.group].name + ".", pid);
      ev(s, { type: "place", p: pid, card: m.card });
      { const set = E.setOf(p, m.card), g = GROUPS[m.group]; played(s, pid, m.card, "Placed", g.name + " · " + Math.min(set.cards.length, g.size) + "/" + g.size + (E.isComplete(set) ? " complete" : "")); }
      return done(s);
    }
    if (m.type === "action") return playAction(s, p, m);
    return err("Unknown move");
  };
  const err = (msg) => ({ ok: false, err: msg });
  function takeFromHand(p, id) { p.hand.splice(p.hand.indexOf(id), 1); }
  function done(s) { checkWin(s); return { ok: true }; }

  function moveWild(s, p, m) {
    if (s.prompt || s.action) return err("Finish the current action first");
    const c = C(m.card);
    const set = E.setOf(p, m.card);
    if (!set || c.kind !== "wild" || !c.groups.includes(m.group) || set.group === m.group) return err("Can't move that");
    set.cards.splice(set.cards.indexOf(m.card), 1);
    tidySet(s, p, set);
    addToTable(s, p, m.card, m.group);
    log(s, p.name + " moved a wildcard to " + GROUPS[m.group].name + ".", p.id);
    played(s, p.id, m.card, "Moved", "Wildcard to " + GROUPS[m.group].name);
    return done(s);
  }

  function playAction(s, p, m) {
    const c = C(m.card), act = c.act, pid = p.id;
    if (!E.actionPlayable(s, pid, act)) return err("Can't play that now");
    s.stats.acts[act] = (s.stats.acts[act] || 0) + 1;
    const A = { card: m.card, act, actor: pid, targets: [], ti: 0, obj: 0, stage: "ask", amount: 0, double: false };
    const opps = E.opponents(s, pid);
    const okTarget = (t) => opps.includes(t);
    switch (act) {
      case "loan":
        finishCard(s, p, m.card); s.plays++;
        draw(s, p, 2); log(s, p.name + " played Bridging Loan and drew 2.", pid);
        played(s, pid, m.card, "Played", "Drew 2 cards");
        return done(s);
      case "crash":
        finishCard(s, p, m.card); s.plays++; s.discount = 2;
        // all current listings go to the bottom of the market deck and new ones are revealed
        s.marketDeck.push(...s.market.splice(0));
        while (s.market.length < BG.MARKET_SIZE && s.marketDeck.length) s.market.push(s.marketDeck.shift());
        log(s, p.name + " played Market Crash: new listings, £2m off this turn.", pid);
        played(s, pid, m.card, "Played", "New market listings, £2m off this turn");
        return done(s);
      case "approval": case "penthouse": {
        const set = p.sets.find((x) => x.sid === m.sid);
        if (!set || !E.isComplete(set)) return err("Pick a completed development");
        if (act === "approval" && set.approval != null) return err("Already approved");
        if (act === "penthouse" && set.penthouse != null) return err("Already has a Penthouse");
        takeFromHand(p, m.card); set[act] = m.card; s.plays++;
        log(s, p.name + " added " + c.name + " to " + GROUPS[set.group].name + " (rent £" + E.rentOf(set) + "m).", pid);
        played(s, pid, m.card, "Played", "On " + GROUPS[set.group].name + ": rent now £" + E.rentOf(set) + "m");
        return done(s);
      }
      case "debt": case "tax": case "gazump": case "swap": case "compulsory": case "rentOne":
        if (!okTarget(m.target)) return err("Pick a player");
        A.targets = [m.target]; break;
      case "service": case "rentOuter": case "rentInner":
        A.targets = opps.slice(); break;
    }
    const T = m.target != null ? s.players[m.target] : null;
    if (act === "debt") A.amount = 5;
    if (act === "service") A.amount = 2;
    if (act === "tax") A.amount = 3;
    if (act === "gazump") {
      if (!E.stealable(T).includes(m.prop)) return err("Pick a property outside a completed development");
      A.prop = m.prop;
    }
    if (act === "swap") {
      if (!E.stealable(T).includes(m.prop) || !E.stealable(p).includes(m.mine)) return err("Pick two properties outside completed developments");
      A.prop = m.prop; A.mine = m.mine;
    }
    if (act === "compulsory") {
      const set = T.sets.find((x) => x.sid === m.sid);
      if (!set || !E.isComplete(set)) return err("Pick a completed development");
      A.sid = m.sid;
    }
    let cost = 1;
    if (act === "rentOuter" || act === "rentInner" || act === "rentOne") {
      const rg = E.rentGroups(s, pid, act).find((x) => x.group === m.group);
      if (!rg) return err("Pick one of your groups");
      A.group = m.group; A.amount = rg.rent;
      if (m.review != null) {
        if (!p.hand.includes(m.review) || C(m.review).act !== "review") return err("No Rent Review");
        A.amount *= 2; A.double = true; finishCard(s, p, m.review); s.stats.acts.review = (s.stats.acts.review || 0) + 1;
      }
    }
    finishCard(s, p, m.card); s.plays += cost;
    log(s, p.name + " played " + c.name + describe(s, A) + ".", pid);
    ev(s, { type: "action", p: pid, act, targets: A.targets });
    { const d = describe(s, A).replace(/^[\s:]+/, ""); played(s, pid, m.card, "Played", d.charAt(0).toUpperCase() + d.slice(1) + (A.double ? " (Rent Review)" : ""), A.targets); }
    s.action = A;
    step(s);
    return { ok: true };
  }
  function finishCard(s, p, id) { takeFromHand(p, id); s.discard.push(id); }

  function describe(s, A) {
    const tn = A.targets.length === 1 ? E.name(s, A.targets[0]) : "everyone";
    switch (A.act) {
      case "debt": return " on " + tn + " (£5m)";
      case "tax": return " on " + tn + " (£3m from bank)";
      case "service": return " (£2m each)";
      case "gazump": return " to take " + C(A.prop).name + " from " + tn;
      case "swap": return ": " + C(A.mine).name + " for " + tn + "'s " + C(A.prop).name;
      case "compulsory": { const set = s.players[A.targets[0]].sets.find((x) => x.sid === A.sid); return " on " + tn + "'s " + GROUPS[set.group].name; }
      default: return " for " + GROUPS[A.group].name + (A.double ? ", doubled," : "") + ": £" + A.amount + "m from " + tn;
    }
  }
  E.describeAction = (s) => (s.action ? E.name(s, s.action.actor) + " played " + C(s.action.card).name + describe(s, s.action) : "");

  const hasObjection = (p) => p.hand.some((id) => C(id).act === "objection");

  // Resolve the pending action target by target, asking for Objections as needed.
  function step(s) {
    while (s.action && !s.prompt) {
      const A = s.action;
      if (A.ti >= A.targets.length) { s.action = null; break; }
      const t = A.targets[A.ti];
      if (A.stage === "ask") {
        const who = A.obj % 2 === 0 ? t : A.actor;
        if (hasObjection(s.players[who])) { s.prompt = { kind: "object", player: who, target: t, countering: A.obj % 2 === 1 }; return; }
        A.stage = "resolve";
      }
      if (A.stage === "resolve") {
        if (A.obj % 2 === 1) {
          log(s, E.name(s, t) + " blocked it with Planning Objection.", t); s.stats.blocked++;
          ev(s, { type: "blocked", p: t });
        } else if (!effect(s, A, t)) { A.stage = "paying"; return; }
        A.ti++; A.obj = 0; A.stage = "ask";
        if (checkWin(s)) { s.action = null; return; }
      }
      if (A.stage === "paying") { A.ti++; A.obj = 0; A.stage = "ask"; if (checkWin(s)) { s.action = null; return; } }
    }
    checkWin(s);
  }

  function effect(s, A, t) {
    const P = s.players[A.actor], T = s.players[t];
    switch (A.act) {
      case "debt": case "service": case "rentOuter": case "rentInner": case "rentOne":
        return collect(s, t, A.actor, A.amount, false);
      case "tax": return collect(s, t, A.actor, A.amount, true);
      case "gazump":
        if (E.stealable(T).includes(A.prop)) { giveProp(s, T, P, A.prop); log(s, P.name + " took " + C(A.prop).name + ".", A.actor); }
        return true;
      case "swap":
        if (E.stealable(T).includes(A.prop) && E.stealable(P).includes(A.mine)) {
          giveProp(s, T, P, A.prop); giveProp(s, P, T, A.mine);
          log(s, P.name + " swapped " + C(A.mine).name + " for " + C(A.prop).name + ".", A.actor);
        }
        return true;
      case "compulsory": {
        const set = T.sets.find((x) => x.sid === A.sid);
        if (set && E.isComplete(set)) {
          T.sets.splice(T.sets.indexOf(set), 1); P.sets.push(set);
          log(s, P.name + " took " + T.name + "'s " + GROUPS[set.group].name + " development.", A.actor);
          ev(s, { type: "steal", from: t, to: A.actor });
        }
        return true;
      }
    }
    return true;
  }

  function answerPrompt(s, p, m) {
    const pr = s.prompt;
    if (pr.kind === "object") {
      if (m.type !== "object") return err("Answer the Objection prompt");
      s.prompt = null;
      if (m.yes) {
        const id = p.hand.find((x) => C(x).act === "objection");
        finishCard(s, p, id);
        s.action.obj++;
        log(s, p.name + (pr.countering ? " countered with Planning Objection." : " played Planning Objection."), p.id);
        ev(s, { type: "objection", p: p.id });
      } else s.action.stage = "resolve";
      step(s);
      return { ok: true };
    }
    if (pr.kind === "pay") {
      if (m.type !== "payProps") return err("Choose properties to pay with");
      const payable = E.tableCards(p).filter((id) => C(id).value > 0);
      const ids = (m.cards || []).filter((id) => payable.includes(id));
      const tot = sum(ids, (id) => C(id).value);
      if (tot < pr.remaining && ids.length < payable.length) return err("Not enough: choose £" + pr.remaining + "m or more");
      const R = s.players[pr.to];
      ids.forEach((id) => giveProp(s, p, R, id));
      log(s, p.name + " paid " + R.name + (pr.paidCash ? " £" + pr.paidCash + "m and " : " ") + ids.map((id) => C(id).name).join(", ") + ".", p.id);
      s.prompt = null;
      if (s.action) { step(s); } else checkWin(s);
      return { ok: true };
    }
    if (pr.kind === "discard") {
      if (m.type !== "discard") return err("Choose cards to discard");
      const ids = m.cards || [];
      if (ids.length !== pr.n || !ids.every((id) => p.hand.includes(id))) return err("Discard exactly " + pr.n);
      ids.forEach((id) => finishCard(s, p, id));
      log(s, p.name + " discarded " + ids.length + " card" + (ids.length > 1 ? "s" : "") + ".", p.id);
      s.prompt = null;
      nextTurn(s);
      return { ok: true };
    }
    return err("?");
  }

  function endTurn(s, p) {
    if (s.action) return err("Finish the current action first");
    const extra = p.hand.length - BG.HAND_LIMIT;
    if (extra > 0) { s.phase = "discard"; s.prompt = { kind: "discard", player: p.id, n: extra }; return { ok: true }; }
    nextTurn(s);
    return { ok: true };
  }

  function nextTurn(s) {
    // refill market
    while (s.market.length < BG.MARKET_SIZE && s.marketDeck.length) s.market.push(s.marketDeck.shift());
    s.turn = (s.turn + 1) % s.players.length;
    if (s.turn === 0) {
      s.round++;
      // the market moves on once a round: oldest listing goes back, a new one comes in
      if (s.marketDeck.length && s.market.length) { s.marketDeck.push(s.market.shift()); s.market.push(s.marketDeck.shift()); }
    }
    if (s.turnCount >= E.TURN_CAP) { timeoutWin(s); return; }
    startTurn(s);
  }
  E.TURN_CAP = 400;

  function checkWin(s) {
    if (s.winner != null) return true;
    const order = s.players.map((_, i) => (s.turn + i) % s.players.length);
    for (const i of order) if (E.hasWon(s.players[i])) {
      s.winner = i; s.phase = "over"; s.prompt = null;
      log(s, s.players[i].name + " wins with " + E.devCount(s.players[i]) + " developments and £" + E.cashTotal(s.players[i]) + "m in cash.", i);
      ev(s, { type: "win", p: i });
      return true;
    }
    return false;
  }
  function timeoutWin(s) {
    const sc = (p) => Math.min(E.devCount(p), 3) * 100 + Math.min(E.cashTotal(p), 20) * 5 + E.bankTotal(p);
    let best = 0; s.players.forEach((p, i) => { if (sc(p) > sc(s.players[best])) best = i; });
    s.winner = best; s.timeout = true; s.phase = "over"; s.prompt = null;
    log(s, "Turn limit reached. " + s.players[best].name + " wins on progress.", best);
  }

  E.score = (p) => ({ dev: E.devCount(p), cash: E.cashTotal(p) });
})(typeof window !== "undefined" ? window : globalThis);
