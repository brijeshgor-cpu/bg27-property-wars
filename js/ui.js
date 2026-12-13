/* BG27 Property Wars: interface and game loop. */
{
  const BG = window.BG, E = BG.E, AI = BG.AI;
  const { GROUPS, ACTIONS, CARDS } = BG;
  const C = (id) => CARDS[id];
  const $ = (sel) => document.querySelector(sel);
  const ME = 0;
  const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bg27." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("bg27." + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem("bg27." + k); } catch (e) {} },
  };

  const AI_NAMES = ["Ava", "Kofi", "Priya", "Hugo"];
  const COLORS = ["#FF5A4E", "#7DB9E3", "#E9C64A", "#3DB884", "#D873AE"];
  const LEVEL_NAME = { easy: "Easy", normal: "Normal", shark: "Shark" };

  let S = null, timer = null, seenHand = new Set(), lastTurnShown = -1;
  let sound = store.get("sound", true);

  // ---------- sound (tiny WebAudio blips) ----------
  let ac = null;
  function beep(kind) {
    if (!sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const notes = { play: [520, 0.05], cash: [880, 0.09], pay: [220, 0.12], turn: [660, 0.07], block: [300, 0.1], win: [990, 0.25] }[kind] || [440, 0.05];
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = kind === "pay" ? "triangle" : "sine"; o.frequency.value = notes[0];
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.08, ac.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + notes[1] + 0.12);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + notes[1] + 0.15);
      if (kind === "win") setTimeout(() => beep("cash"), 160);
    } catch (e) {}
  }

  // ---------- glyphs for action cards ----------
  const GLYPH = {
    objection: '<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>',
    gazump: '<path d="M4 12h12M12 7l5 5-5 5"/><path d="M20 5v14"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    compulsory: '<path d="M4 20h16M6 20V9l6-4 6 4v11"/><path d="M10 20v-5h4v5"/><path d="M3 4l3 3"/>',
    debt: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9a2.5 2.5 0 0 0-5 0c0 3 0 4-1.5 6h7M9 12.5h4"/>',
    service: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19c.8-3 2.6-4.5 5-4.5s4.2 1.5 5 4.5M11 19c.8-3 2.6-4.5 5-4.5s4.2 1.5 5 4.5"/>',
    tax: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    rentOuter: '<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>',
    rentInner: '<path d="M7 21V5l5-2 5 2v16M4 21h16"/><path d="M10 8h4M10 12h4M10 16h4"/>',
    rentOne: '<path d="M4 11l8-6 8 6v9H4z"/><circle cx="12" cy="14" r="2"/>',
    review: '<path d="M5 7l5 10M10 7L5 17M14 9a2.5 2.5 0 1 1 4.5 1.5L14 17h5"/>',
    loan: '<rect x="4" y="7" width="11" height="14" rx="2"/><path d="M9 3h9a2 2 0 0 1 2 2v12M17 10v6M14 13h6"/>',
    crash: '<path d="M3 6l6 6 4-4 8 8"/><path d="M21 11v5h-5"/>',
    approval: '<circle cx="12" cy="10" r="6"/><path d="M9.5 10l2 2 3.5-3.5M8 15l-2 6 6-2 6 2-2-6"/>',
    penthouse: '<path d="M8 21V9l4-5 4 5v12M5 21h14M11 12h2M11 16h2"/>',
  };

  // ---------- card markup ----------
  function cardHTML(id, o = {}) {
    const c = C(id);
    const tag = o.div ? "div" : "button";
    const cls = ["card", o.sm ? "sm" : "", o.mk ? "mk" : "", o.sel ? "sel" : "", o.off ? "off" : "", o.isNew ? "new" : ""];
    const attr = `data-id="${id}"` + (o.attr || "");
    if (c.kind === "money") {
      return `<${tag} class="${cls.join(" ")} money" ${attr} aria-label="${c.name} money"><div class="big">£${c.value}m</div><div class="cg">Cash</div></${tag}>`;
    }
    if (c.kind === "prop" || c.kind === "wild") {
      let band, gname, rents = "";
      if (c.kind === "prop") {
        const g = GROUPS[c.group];
        band = `<div class="band" style="--g:${g.color}"><span>${g.code}</span><span class="val">£${c.value}m</span></div>`;
        gname = g.name + (c.street ? " · street" : "");
        rents = `<div class="rents">${g.rents.map((r, i) => `<span>${i + 1}${i + 1 === g.size ? " ✓" : ""}<b>£${r}m</b></span>`).join("")}</div>`;
      } else if (c.any) {
        band = `<div class="band any"><span>ANY</span><span class="val">£0m</span></div>`;
        gname = "Wildcard · any group";
        rents = `<div class="rents"><span>No cash value</span></div>`;
      } else {
        const a = GROUPS[c.groups[0]], b = GROUPS[c.groups[1]];
        band = `<div class="band wild" style="--g:${a.color};--g2:${b.color}"><span>${a.code}</span><span class="val">£${c.value}m</span><span>${b.code}</span></div>`;
        gname = "Wildcard";
        rents = `<div class="rents"><span>${a.name}</span><span>${b.name}</span></div>`;
      }
      const price = o.price != null ? `<div class="price ${o.cant ? "no" : ""}">${o.was ? `<s>£${o.was}m</s>` : ""}£${o.price}m</div>` : "";
      return `<${tag} class="${cls.join(" ")}" ${attr} aria-label="${esc(c.name)}">${band}<div class="cn">${esc(c.name)}</div><div class="cg">${gname}</div>${rents}${price}</${tag}>`;
    }
    const a = ACTIONS[c.act];
    return `<${tag} class="${cls.join(" ")} action k-${c.act}" ${attr} aria-label="${esc(c.name)}"><div class="band"><span>Action</span><span class="val">£${c.value}m</span></div>` +
      `<div class="glyph"><svg viewBox="0 0 24 24">${GLYPH[c.act] || ""}</svg></div><div class="cn">${esc(c.name)}</div><div class="cs">${esc(a.short)}</div></${tag}>`;
  }

  // ---------- rendering ----------
  const pcol = (pid) => COLORS[pid % COLORS.length];
  function render() {
    if (!S) return;
    const cur = E.cur(S), mine = S.turn === ME;
    // turn info
    let info;
    if (S.winner != null) info = `<b>${esc(S.players[S.winner].name)}</b> wins`;
    else if (S.prompt && S.prompt.player === ME) info = "<b>Your response</b>";
    else if (mine) info = `<b>Your turn</b> · round ${S.round}`;
    else info = `<b>${esc(cur.name)}</b> is playing · round ${S.round}`;
    $("#turnInfo").innerHTML = info;

    // opponents
    const opps = S.players.filter((p) => p.id !== ME);
    $("#opps").style.setProperty("--n", opps.length);
    $("#opps").innerHTML = opps.map((p) => {
      const active = S.turn === p.id && S.winner == null;
      const thinking = active || (S.prompt && S.prompt.player === p.id);
      return `<button class="opp ${active ? "active" : ""} ${thinking ? "thinking" : ""}" data-opp="${p.id}">
        <div class="who"><span class="av" style="background:${pcol(p.id)}">${esc(p.name[0])}</span><span class="nm">${esc(p.name)}</span><span class="lv">${LEVEL_NAME[p.level]}</span></div>
        <div class="nums"><span title="Cash towards £20m"><b>£${E.cashTotal(p)}m</b><i class="u"> cash</i></span><span><b>${E.devCount(p)}</b>/3<i class="u"> dev</i></span><span>${p.hand.length} cards</span></div>
        <div class="pills">${setPills(p)}</div>${recentHTML(p.id)}</button>`;
    }).join("");

    // market
    const canBuy = E.canAct(S, ME);
    const bank = E.bankTotal(S.players[ME]), cash = E.cashTotal(S.players[ME]);
    $("#market").innerHTML = S.market.map((id, i) => {
      const price = E.marketPrice(S, i), full = GROUPS[C(id).group].price;
      return cardHTML(id, { mk: true, price, was: price < full ? full : null, cant: !canBuy || bank < price, attr: ` data-mk="${i}"` });
    }).join("") || `<div class="empty">The market is sold out.</div>`;
    $("#mktNote").textContent = S.discount ? "Market Crash: £2m off this turn" : `Buy with banked cash · uses a play · ${S.deck.length} in draw pile`;
    $("#deckN").textContent = S.deck.length;

    // feed
    $("#feed").innerHTML = S.log.slice(-5).map((l) => `<div><i style="color:${l.p >= 0 ? pcol(l.p) : "inherit"}">•</i> ${esc(l.t)}</div>`).join("");

    // goals
    const me = S.players[ME], dev = E.devCount(me);
    $("#goals").innerHTML = `
      <button class="goal" id="gDev"><div class="gt"><span>Developments</span><b>${dev}<small style="color:var(--dim);font-size:13px">/3</small></b></div>
        <div class="dots">${[0, 1, 2].map((i) => `<i class="${i < dev ? "on" : ""}"></i>`).join("")}</div></button>
      <button class="goal" id="gBank"><div class="gt"><span>Cash${bank > cash ? ` <small style="color:var(--dim)">· bank £${bank}m</small>` : ""}</span><b style="color:${cash >= BG.WIN_CASH ? "var(--cash)" : "var(--ink)"}">£${cash}m<small style="color:var(--dim);font-size:13px"> / £20m</small></b></div>
        <div class="bar"><i style="width:${Math.min(100, (cash / BG.WIN_CASH) * 100)}%"></i></div></button>`;

    // my sets
    $("#mySets").innerHTML = me.sets.length ? me.sets.map((set) => setTile(set)).join("") :
      `<div class="empty">No properties yet. Place property cards from your hand, or buy from the market.</div>`;

    // plays + hint + end
    const used = mine ? S.plays : 0;
    $("#plays").innerHTML = mine && S.winner == null ? [0, 1, 2].map((i) => `<i class="${i < used ? "used" : ""}"></i>`).join("") + `<span>&nbsp;${BG.PLAYS - used} left</span>` : `<span>${me.hand.length} in hand</span>`;
    $("#hint").textContent = hint();
    $("#btnEnd").disabled = !(mine && !S.prompt && !S.action && S.winner == null);
    $("#btnEnd").classList.toggle("primary", mine && S.plays >= BG.PLAYS && !S.prompt);

    // hand
    const canAct = E.canAct(S, ME);
    $("#hand").innerHTML = me.hand.map((id) => {
      return cardHTML(id, { off: !mine || (!canAct && S.prompt == null), isNew: !seenHand.has(id) });
    }).join("");
    seenHand = new Set(me.hand);
  }
  function setPills(p) {
    return p.sets.map((set) => {
      const g = GROUPS[set.group], full = E.isComplete(set);
      return `<span class="pill ${full ? "full" : ""}" style="--g:${g.color}">${g.code} ${Math.min(set.cards.length, g.size)}/${g.size}</span>`;
    }).join("");
  }
  function setTile(set, owner = ME, attr = "") {
    const g = GROUPS[set.group], full = E.isComplete(set), n = Math.min(set.cards.length, g.size);
    const ups = [set.approval != null ? "Approval" : "", set.penthouse != null ? "Penthouse" : ""].filter(Boolean).join(" · ");
    return `<button class="set ${full ? "full" : ""}" style="--g:${g.color}" data-sid="${set.sid}" data-owner="${owner}"${attr}>
      <div class="sh"><span class="code">${g.code}</span><span>${g.name}</span><span class="rent">£${E.rentOf(set)}m</span></div>
      <div class="prog">${Array.from({ length: g.size }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>
      <div class="cards">${set.cards.map((id) => esc(C(id).name)).join(", ")}</div>
      ${ups ? `<div class="ups">${ups}</div>` : ""}</button>`;
  }
  function hint() {
    if (S.winner != null) return "";
    if (S.turn !== ME) return `${S.players[S.turn].name} is thinking…`;
    if (S.prompt || S.action) return "Resolving…";
    if (S.plays >= BG.PLAYS) return S.players[ME].hand.length > BG.HAND_LIMIT ? "No plays left. You'll discard down to 7." : "No plays left. End your turn.";
    if (S.round === 1 && S.plays === 0 && store.get("games", 0) < 2) return "Tap a card to bank it, place it or play it. Tap a market card to buy.";
    return "Tap a card to play it, or buy from the market.";
  }

  // ---------- toasts & events ----------
  let toastT = null;
  function toast(msg, kind = "") {
    const t = $("#toast"); t.textContent = msg; t.className = "toast on " + kind;
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = "toast " + kind), 1900);
  }
  // ---------- spotlight: shows each AI play as a big card ----------
  let spotT = null;
  function spotlight(pid, card, verb, detail, me) {
    const p = S.players[pid], el = $("#spot");
    el.innerHTML = `<div class="sp-in ${me ? "me" : ""}"><div class="sp-who"><span class="av" style="background:${pcol(pid)}">${esc(p.name[0])}</span><b>${esc(p.name)}</b><span>${esc(verb.toLowerCase())}</span></div>
      <div class="sp-card">${cardHTML(card, { div: true })}</div><div class="sp-det">${esc(detail)}</div>${me ? `<div class="sp-tag">Targets you</div>` : ""}</div>`;
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    clearTimeout(spotT); spotT = setTimeout(() => el.classList.remove("on"), delay(1.9));
  }
  function recentHTML(pid) {
    const list = (S.recent && S.recent[pid]) || [];
    if (!list.length) return "";
    const chip = (x) => {
      const c = C(x.card), me = x.targets && x.targets.includes(ME);
      const col = c.kind === "money" ? "var(--cash)" : c.kind === "prop" ? GROUPS[c.group].color : c.kind === "wild" ? (c.any ? "var(--mute)" : GROUPS[c.groups[0]].color) : "var(--act)";
      let t = x.verb === "Banked" ? (c.kind === "money" ? c.name : c.name + " £" + c.value + "m") : c.name;
      if (x.verb === "Bought") t = "Bought " + t;
      if (x.verb === "Moved") t = "Moved wild";
      if (x.targets && x.targets.length === 1) t += " → " + (me ? "you" : S.players[x.targets[0]].name);
      if (x.targets && x.targets.length > 1) t += " → all";
      return `<span class="rc ${me ? "me" : ""}" style="--c:${col}" title="${esc(x.verb)}"><i></i>${x.verb === "Banked" ? "<small>bank</small> " : x.verb === "Placed" ? "<small>place</small> " : ""}${esc(t)}</span>`;
    };
    return `<div class="recent"><small class="rl">${S.turn === pid ? "This turn" : "Last turn"}</small>${list.map(chip).join("")}</div>`;
  }

  function handleEvents() {
    for (const e of S.events) {
      if (e.type === "pay" && e.to === ME) { toast(`+£${e.amt}m from ${S.players[e.from].name}`, "cash"); beep("cash"); }
      else if (e.type === "pay" && e.from === ME) { toast(`You paid £${e.amt}m to ${S.players[e.to].name}`, "bad"); beep("pay"); }
      else if (e.type === "prop" && e.from === ME) { toast(`${S.players[e.to].name} took ${C(e.card).name}`, "bad"); beep("pay"); }
      else if (e.type === "steal" && e.from === ME) { toast(`${S.players[e.to].name} took a development`, "bad"); beep("pay"); }
      else if (e.type === "blocked") beep("block");
      else if (e.type === "turn" && e.p === ME && lastTurnShown !== S.turnCount) { lastTurnShown = S.turnCount; beep("turn"); }
      else if (e.type === "win") beep("win");
      else if (["bank", "place", "buy", "action"].includes(e.type)) beep("play");
      if (e.type === "turn") { S.recent = S.recent || {}; if (e.p !== ME) S.recent[e.p] = []; }
      if (e.type === "play" && e.p !== ME) {
        S.recent = S.recent || {}; (S.recent[e.p] = S.recent[e.p] || []).push({ card: e.card, verb: e.verb, detail: e.detail, targets: e.targets });
        spotlight(e.p, e.card, e.verb, e.detail, e.targets.includes(ME));
      }
      if (e.type === "objection" && e.p !== ME) {
        const oc = CARDS.find((c) => c.act === "objection").id;
        spotlight(e.p, oc, "Played", "Planning Objection: blocks the action", false);
      }
    }
    S.events = [];
  }

  // ---------- game loop ----------
  const delay = (k) => (store.get("fast", false) ? 450 : 900) * k;
  function act(pid, m) {
    const r = E.apply(S, pid, m);
    if (!r.ok) {
      if (pid === ME) { toast(r.err, "bad"); return false; }
      if (!S.prompt) E.apply(S, pid, { type: "end" });
    }
    handleEvents();
    save();
    tick();
    return r.ok;
  }
  function tick() {
    clearTimeout(timer);
    render();
    if (S.winner != null) { setTimeout(showWin, 700); return; }
    if (S.prompt) {
      const pid = S.prompt.player;
      if (pid === ME) { showPrompt(); return; }
      timer = setTimeout(() => act(pid, AI.respond(S, pid)), delay(0.8));
      return;
    }
    // AI plays are paced so each card can be read in the spotlight
    if (S.turn !== ME) timer = setTimeout(() => act(S.turn, AI.move(S, S.turn)), delay(1.6));
  }
  function save() { if (S && S.winner == null) store.set("save", S); else store.del("save"); }

  // ---------- sheet ----------
  let sheetLocked = false;
  function openSheet(html, wire, locked = false) {
    sheetLocked = locked;
    const sh = $("#sheet");
    sh.innerHTML = html; sh.classList.remove("hidden", "wide"); $("#scrim").classList.remove("hidden");
    sh.scrollTop = 0;
    if (wire) wire(sh);
    const f = sh.querySelector(".opt:not(:disabled), .btn.primary, .btn"); if (f) f.focus({ preventScroll: true });
  }
  function closeSheet(force) {
    if (sheetLocked && !force) return;
    sheetLocked = false;
    $("#sheet").classList.add("hidden"); $("#scrim").classList.add("hidden"); $("#sheet").innerHTML = "";
  }
  $("#scrim").addEventListener("click", () => closeSheet());
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

  // Generic chooser: options [{label, small, right, g, v, disabled, on}]
  function pick(title, sub, opts, cb, extra = "") {
    openSheet(`<h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}${extra}<div class="opts">${opts.map((o, i) =>
      `<button class="opt ${o.on ? "on" : ""}" data-i="${i}" ${o.disabled ? "disabled" : ""}>${o.g ? `<span class="sw" style="--g:${o.g}"></span>` : ""}<span>${o.label}${o.small ? `<small>${o.small}</small>` : ""}</span>${o.right ? `<span class="r">${o.right}</span>` : ""}</button>`).join("")}</div>
      <div class="acts"><button class="btn ghost" data-x>Cancel</button></div>`, (sh) => {
      sh.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => cb(opts[+b.dataset.i].v)));
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
    });
  }

  // ---------- human flows ----------
  const meP = () => S.players[ME];
  function play(m) { closeSheet(true); act(ME, m); }

  function cardFlow(id) {
    const c = C(id), can = E.canAct(S, ME);
    const big = `<div class="row">${cardHTML(id, { div: true })}<div>${cardText(c)}</div></div>`;
    if (!can) {
      openSheet(`<h2>${esc(c.name)}</h2>${big}<p class="note">${S.turn === ME ? "No plays left this turn." : "You can play cards on your turn."}</p><div class="acts"><button class="btn" data-x>Close</button></div>`,
        (sh) => sh.querySelector("[data-x]").addEventListener("click", () => closeSheet()));
      return;
    }
    const opts = [];
    if (c.kind === "money") opts.push({ label: `Bank £${c.value}m`, small: "Counts towards your £20m", v: () => play({ type: "bank", card: id }) });
    if (c.kind === "prop") {
      const g = GROUPS[c.group];
      opts.push({ label: `Place in ${g.name}`, small: groupStatus(c.group), g: g.color, v: () => play({ type: "place", card: id, group: c.group }) });
    }
    if (c.kind === "wild") c.groups.forEach((gi) => {
      const g = GROUPS[gi];
      opts.push({ label: `Place in ${g.name}`, small: groupStatus(gi), g: g.color, v: () => play({ type: "place", card: id, group: gi }) });
    });
    if (c.kind === "action") {
      if (c.act === "objection") opts.push({ label: "Kept for defence", small: "You'll be asked to use it when someone targets you", disabled: true, v: null });
      else if (c.act === "review") opts.push({ label: "Play it with a rent card", small: "Choose a rent card, and you'll be offered the double", disabled: true, v: null });
      else {
        const ok = E.actionPlayable(S, ME, c.act);
        opts.push({ label: `Play ${esc(c.name)}`, small: ok ? esc(ACTIONS[c.act].short) : whyNot(c.act), disabled: !ok, v: () => actionFlow(id) });
      }
      if (c.value > 0) opts.push({ label: `Bank as £${c.value}m`, small: "Counts as cash", v: () => play({ type: "bank", card: id }) });
    }
    pick(esc(c.name), "", opts, (f) => f && f(), big + `<p class="note" style="margin:-4px 0 12px"><button class="link" data-help>All cards and what they do</button></p>`);
    const hl = $("#sheet [data-help]"); if (hl) hl.addEventListener("click", () => showHelp("cards"));
  }
  function cardText(c) {
    if (c.kind === "money") return `<p class="sub">Bank it to build towards £20m. Banked cards also pay debts and market purchases.</p>`;
    if (c.kind === "prop") return `<p class="sub">${GROUPS[c.group].name}: ${GROUPS[c.group].size} cards complete it. Properties can't be banked.</p>`;
    if (c.kind === "wild") return `<p class="sub">${c.any ? "Counts as any group. It has no cash value and can't complete a development on its own." : "Counts as either group. You can move it between them on your turn."}</p>`;
    return `<p class="sub">${esc(ACTIONS[c.act].text)}</p>`;
  }
  function groupStatus(gi) {
    const sets = meP().sets.filter((x) => x.group === gi);
    const g = GROUPS[gi];
    if (!sets.length) return `You have none · ${g.size} to complete`;
    const best = sets.reduce((a, b) => (b.cards.length > a.cards.length && !E.isComplete(b) ? b : a), sets[0]);
    return E.isComplete(best) ? "Complete · starts a second set" : `You have ${best.cards.length}/${g.size}`;
  }
  function whyNot(act) {
    return { gazump: "No one has a property outside a completed development", swap: "You both need a property outside a completed development",
      compulsory: "No one has a completed development", rentOuter: "You need a property in one of these groups", rentInner: "You need a property in one of these groups",
      rentOne: "You need a property first", approval: "You need a completed development", penthouse: "You need a completed development without a Penthouse" }[act] || "Not playable now";
  }

  function actionFlow(id) {
    const c = C(id), act = c.act;
    const opps = E.opponents(S, ME).map((i) => S.players[i]);
    const oppOpt = (p, v, right) => ({ label: esc(p.name), small: `£${E.cashTotal(p)}m cash · £${E.bankTotal(p)}m bank · ${E.devCount(p)}/3 developments`, g: pcol(p.id), right, v });
    const review = meP().hand.find((x) => C(x).act === "review");
    const withReview = (m, amount) => {
      if (review == null) return play(m);
      pick("Double it?", `You have a Rent Review. It doesn't use a play.`, [
        { label: `Double: £${amount * 2}m`, small: "Uses your Rent Review", v: () => play({ ...m, review }) },
        { label: `Collect £${amount}m`, small: "Keep the Rent Review", v: () => play(m) },
      ], (f) => f());
    };
    switch (act) {
      case "loan": case "crash": case "service": return play({ type: "action", card: id });
      case "debt": case "tax":
        return pick(`${esc(c.name)}: choose a player`, act === "tax" ? "They pay £3m from their bank only." : "They pay you £5m.",
          opps.map((p) => oppOpt(p, p.id)), (t) => play({ type: "action", card: id, target: t }));
      case "rentOuter": case "rentInner": {
        const rg = E.rentGroups(S, ME, act);
        return pick("Collect rent for…", "Every other player pays you.", rg.map((r) => ({ label: GROUPS[r.group].name, g: GROUPS[r.group].color, right: `£${r.rent}m each`, v: r })),
          (r) => withReview({ type: "action", card: id, group: r.group }, r.rent));
      }
      case "rentOne": {
        const rg = E.rentGroups(S, ME, act).sort((a, b) => b.rent - a.rent);
        return pick("Collect rent for…", "Then choose who pays.", rg.map((r) => ({ label: GROUPS[r.group].name, g: GROUPS[r.group].color, right: `£${r.rent}m`, v: r })),
          (r) => pick(`Who pays £${r.rent}m?`, "", opps.map((p) => oppOpt(p, p.id)), (t) => withReview({ type: "action", card: id, group: r.group, target: t }, r.rent)));
      }
      case "gazump": {
        const o = [];
        opps.forEach((p) => E.stealable(p).forEach((pid) => { const g = GROUPS[E.setOf(p, pid).group]; o.push({ label: esc(C(pid).name), small: `${esc(p.name)} · ${g.name}`, g: g.color, right: `£${C(pid).value}m`, v: { t: p.id, prop: pid } }); }));
        return pick("Take which property?", "Properties in completed developments are protected.", o, (v) => play({ type: "action", card: id, target: v.t, prop: v.prop }));
      }
      case "swap": {
        const o = [];
        opps.forEach((p) => E.stealable(p).forEach((pid) => { const g = GROUPS[E.setOf(p, pid).group]; o.push({ label: esc(C(pid).name), small: `${esc(p.name)} · ${g.name}`, g: g.color, v: { t: p.id, prop: pid } }); }));
        return pick("Which property do you want?", "", o, (v) => {
          const mine = E.stealable(meP()).map((pid) => { const g = GROUPS[E.setOf(meP(), pid).group]; return { label: esc(C(pid).name), small: g.name, g: g.color, v: pid }; });
          pick("Give which of yours?", `In exchange for ${esc(C(v.prop).name)}.`, mine, (mid) => play({ type: "action", card: id, target: v.t, prop: v.prop, mine: mid }));
        });
      }
      case "compulsory": {
        const o = [];
        opps.forEach((p) => p.sets.filter(E.isComplete).forEach((x) => { const g = GROUPS[x.group]; o.push({ label: `${g.name}`, small: `${esc(p.name)} · ${x.cards.length} cards${x.approval != null ? " + upgrades" : ""}`, g: g.color, right: `£${E.rentOf(x)}m rent`, v: { t: p.id, sid: x.sid } }); }));
        return pick("Take which development?", "", o, (v) => play({ type: "action", card: id, target: v.t, sid: v.sid }));
      }
      case "approval": case "penthouse": {
        const sets = meP().sets.filter((x) => E.isComplete(x) && (act === "approval" ? x.approval == null : x.penthouse == null));
        return pick(`Add ${esc(c.name)} to…`, `Rent rises by £${act === "approval" ? BG.APPROVAL_RENT : BG.PENTHOUSE_RENT}m.`,
          sets.map((x) => ({ label: GROUPS[x.group].name, g: GROUPS[x.group].color, right: `£${E.rentOf(x)}m → £${E.rentOf(x) + (act === "approval" ? BG.APPROVAL_RENT : BG.PENTHOUSE_RENT)}m`, v: x.sid })),
          (sid) => play({ type: "action", card: id, sid }));
      }
    }
  }

  function marketFlow(idx) {
    const id = S.market[idx], c = C(id), g = GROUPS[c.group], price = E.marketPrice(S, idx), bank = E.bankTotal(meP());
    const can = E.canAct(S, ME), afford = bank >= price;
    const change = afford ? E.pickBank(meP().bank, price).reduce((t, x) => t + C(x).value, 0) - price : 0;
    openSheet(`<h2>${esc(c.name)}</h2><p class="sub">${g.name} · ${groupStatus(c.group)}</p>
      <div class="row">${cardHTML(id, { div: true })}<div><p class="sub">Paid from your bank (£${bank}m). No change is given${change > 0 ? `: you'd overpay £${change}m` : ""}.<br>Buying uses one of your plays.</p></div></div>
      <div class="acts"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-buy ${can && afford ? "" : "disabled"}>${!can ? (S.turn === ME ? "No plays left" : "Not your turn") : afford ? `Buy for £${price}m` : `Need £${price}m banked`}</button></div>`,
    (sh) => {
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelector("[data-buy]").addEventListener("click", () => play({ type: "buy", idx }));
    });
  }

  function setFlow(sid, owner) {
    const p = S.players[owner], set = p.sets.find((x) => x.sid === sid);
    if (!set) return;
    const g = GROUPS[set.group];
    const myTurn = owner === ME && S.turn === ME && !S.prompt && !S.action && S.winner == null;
    const moves = [];
    if (myTurn) set.cards.forEach((id) => { const c = C(id); if (c.kind === "wild") c.groups.forEach((gi) => { if (gi !== set.group) moves.push({ id, gi }); }); });
    openSheet(`<h2>${g.name}</h2><p class="sub">${esc(p.name)} · ${Math.min(set.cards.length, g.size)}/${g.size} cards · rent £${E.rentOf(set)}m${E.isComplete(set) ? " · complete" : ""}</p>
      <div class="grid">${set.cards.map((id) => cardHTML(id, { div: true, sm: true })).join("")}</div>
      <p class="note">Rent: ${g.rents.map((r, i) => `${i + 1} card${i ? "s" : ""} £${r}m`).join(" · ")}. Planning Approval +£3m, Penthouse +£4m.</p>
      ${moves.length ? `<div class="sect">Move a wildcard (free)</div><div class="opts">${moves.map((m, i) => `<button class="opt" data-mv="${i}"><span class="sw" style="--g:${GROUPS[m.gi].color}"></span><span>${esc(C(m.id).name)} → ${GROUPS[m.gi].name}<small>${groupStatus(m.gi)}</small></span></button>`).join("")}</div>` : ""}
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => {
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelectorAll("[data-mv]").forEach((b) => b.addEventListener("click", () => { const m = moves[+b.dataset.mv]; play({ type: "moveWild", card: m.id, group: m.gi }); }));
    });
  }

  function oppFlow(pid) {
    const p = S.players[pid];
    openSheet(`<h2>${esc(p.name)}</h2><p class="sub">${LEVEL_NAME[p.level]} AI · £${E.cashTotal(p)}m cash (£${E.bankTotal(p)}m bank) · ${E.devCount(p)}/3 developments · ${p.hand.length} cards in hand</p>
      ${((S.recent && S.recent[pid]) || []).length ? `<div class="sect">${S.turn === pid ? "This turn" : "Last turn"}</div><div class="opts">${S.recent[pid].map((x) => `<div class="opt" style="cursor:default">${cardHTML(x.card, { div: true, sm: true })}<span>${esc(x.verb)} ${esc(C(x.card).name)}<small>${esc(x.detail || "")}</small></span></div>`).join("")}</div>` : ""}
      <div class="sect">Developments</div>
      <div class="sets">${p.sets.length ? p.sets.map((x) => setTile(x, pid)).join("") : `<div class="empty">No properties yet.</div>`}</div>
      <div class="sect">Bank</div><div class="grid">${p.bank.length ? p.bank.map((id) => cardHTML(id, { div: true, sm: true })).join("") : `<div class="empty">Empty.</div>`}</div>
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => {
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelectorAll(".set").forEach((b) => b.addEventListener("click", () => setFlow(+b.dataset.sid, pid)));
    });
  }

  function bankFlow() {
    const p = meP();
    openSheet(`<h2>Cash £${E.cashTotal(p)}m · bank £${E.bankTotal(p)}m</h2><p class="sub">Only cash cards count towards the £20m goal. Banked action cards still pay debts and market purchases, and when amounts tie they're paid out before your cash.</p>
      <div class="grid">${p.bank.length ? p.bank.map((id) => cardHTML(id, { div: true, sm: true })).join("") : `<div class="empty">Nothing banked yet.</div>`}</div>
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => sh.querySelector("[data-x]").addEventListener("click", () => closeSheet()));
  }

  // ---------- prompts for the human ----------
  function showPrompt() {
    const pr = S.prompt;
    if (pr.kind === "object") {
      const A = S.action, actor = S.players[A.actor];
      const title = pr.countering ? "They blocked you. Counter?" : "Block it?";
      const sub = pr.countering ? `${esc(S.players[pr.target].name)} played Planning Objection against your ${esc(C(A.card).name)}.` : `${esc(E.describeAction(S))}.`;
      openSheet(`<h2>${title}</h2><p class="sub">${sub}</p><div class="row">${cardHTML(A.card, { div: true })}<div><p class="sub">${esc(ACTIONS[A.act].text)}</p></div></div>
        <div class="acts"><button class="btn" data-no>${pr.countering ? "Accept the block" : "Let it happen"}</button><button class="btn primary" data-yes>Play Planning Objection</button></div>`, (sh) => {
        sh.querySelector("[data-yes]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "object", yes: true }); });
        sh.querySelector("[data-no]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "object", yes: false }); });
      }, true);
      void actor;
    } else if (pr.kind === "pay") {
      const payable = E.tableCards(meP()).filter((id) => C(id).value > 0);
      const sel = new Set(AI.choosePay(S, ME, pr.remaining));
      const draw = (sh) => {
        const tot = [...sel].reduce((t, id) => t + C(id).value, 0);
        const ok = tot >= pr.remaining || sel.size === payable.length;
        sh.querySelector("[data-tot]").textContent = `Selected £${tot}m of £${pr.remaining}m`;
        sh.querySelector("[data-ok]").disabled = !ok;
        sh.querySelectorAll("[data-pid]").forEach((b) => b.classList.toggle("on", sel.has(+b.dataset.pid)));
      };
      openSheet(`<h2>Pay £${pr.remaining}m in property</h2><p class="sub">${pr.paidCash ? `Your bank (£${pr.paidCash}m) went to ${esc(S.players[pr.to].name)}. ` : "Your bank is empty. "}Choose properties worth at least £${pr.remaining}m. No change is given.</p>
        <div class="opts">${payable.map((id) => { const set = E.setOf(meP(), id), g = GROUPS[set.group]; return `<button class="opt" data-pid="${id}"><span class="sw" style="--g:${g.color}"></span><span>${esc(C(id).name)}<small>${g.name}${E.isComplete(set) ? " · completed development" : ""}</small></span><span class="r">£${C(id).value}m</span></button>`; }).join("")}</div>
        <p class="note" data-tot></p><div class="acts"><button class="btn primary" data-ok>Pay</button></div>`, (sh) => {
        sh.querySelectorAll("[data-pid]").forEach((b) => b.addEventListener("click", () => { const id = +b.dataset.pid; sel.has(id) ? sel.delete(id) : sel.add(id); draw(sh); }));
        sh.querySelector("[data-ok]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "payProps", cards: [...sel] }); });
        draw(sh);
      }, true);
    } else if (pr.kind === "discard") {
      const sel = new Set();
      const draw = (sh) => {
        sh.querySelectorAll(".card").forEach((b) => b.classList.toggle("sel", sel.has(+b.dataset.id)));
        sh.querySelector("[data-ok]").disabled = sel.size !== pr.n;
        sh.querySelector("[data-ok]").textContent = `Discard ${sel.size}/${pr.n}`;
      };
      openSheet(`<h2>Discard ${pr.n}</h2><p class="sub">You can hold 7 cards at the end of your turn.</p><div class="grid">${meP().hand.map((id) => cardHTML(id, { sm: true })).join("")}</div>
        <div class="acts"><button class="btn primary" data-ok>Discard</button></div>`, (sh) => {
        sh.querySelectorAll(".card").forEach((b) => b.addEventListener("click", () => { const id = +b.dataset.id; if (sel.has(id)) sel.delete(id); else if (sel.size < pr.n) sel.add(id); draw(sh); }));
        sh.querySelector("[data-ok]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "discard", cards: [...sel] }); });
        draw(sh);
      }, true);
    }
  }

  // ---------- win ----------
  let winShown = false;
  function showWin() {
    if (winShown || !S || S.winner == null) return;
    winShown = true;
    const w = S.players[S.winner], won = S.winner === ME;
    const st = store.get("stats", { played: 0, won: 0, best: null, streak: 0, bestStreak: 0 });
    if (!S.counted) {
      S.counted = true;
      st.played++; if (won) { st.won++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); if (!st.best || S.round < st.best) st.best = S.round; } else st.streak = 0;
      store.set("stats", st); store.set("games", store.get("games", 0) + 1); store.del("save");
    }
    const me = meP();
    openSheet(`<div class="win"><div class="big ${won ? "" : "lose"}">${won ? "You win" : esc(w.name) + " wins"}</div>
      <p class="sub" style="margin-top:8px">${S.timeout ? "Turn limit reached: decided on progress." : `${esc(w.name)} finished with ${E.devCount(w)} developments and £${E.cashTotal(w)}m in cash in round ${S.round}.`}</p>
      <div class="tiles"><div class="tile"><b>${E.devCount(me)}/3</b><small>Your developments</small></div><div class="tile"><b>£${E.cashTotal(me)}m</b><small>Your cash</small></div><div class="tile"><b>${st.won}/${st.played}</b><small>Games won</small></div></div>
      <div class="acts"><button class="btn" data-menu>Menu</button><button class="btn primary" data-again>Play again</button></div></div>`, (sh) => {
      sh.querySelector("[data-again]").addEventListener("click", () => { closeSheet(true); startGame(lastOpts, false); });
      sh.querySelector("[data-menu]").addEventListener("click", () => { closeSheet(true); showStart(); });
    }, true);
  }

  // ---------- rules & log ----------
  // ---------- help: basics, card glossary, groups ----------
  const CAT = [
    ["Defence", ["objection"]],
    ["Take property", ["gazump", "swap", "compulsory"]],
    ["Collect money", ["rentOuter", "rentInner", "rentOne", "review", "debt", "service", "tax"]],
    ["Build", ["approval", "penthouse"]],
    ["Draw and market", ["loan", "crash"]],
  ];
  const TIP = {
    objection: "Hold it rather than banking it, and save it for a Compulsory Purchase or a big rent. If they answer with their own Objection, the action goes ahead.",
    gazump: "Take the card that completes one of your sets, or the one that stops a rival finishing theirs.",
    swap: "Give away a stray card you can't use for one that completes a set.",
    compulsory: "The biggest swing in the game: one card moves a whole development, upgrades included. Check who might still hold an Objection.",
    debt: "Aim at whoever has the most cash: debts come out of the bank first.",
    service: "Best when everyone has something in the bank.",
    tax: "Only takes from the bank, never property, so it's a direct hit on a rival's £20m.",
    rentOuter: "Charge for your highest-rent set in the band. Add a Rent Review to double it.",
    rentInner: "The Inner groups have the biggest rents. Add a Rent Review to double it.",
    rentOne: "Works with any of your sets. Choose the player with the most cash.",
    review: "Doesn't use a play. Pair it with rent on a completed or upgraded development.",
    loan: "Play it early in your turn so you have more cards to choose from.",
    crash: "Saves £2m on a purchase and refreshes the listings. Buy in the same turn.",
    approval: "+£3m rent on a completed development. If the set is broken up, the card goes back to the owner's bank.",
    penthouse: "+£4m rent on a completed development. Stacks with Planning Approval for +£7m.",
  };
  const BLOCKABLE = new Set(["gazump", "swap", "compulsory", "debt", "service", "tax", "rentOuter", "rentInner", "rentOne"]);
  const firstCard = (f) => CARDS.find(f).id;
  function glossRow(id, name, badges, what, tip, key) {
    return `<div class="gl" data-k="${esc((key || name + " " + what + " " + (tip || "")).toLowerCase())}">${cardHTML(id, { div: true, sm: true })}
      <div class="gl-t"><b>${esc(name)}</b><div class="gl-b">${badges.map((b) => `<span class="${b[1] || ""}">${esc(b[0])}</span>`).join("")}</div>
      <p>${esc(what)}</p>${tip ? `<p class="tip">${esc(tip)}</p>` : ""}</div></div>`;
  }
  function helpCards() {
    const basics = [
      glossRow(firstCard((c) => c.kind === "money" && c.value === 5), "Cash", [["24 cards"], ["£1m–£5m"]], "Bank it. Cash cards are the only cards that count towards your £20m goal. Banked cards pay your debts and market purchases.", "Bank cash early: debts come out of your bank first, so a bigger bank also protects your properties."),
      glossRow(firstCard((c) => c.kind === "prop" && c.group === 6), "Property", [["25 cards"], ["9 groups"]], "Place it in front of you to build a development. A group's card count completes it. Properties can't be banked; their value is used only when you pay in property.", "Collect the groups you can finish soonest. Two-card groups (Southside, Prime) complete fastest."),
      glossRow(firstCard((c) => c.kind === "wild" && !c.any), "Wildcard", [["6 cards"]], "Counts as either of its two groups. You can move it between them on your turn for free.", "Keep it flexible: move it to whichever set it completes."),
      glossRow(firstCard((c) => c.any), "Any group wildcard", [["2 cards"], ["£0m"]], "Counts as any group, but has no cash value and can't complete a development on its own.", "Use it to finish a set you're one card short of."),
      glossRow(firstCard((c) => c.street), "Market street", [["18 cards"], ["Market only"]], "Three are listed in the market. Buy one with your bank (no change given); it uses a play and goes straight into your developments.", "Buying spends cash you need for the £20m, so buy the card that completes a set."),
    ].join("");
    const acts = CAT.map(([cat, keys]) => `<div class="sect">${cat}</div>` + keys.map((k) => {
      const a = ACTIONS[k];
      const badges = [["×" + a.n], ["Bank £" + a.v + "m"]];
      if (BLOCKABLE.has(k)) badges.push(["Can be blocked", "blk"]);
      if (k === "review") badges.push(["No play used", "ok"]);
      return glossRow(firstCard((c) => c.act === k), a.name, badges, a.text, TIP[k], [a.name, a.short, a.text, TIP[k], cat, ...badges.map((b) => b[0])].join(" "));
    }).join("")).join("");
    return `<input class="gl-q" id="glq" type="search" placeholder="Search cards" aria-label="Search cards">
      <div id="glList"><div class="sect">Basics</div>${basics}${acts}<p class="empty hidden" id="glNone">No cards match.</p></div>
      <p class="note">Every action card can be banked for its value instead of played. Banked action cards pay debts and buy from the market but don't count towards the £20m.</p>`;
  }
  function helpBasics() {
    return `<p class="sub">Be the first to own <b>3 completed developments</b> in different groups <b>and</b> have <b>£20m in cash cards</b> in your bank at the same time.</p>
      <h3>Your turn</h3><ul><li>Draw 2 cards (5 if your hand is empty).</li><li>Make up to 3 plays: bank a card, place a property, play an action, or buy from the market.</li><li>Moving a wildcard between its groups is free.</li><li>End your turn with 7 cards or fewer. The first player makes only 2 plays on the game's opening turn.</li></ul>
      <h3>Paying</h3><ul><li>Debts come out of your bank first; when amounts tie, action cards go before cash.</li><li>If your bank can't cover a debt, you pay the rest in properties of your choice. No change is given.</li><li>Cards in your hand are never taken. If a development is broken up, its upgrades go to the owner's bank.</li></ul>
      <h3>Blocking</h3><ul><li>When someone targets you, you're asked whether to play a Planning Objection. They can answer with their own, and so on.</li></ul>
      <h3>The market</h3><ul><li>Three streets are for sale. Buying costs the listed price from your bank and uses a play.</li><li>Sold listings are replaced at the end of the turn, and once a round the oldest is swapped for a new one.</li></ul>
      <h3>Reading the screen</h3><ul><li>The big card in the middle shows each AI play as it happens; a red outline means it targets you.</li><li>Each opponent's tile shows what they did on their last turn. Tap it for the full list, their developments and their bank.</li><li>Tap any of your cards, sets or market listings for options.</li></ul>
      <p class="note">${BG.DECK_IDS.length} cards: 24 cash (£64m), 25 properties, 8 wildcards and ${CARDS.filter((c) => c.kind === "action").length} actions, plus 18 market streets.</p>`;
  }
  function helpGroups() {
    return `<p class="sub">Rent shown for 1, 2 and 3 cards. A completed development can also take Planning Approval (+£3m) and a Penthouse (+£4m).</p>` +
      GROUPS.map((g) => `<div class="gg" style="--g:${g.color}"><div class="gg-h"><span class="pill full" style="--g:${g.color}">${g.code}</span><b>${g.name}</b><span class="r">${g.size} cards · market £${g.price}m</span></div>
        <div class="gg-r">${g.rents.map((r, i) => `<span>${i + 1} card${i ? "s" : ""}<b>£${r}m</b></span>`).join("")}</div>
        <p>${g.deck.join(", ")} <small>· streets: ${g.market.join(", ")}</small></p></div>`).join("");
  }
  function showHelp(tab = "basics") {
    const tabs = [["basics", "Basics"], ["cards", "Cards"], ["groups", "Groups"]];
    const body = tab === "cards" ? helpCards() : tab === "groups" ? helpGroups() : helpBasics();
    openSheet(`<div class="rules help"><h2>Help</h2><div class="seg" style="margin:10px 0 6px">${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>${body}</div>
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => {
      sh.classList.add("wide");
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showHelp(b.dataset.tab)));
      const q = sh.querySelector("#glq");
      if (q) q.addEventListener("input", () => {
        const v = q.value.trim().toLowerCase(); let n = 0;
        sh.querySelectorAll(".gl").forEach((r) => { const ok = !v || r.dataset.k.includes(v); r.classList.toggle("hidden", !ok); if (ok) n++; });
        sh.querySelectorAll("#glList .sect").forEach((h) => h.classList.toggle("hidden", !!v));
        sh.querySelector("#glNone").classList.toggle("hidden", n > 0);
      });
    });
  }
  const showRules = () => showHelp("basics");
  function showLog() {
    let last = -1;
    const items = S.log.slice().reverse().map((l) => { let h = ""; if (l.n !== last) { h = `<div class="tn">Turn ${l.n}</div>`; last = l.n; } return h + `<div>${esc(l.t)}</div>`; }).join("");
    openSheet(`<h2>Game log</h2><div class="log">${items}</div><div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => sh.querySelector("[data-x]").addEventListener("click", () => closeSheet()));
  }
  function showMenu() {
    const fast = store.get("fast", false);
    openSheet(`<h2>Menu</h2><div class="opts">
      <button class="opt" data-a="resume">Resume</button>
      <button class="opt" data-a="speed">AI speed<span class="r">${fast ? "Fast" : "Normal"}</span></button>
      <button class="opt" data-a="rules">How to play</button>
      <button class="opt" data-a="cards">Card glossary</button>
      <button class="opt" data-a="quit">Leave game<small>Your game is saved. Continue it from the start screen.</small></button></div>`, (sh) => {
      sh.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => {
        const a = b.dataset.a;
        if (a === "resume") closeSheet();
        if (a === "speed") { store.set("fast", !fast); showMenu(); }
        if (a === "rules") showHelp("basics");
        if (a === "cards") showHelp("cards");
        if (a === "quit") { closeSheet(true); clearTimeout(timer); showStart(); }
      }));
    });
  }

  // ---------- start screen ----------
  let lastOpts = null;
  function segVal(id) { return $(id + " .on").dataset.v; }
  document.querySelectorAll(".seg").forEach((seg) => seg.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    store.set("setup", { opps: segVal("#fOpps"), level: segVal("#fLevel"), name: $("#fName").value });
  }));
  function showStart() {
    $("#game").classList.add("hidden"); $("#start").classList.remove("hidden");
    const saved = store.get("save", null);
    $("#btnContinue").classList.toggle("hidden", !(saved && saved.v === 2 && saved.winner == null));
    const st = store.get("stats", null);
    $("#statsLine").textContent = st && st.played ? `${st.won} wins from ${st.played} games${st.best ? ` · fastest win: round ${st.best}` : ""}${st.bestStreak > 1 ? ` · best streak ${st.bestStreak}` : ""}` : "";
  }
  function startGame(opts, daily) {
    lastOpts = opts;
    const n = +opts.opps;
    const seed = daily ? E.seedFrom("bg27-" + todayStr()) : (Math.random() * 2 ** 32) >>> 0;
    const players = [{ name: opts.name || "You", ai: false }].concat(AI_NAMES.slice(0, n).map((nm) => ({ name: nm, ai: true, level: opts.level })));
    const first = seed % (n + 1);
    S = E.newGame({ seed, players, first });
    S.daily = !!daily;
    S.log.unshift({ t: `${daily ? "Daily deal" : "New game"}: ${players[first].name} goes first.`, p: -1, n: 0 });
    winShown = false; seenHand = new Set(); lastTurnShown = -1;
    enterGame();
  }
  function todayStr() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function enterGame() {
    $("#start").classList.add("hidden"); $("#game").classList.remove("hidden");
    handleEvents();
    save();
    tick();
  }
  function readSetup() { return { opps: segVal("#fOpps"), level: segVal("#fLevel"), name: $("#fName").value.trim().slice(0, 14) || "You" }; }
  $("#setupForm").addEventListener("submit", (e) => { e.preventDefault(); store.set("setup", readSetup()); startGame(readSetup(), false); });
  $("#btnDaily").addEventListener("click", () => startGame(readSetup(), true));
  $("#btnContinue").addEventListener("click", () => {
    const saved = store.get("save", null);
    if (!saved || saved.v !== 2) return;
    S = saved; S.events = []; winShown = false; seenHand = new Set(); lastTurnShown = S.turnCount;
    lastOpts = { opps: S.players.length - 1, level: S.players[1].level, name: S.players[0].name };
    enterGame();
  });
  $("#btnRules0").addEventListener("click", showRules);
  $("#btnCards0").addEventListener("click", () => showHelp("cards"));

  // ---------- game screen wiring (delegated) ----------
  $("#hand").addEventListener("click", (e) => { const b = e.target.closest(".card"); if (b) cardFlow(+b.dataset.id); });
  $("#market").addEventListener("click", (e) => { const b = e.target.closest("[data-mk]"); if (b) marketFlow(+b.dataset.mk); });
  $("#mySets").addEventListener("click", (e) => { const b = e.target.closest(".set"); if (b) setFlow(+b.dataset.sid, ME); });
  $("#opps").addEventListener("click", (e) => { const b = e.target.closest("[data-opp]"); if (b) oppFlow(+b.dataset.opp); });
  $("#goals").addEventListener("click", (e) => { if (e.target.closest("#gBank")) bankFlow(); else if (e.target.closest("#gDev")) showRules(); });
  $("#btnEnd").addEventListener("click", () => { if (S && S.turn === ME) act(ME, { type: "end" }); });
  $("#btnRules").addEventListener("click", showRules);
  $("#btnLog").addEventListener("click", showLog);
  $("#btnHome").addEventListener("click", showMenu);
  const soundBtn = $("#btnSound");
  soundBtn.classList.toggle("muted", !sound);
  soundBtn.addEventListener("click", () => { sound = !sound; store.set("sound", sound); soundBtn.classList.toggle("muted", !sound); if (sound) beep("play"); });

  // restore setup choices
  const su = store.get("setup", null);
  if (su) {
    $("#fName").value = su.name || "You";
    document.querySelectorAll("#fOpps button").forEach((b) => b.classList.toggle("on", b.dataset.v === String(su.opps)));
    document.querySelectorAll("#fLevel button").forEach((b) => b.classList.toggle("on", b.dataset.v === su.level));
  }
  showStart();

  // debug hook for automated checks
  window.BG27 = { get state() { return S; }, act, startGame };
}
