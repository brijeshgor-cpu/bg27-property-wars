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
  const COLORS = ["#FF5A5F", "#4FC3F7", "#FFC145", "#3DDC97", "#B18CFF"];
  const LEVEL_NAME = { easy: "Easy", normal: "Normal", shark: "Shark" };

  let S = null, timer = null, seenHand = new Set(), lastTurnShown = -1, turnStart = false, handRect = null;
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
    rentAll: '<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>',
    rentOne: '<path d="M4 11l8-6 8 6v9H4z"/><circle cx="12" cy="14" r="2"/>',
    review: '<path d="M5 7l5 10M10 7L5 17M14 9a2.5 2.5 0 1 1 4.5 1.5L14 17h5"/>',
    loan: '<rect x="4" y="7" width="11" height="14" rx="2"/><path d="M9 3h9a2 2 0 0 1 2 2v12M17 10v6M14 13h6"/>',
    approval: '<circle cx="12" cy="10" r="6"/><path d="M9.5 10l2 2 3.5-3.5M8 15l-2 6 6-2 6 2-2-6"/>',
    penthouse: '<path d="M8 21V9l4-5 4 5v12M5 21h14M11 12h2M11 16h2"/>',
  };

  // ---------- card markup ----------
  function cardHTML(id, o = {}) {
    const c = C(id);
    const tag = o.div ? "div" : "button";
    const cls = ["card", o.sm ? "sm" : "", o.sel ? "sel" : "", o.off ? "off" : "", o.isNew ? "new" : ""];
    const attr = `data-id="${id}"` + (o.attr || "") + (o.style ? ` style="${o.style}"` : "");
    if (c.kind === "money") {
      return `<${tag} class="${cls.join(" ")} money m${c.value}" ${attr} aria-label="${c.name} money"><div class="big">£${c.value}m</div><div class="cg">Cash</div></${tag}>`;
    }
    if (c.kind === "prop" || c.kind === "wild") {
      let band, gname, rents = "", tint = "";
      if (c.kind === "prop") {
        const g = GROUPS[c.group];
        tint = ` prop" style="--g:${g.color}`;
        band = `<div class="band" style="--g:${g.color}"><span>${g.code}</span><span class="val">£${c.value}m</span></div>`;
        gname = g.name;
        rents = `<div class="rents">${g.rents.map((r, i) => `<span>${i + 1}${i + 1 === g.size ? " ✓" : ""}<b>£${r}m</b></span>`).join("")}</div>`;
      } else if (c.any) {
        band = `<div class="band any"><span>ANY</span><span class="val">£0m</span></div>`;
        gname = "Wildcard · any group";
        rents = `<div class="rents"><span>No cash value</span></div>`;
      } else {
        const a = GROUPS[c.groups[0]], b = GROUPS[c.groups[1]];
        tint = ` wild" style="--g:${a.color};--g2:${b.color}`;
        band = `<div class="band wild" style="--g:${a.color};--g2:${b.color}"><span>${a.code}</span><span class="val">£${c.value}m</span><span>${b.code}</span></div>`;
        gname = "Wildcard";
        rents = `<div class="rents"><span>${a.name}</span><span>${b.name}</span></div>`;
      }
      return `<${tag} class="${cls.join(" ")}${tint}" ${attr} aria-label="${esc(c.name)}">${band}<div class="cn">${esc(c.name)}</div><div class="cg">${gname}</div>${rents}</${tag}>`;
    }
    const a = ACTIONS[c.act];
    const two = a.rent === "all" ? [GROUPS[a.band[0]], GROUPS[a.band[1]]] : null;
    const aband = two ? `<div class="band wild" style="--g:${two[0].color};--g2:${two[1].color}"><span>${two[0].code}</span><span class="val">£${c.value}m</span><span>${two[1].code}</span></div>`
      : `<div class="band"><span>Action</span><span class="val">£${c.value}m</span></div>`;
    return `<${tag} class="${cls.join(" ")} action k-${c.act}${a.rent ? " k-rent" : ""}" ${attr} aria-label="${esc(c.name)}">${aband}` +
      `<div class="glyph"><svg viewBox="0 0 24 24">${GLYPH[c.act] || (a.rent === "all" ? GLYPH.rentAll : "")}</svg></div><div class="cn">${esc(c.name)}</div><div class="cs">${esc(a.short)}</div></${tag}>`;
  }

  // ---------- rendering ----------
  const pcol = (pid) => COLORS[pid % COLORS.length];
  const setHTML = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
  const HAND_ICON = '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="11" height="15" rx="2"/><path d="M9 3h9a2 2 0 0 1 2 2v12"/></svg>';
  // Seats go clockwise from you: the next player sits on your left, then across the top, then on your right.
  function seatLayout(n) {
    if (n === 1) return { l: [], t: [1], r: [] };
    if (n === 2) return { l: [1], t: [], r: [2] };
    if (n === 3) return { l: [1], t: [2], r: [3] };
    return { l: [1], t: [2, 3], r: [4] };
  }
  const isActive = (pid) => S.winner == null && S.turn === pid;
  const isResponding = (pid) => S.winner == null && S.prompt && S.prompt.player === pid && S.turn !== pid;
  function seatHTML(p) {
    const active = isActive(p.id), resp = isResponding(p.id), cash = E.cashTotal(p), dev = E.devCount(p);
    return `<button class="seat ${active ? "active" : ""} ${resp ? "responding" : ""}" data-seat="${p.id}" data-opp="${p.id}" style="--pc:${pcol(p.id)}">
      <div class="who"><span class="av">${esc(p.name[0])}</span><div class="id"><b class="nm">${esc(p.name)}</b><small>${LEVEL_NAME[p.level]} AI</small></div><span class="badge">${active ? "Playing" : resp ? "Deciding" : ""}</span></div>
      <div class="stats"><span class="c"><b>£${cash}m</b><i>cash</i></span><span><b>${dev}/3</b><i>dev</i></span><span class="h">${HAND_ICON}${p.hand.length}</span></div>
      <div class="mini"><div class="bar"><i style="width:${Math.min(100, (cash / BG.WIN_CASH) * 100)}%"></i></div><div class="dots">${[0, 1, 2].map((i) => `<i class="${i < dev ? "on" : ""}"></i>`).join("")}</div></div>
      <div class="pills">${setPills(p)}</div>${recentHTML(p.id)}</button>`;
  }
  function meSeatHTML() {
    const me = S.players[ME], dev = E.devCount(me), bank = E.bankTotal(me), cash = E.cashTotal(me);
    const active = isActive(ME), resp = isResponding(ME);
    return `<div class="seat me ${active ? "active" : ""} ${resp ? "responding" : ""}" data-seat="${ME}" style="--pc:${pcol(ME)}">
      <div class="who"><span class="av">${esc(me.name[0])}</span><div class="id"><b class="nm">${esc(me.name)}</b><small>${me.hand.length} in hand</small></div><span class="badge">${active ? "Your turn" : resp ? "Respond" : ""}</span></div>
      <button class="goal" id="gDev"><div class="gt"><span>Developments</span><b>${dev}<small>/3</small></b></div><div class="dots">${[0, 1, 2].map((i) => `<i class="${i < dev ? "on" : ""}"></i>`).join("")}</div></button>
      <button class="goal" id="gBank"><div class="gt"><span>Cash${bank > cash ? ` <small>· bank £${bank}m</small>` : ""}</span><b style="color:${cash >= BG.WIN_CASH ? "#7CFFC4" : "var(--ink)"}">£${cash}m<small> / £20m</small></b></div>
        <div class="bar"><i style="width:${Math.min(100, (cash / BG.WIN_CASH) * 100)}%"></i></div></button></div>`;
  }
  function render() {
    if (!S) return;
    const mine = S.turn === ME;
    // whose turn: a coloured pill in the header
    let who = S.turn, text;
    if (S.winner != null) { who = S.winner; text = `<b>${S.winner === ME ? "You win" : esc(S.players[S.winner].name) + " wins"}</b>`; }
    else if (S.prompt && S.prompt.player === ME) { who = ME; text = "<b>Your response</b>"; }
    else if (S.prompt && S.prompt.player !== S.turn) { who = S.prompt.player; text = `<b>${esc(S.players[who].name)}</b>&nbsp;is deciding`; }
    else if (mine) text = `<b>Your turn</b>&nbsp;· round ${S.round}`;
    else text = `<b>${esc(S.players[S.turn].name)}'s turn</b>&nbsp;· round ${S.round}`;
    setHTML($("#turnInfo"), `<span class="tpill" style="--pc:${pcol(who)}"><span class="av" style="background:${pcol(who)}">${esc(S.players[who].name[0])}</span>${text}</span>`);

    // seats around the table
    const n = S.players.length - 1, L = seatLayout(n), tb = $("#table");
    tb.dataset.n = n;
    tb.classList.toggle("ai-turn", !mine && S.winner == null);
    setHTML($("#seatL"), L.l.map((i) => seatHTML(S.players[i])).join(""));
    setHTML($("#seatT"), L.t.map((i) => seatHTML(S.players[i])).join(""));
    setHTML($("#seatR"), L.r.map((i) => seatHTML(S.players[i])).join(""));
    setHTML($("#seatB"), meSeatHTML());
    $("#deckN").textContent = S.deck.length;
    setHTML($("#feed"), S.log.slice(-2).map((l) => `<div><i style="color:${l.p >= 0 ? pcol(l.p) : "inherit"}">•</i> ${esc(l.t)}</div>`).join(""));

    // my sets
    const me = S.players[ME];
    $("#setsNote").textContent = me.sets.length ? `Tap a set for details${me.sets.some((x) => x.cards.some((id) => C(id).kind === "wild")) ? " or to move a wildcard" : ""}` : "";
    setHTML($("#mySets"), me.sets.length ? me.sets.map((set) => setTile(set)).join("") :
      `<div class="empty">No properties yet. Place property cards from your hand.</div>`);

    // plays + hint + end
    const used = mine ? S.plays : 0;
    $("#handbar").classList.toggle("myturn", mine && S.winner == null);
    setHTML($("#plays"), mine && S.winner == null ? `<span class="yt">Plays</span>` + [0, 1, 2].map((i) => `<i class="${i < used ? "used" : ""}"></i>`).join("") + `<span>&nbsp;${BG.PLAYS - used} left</span>` : `<span>${me.hand.length} in hand</span>`);
    setHTML($("#hint"), hint());
    $("#btnEnd").disabled = !(mine && !S.prompt && !S.action && S.winner == null);
    $("#btnEnd").classList.toggle("primary", mine && S.plays >= BG.PLAYS && !S.prompt);

    // hand: new cards deal in one after another
    const canAct = E.canAct(S, ME);
    let k = 0;
    setHTML($("#hand"), me.hand.map((id) => {
      const fresh = !seenHand.has(id);
      return cardHTML(id, { off: !mine || (!canAct && S.prompt == null), isNew: fresh, style: fresh ? `--i:${k++}` : "" });
    }).join(""));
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
    if (S.prompt && S.prompt.player !== ME) return `<b style="color:${pcol(S.prompt.player)}">${esc(S.players[S.prompt.player].name)}</b> is deciding…`;
    if (S.turn !== ME) return `<b style="color:${pcol(S.turn)}">${esc(S.players[S.turn].name)}</b> is playing. Watch the middle of the table.`;
    if (S.prompt || S.action) return "Resolving…";
    if (S.plays >= BG.PLAYS) return S.players[ME].hand.length > BG.HAND_LIMIT ? "No plays left. You'll discard down to 7." : "No plays left. End your turn.";
    if (S.round <= 2 && S.plays === 0 && store.get("games", 0) < 2) return "Tap a card to bank it, place it or play it.";
    return "Tap a card to play it.";
  }

  // ---------- toasts ----------
  let toastT = null;
  function toast(msg, kind = "") {
    const t = $("#toast"); t.textContent = msg; t.className = "toast on " + kind;
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = "toast " + kind), 2200);
  }
  function recentHTML(pid) {
    const list = (S.recent && S.recent[pid]) || [];
    if (!list.length) return "";
    const chip = (x) => {
      const c = C(x.card), me = x.targets && x.targets.includes(ME);
      const col = c.kind === "money" ? "var(--cash)" : c.kind === "prop" ? GROUPS[c.group].color : c.kind === "wild" ? (c.any ? "var(--mute)" : GROUPS[c.groups[0]].color) : "var(--act)";
      let t = x.verb === "Banked" ? (c.kind === "money" ? c.name : c.name + " £" + c.value + "m") : c.name;
      if (x.verb === "Moved") t = "Moved wild";
      if (x.targets && x.targets.length === 1) t += " → " + (me ? "you" : S.players[x.targets[0]].name);
      if (x.targets && x.targets.length > 1) t += " → all";
      return `<span class="rc ${me ? "me" : ""}" style="--c:${col}" title="${esc(x.verb)}"><i></i>${x.verb === "Banked" ? "<small>bank</small> " : x.verb === "Placed" ? "<small>place</small> " : ""}${esc(t)}</span>`;
    };
    return `<div class="recent"><small class="rl">${S.turn === pid ? "This turn" : "Last turn"}</small>${list.map(chip).join("")}</div>`;
  }

  // ---------- pacing ----------
  const SPEEDS = { slow: 1.5, normal: 1, fast: 0.55 };
  const SPEED_NAME = { slow: "Slow", normal: "Normal", fast: "Fast" };
  const speedKey = () => store.get("speed", store.get("fast", false) ? "fast" : "normal");
  const spd = () => SPEEDS[speedKey()] || 1;
  const delay = (ms) => ms * spd();

  // ---------- animation ----------
  // Effects run one after another on a shared timeline, so several events from one play read in order.
  const RM = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  let fxT = 0;
  const fxLeft = () => Math.max(0, fxT - performance.now());
  function later(fn, gap) {
    const now = performance.now(), t = Math.max(now, fxT);
    fxT = t + delay(gap);
    setTimeout(() => { try { fn(); } catch (e) {} }, t - now);
  }
  const seatEl = (pid) => document.querySelector(`#table [data-seat="${pid}"]`);
  const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? r : null; };
  function fly(html, from, to, o = {}) {
    if (RM.matches || !from || !to) return Promise.resolve();
    const el = document.createElement("div");
    el.className = "fly " + (o.cls || "");
    el.innerHTML = o.flip ? `<div class="fl-in"><div class="fl-back"><div class="cardback"></div></div><div class="fl-front">${html}</div></div>` : html;
    $("#fx").appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight, dur = delay(o.dur || 650);
    const x0 = from.left + from.width / 2 - w / 2, y0 = from.top + from.height / 2 - h / 2;
    const x1 = to.left + to.width / 2 - w / 2, y1 = to.top + to.height / 2 - h / 2;
    const s0 = o.s0 != null ? o.s0 : .45, s1 = o.s1 != null ? o.s1 : 1, rot = o.rot != null ? o.rot : -10;
    const a = el.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(${s0}) rotate(${rot}deg)`, opacity: 0 },
      { opacity: 1, offset: .12 },
      { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 40}px) scale(${(s0 + s1) / 2 + .15}) rotate(${rot / 2}deg)`, offset: .5 },
      { transform: `translate(${x1}px, ${y1}px) scale(${s1}) rotate(0deg)`, opacity: o.fade ? 0 : 1 },
    ], { duration: dur, easing: "cubic-bezier(.3, .7, .2, 1)", fill: "both" });
    if (o.flip) el.firstChild.animate([{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)", offset: .25 }, { transform: "rotateY(0deg)" }], { duration: dur, easing: "ease-in-out", fill: "both" });
    return a.finished.then(() => el.remove(), () => el.remove());
  }
  function floatText(pid, text, kind) {
    const r = rectOf(seatEl(pid)); if (!r || RM.matches) return;
    const el = document.createElement("div");
    el.className = "float " + kind; el.textContent = text;
    el.style.left = r.left + r.width / 2 + "px"; el.style.top = r.top + 10 + "px";
    $("#fx").appendChild(el);
    el.animate([{ transform: "translate(-50%, 6px) scale(.7)", opacity: 0 }, { transform: "translate(-50%, -14px) scale(1.1)", opacity: 1, offset: .25 }, { transform: "translate(-50%, -40px)", opacity: 0 }],
      { duration: delay(1400), easing: "ease-out", fill: "both" }).finished.then(() => el.remove(), () => el.remove());
  }
  function pulse(pid, cls) {
    const el = seatEl(pid); if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 800);
  }
  function banner(pid) {
    const b = $("#turnBanner"), p = S.players[pid], me = pid === ME;
    b.style.setProperty("--pc", pcol(pid)); b.style.setProperty("--bt", delay(1500) + "ms");
    b.innerHTML = `<div class="bn"><span class="av">${esc(p.name[0])}</span><span>${me ? "Your turn" : esc(p.name) + "'s turn"}</span></div>`;
    b.classList.remove("on"); void b.offsetWidth; b.classList.add("on");
  }
  // The middle of the table shows the last card played, who played it and what it did.
  function showPlay(pid, card, verb, detail, targetsMe, hidden) {
    const z = $("#playZone"), p = S.players[pid];
    z.classList.toggle("me", !!targetsMe);
    z._h = null;
    z.innerHTML = `<div class="pz-card" ${hidden ? 'style="visibility:hidden"' : ""}>${cardHTML(card, { div: true })}</div>
      <div class="pz-cap"><div class="pw"><span class="av" style="background:${pcol(pid)}">${esc(p.name[0])}</span>${pid === ME ? "You" : esc(p.name)}</div>
      <div class="pv">${esc(verb)}</div><div class="pd">${esc(!detail ? C(card).name : /^[(£+]/.test(detail) ? C(card).name + " " + detail : detail)}</div>${targetsMe ? `<span class="tag">Targets you</span>` : ""}</div>`;
    return z.querySelector(".pz-card");
  }
  function animatePlay(pid, card, verb, detail, targetsMe) {
    const from = pid === ME && handRect ? handRect : rectOf(seatEl(pid));
    const slot = showPlay(pid, card, verb, detail, targetsMe, true);
    const to = rectOf(slot);
    fly(cardHTML(card, { div: true }), from, to, { flip: pid !== ME, dur: 700 }).then(() => { slot.style.visibility = ""; if (targetsMe) pulse(ME, "hit"); });
  }
  function confetti() {
    if (RM.matches) return;
    const cols = ["#FF5A5F", "#FF9F43", "#FFC145", "#3DDC97", "#4FC3F7", "#9C8CFF", "#FF6FB5"];
    for (let i = 0; i < 90; i++) {
      const el = document.createElement("div");
      el.className = "confetti"; el.style.left = Math.random() * 100 + "vw"; el.style.background = cols[i % cols.length];
      $("#fx").appendChild(el);
      const dx = (Math.random() - .5) * 200, rot = Math.random() * 720 - 360;
      el.animate([{ transform: "translate(0, 0) rotate(0)" }, { transform: `translate(${dx}px, 110vh) rotate(${rot}deg)` }],
        { duration: 2200 + Math.random() * 1800, delay: Math.random() * 600, easing: "cubic-bezier(.3, .4, .5, 1)", fill: "both" }).finished.then(() => el.remove(), () => el.remove());
    }
  }

  function handleEvents() {
    for (const e of S.events) {
      if (e.type === "pay") {
        if (e.to === ME) { toast(`+£${e.amt}m from ${S.players[e.from].name}`, "cash"); beep("cash"); }
        else if (e.from === ME) { toast(`You paid £${e.amt}m to ${S.players[e.to].name}`, "bad"); beep("pay"); }
        later(() => {
          fly(`<div class="chip">£${e.amt}m</div>`, rectOf(seatEl(e.from)), rectOf(seatEl(e.to)), { s0: .8, s1: 1, rot: 0, dur: 750, fade: true });
          floatText(e.from, `−£${e.amt}m`, "minus"); pulse(e.from, "hit");
          setTimeout(() => { floatText(e.to, `+£${e.amt}m`, "plus"); pulse(e.to, "gain"); }, delay(600));
        }, 450);
      } else if (e.type === "prop") {
        if (e.from === ME) { toast(`${S.players[e.to].name} took ${C(e.card).name}`, "bad"); beep("pay"); }
        const c = C(e.card), g = c.kind === "prop" ? GROUPS[c.group].color : "var(--warn)";
        later(() => {
          fly(`<div class="chip prop" style="--g:${g}">${esc(c.name)}</div>`, rectOf(seatEl(e.from)), rectOf(seatEl(e.to)), { s0: .8, rot: 0, dur: 800, fade: true });
          pulse(e.from, "hit");
        }, 500);
      } else if (e.type === "steal") {
        if (e.from === ME) { toast(`${S.players[e.to].name} took a development`, "bad"); beep("pay"); }
        later(() => { fly(`<div class="chip prop">Whole development</div>`, rectOf(seatEl(e.from)), rectOf(seatEl(e.to)), { s0: .8, rot: 0, dur: 900, fade: true }); pulse(e.from, "hit"); }, 600);
      } else if (e.type === "blocked") {
        beep("block");
        later(() => { const z = $("#playZone .pz-card"); if (z) z.insertAdjacentHTML("beforeend", `<div class="stamp">BLOCKED</div>`); }, 700);
      } else if (e.type === "turn") {
        S.recent = S.recent || {}; if (e.p !== ME) S.recent[e.p] = [];
        if (e.p === ME && lastTurnShown !== S.turnCount) { lastTurnShown = S.turnCount; beep("turn"); }
        turnStart = true;
        const n = e.n || 0;
        later(() => {
          banner(e.p);
          const to = e.p === ME ? rectOf($("#hand")) : rectOf(seatEl(e.p));
          for (let i = 0; i < Math.min(n, 5); i++) setTimeout(() => fly(`<div class="cardback"></div>`, rectOf($("#deckPile")), to, { s0: 1, s1: .7, rot: 8, dur: 600, fade: true }), delay(300 + i * 140));
        }, 1300);
      } else if (e.type === "win") beep("win");
      else if (["bank", "place", "action"].includes(e.type)) beep("play");
      if (e.type === "play") {
        if (e.p !== ME) { S.recent = S.recent || {}; (S.recent[e.p] = S.recent[e.p] || []).push({ card: e.card, verb: e.verb, detail: e.detail, targets: e.targets }); }
        const hr = handRect;
        later(() => { const keep = handRect; handRect = hr; animatePlay(e.p, e.card, e.verb, e.detail, e.targets.includes(ME)); handRect = keep; }, 900);
      }
      if (e.type === "objection") {
        const oc = CARDS.find((c) => c.act === "objection").id;
        later(() => animatePlay(e.p, oc, "Planning Objection", e.p === ME ? "You blocked it" : "Blocks the action", false), 900);
      }
    }
    S.events = [];
    handRect = null;
  }

  // ---------- game loop ----------
  function act(pid, m) {
    if (pid === ME && m.card != null) { const hc = document.querySelector(`#hand [data-id="${m.card}"]`); handRect = rectOf(hc); }
    const r = E.apply(S, pid, m);
    if (!r.ok) {
      handRect = null;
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
    if (S.winner != null) { timer = setTimeout(showWin, fxLeft() + 900); return; }
    const wait = (ms) => Math.max(delay(ms), fxLeft() + delay(250));
    if (S.prompt) {
      const pid = S.prompt.player;
      if (pid === ME) { timer = setTimeout(showPrompt, fxLeft() + 250); return; }
      timer = setTimeout(() => act(pid, AI.respond(S, pid)), wait(1200));
      return;
    }
    if (S.turn !== ME) {
      // AI plays are paced so each card can be followed: a pause as the turn starts, then one play at a time.
      const pid = S.turn, start = turnStart;
      turnStart = false;
      timer = setTimeout(() => {
        const m = AI.move(S, pid);
        const ms = (m.type === "end" ? 900 : 1900) + (start ? 1200 : 0);
        timer = setTimeout(() => act(pid, m), Math.max(0, wait(ms) - 40));
      }, 40);
    } else turnStart = false;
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
    const f = sh.querySelector(".opt:not(:disabled)") || sh.querySelector(".btn.primary:not(:disabled)") || sh.querySelector(".btn"); if (f) f.focus({ preventScroll: true });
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
    if (c.kind === "money") return `<p class="sub">Bank it to build towards £20m. Banked cards also pay your debts.</p>`;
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
      compulsory: "No one has a completed development", rentOne: "You need a property first", approval: "You need a completed development", penthouse: "You need a completed development with Planning Approval and no Penthouse" }[act] || (ACTIONS[act] && ACTIONS[act].rent === "all" ? "You need a property in one of these groups" : "Not playable now");
  }

  function actionFlow(id) {
    const c = C(id), act = c.act;
    const opps = E.opponents(S, ME).map((i) => S.players[i]);
    const oppOpt = (p, v, right) => ({ label: esc(p.name), small: `£${E.cashTotal(p)}m cash · £${E.bankTotal(p)}m bank · ${E.devCount(p)}/3 developments`, g: pcol(p.id), right, v });
    const review = meP().hand.find((x) => C(x).act === "review");
    const withReview = (m, amount) => {
      if (review == null || S.plays + 2 > BG.PLAYS) return play(m);
      pick("Double it?", `You have a Rent Review. Playing it uses one more play.`, [
        { label: `Double: £${amount * 2}m`, small: "Uses your Rent Review and 2 plays", v: () => play({ ...m, review }) },
        { label: `Collect £${amount}m`, small: "Keep the Rent Review", v: () => play(m) },
      ], (f) => f());
    };
    switch (act) {
      case "loan": case "service": return play({ type: "action", card: id });
      case "debt":
        return pick(`${esc(c.name)}: choose a player`, "They pay you £5m.",
          opps.map((p) => oppOpt(p, p.id)), (t) => play({ type: "action", card: id, target: t }));
      case "rentA": case "rentB": case "rentC": case "rentD": case "rentE": {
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
        const sets = meP().sets.filter((x) => E.isComplete(x) && (act === "approval" ? x.approval == null : x.approval != null && x.penthouse == null));
        return pick(`Add ${esc(c.name)} to…`, `Rent rises by £${act === "approval" ? BG.APPROVAL_RENT : BG.PENTHOUSE_RENT}m.`,
          sets.map((x) => ({ label: GROUPS[x.group].name, g: GROUPS[x.group].color, right: `£${E.rentOf(x)}m → £${E.rentOf(x) + (act === "approval" ? BG.APPROVAL_RENT : BG.PENTHOUSE_RENT)}m`, v: x.sid })),
          (sid) => play({ type: "action", card: id, sid }));
      }
    }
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
    openSheet(`<h2>Cash £${E.cashTotal(p)}m · bank £${E.bankTotal(p)}m</h2><p class="sub">Only cash cards count towards the £20m goal. Banked action cards still pay debts, and when amounts tie they're paid out before your cash.</p>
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
      openSheet(`<h2>${title}</h2><p class="sub">${sub}</p><div class="row">${cardHTML(A.card, { div: true })}<div><p class="sub">${pr.countering ? "Play another Planning Objection to cancel their block, or accept it." : "Play a Planning Objection to cancel it, or let it go ahead. The other player can answer with their own Objection."}</p></div></div>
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
      if (won) confetti();
      sh.querySelector("[data-again]").addEventListener("click", () => { closeSheet(true); startGame(lastOpts, false); });
      sh.querySelector("[data-menu]").addEventListener("click", () => { closeSheet(true); showStart(); });
    }, true);
  }

  // ---------- rules & log ----------
  // ---------- help: basics, card glossary, groups ----------
  const CAT = [
    ["Defence", ["objection"]],
    ["Take property", ["gazump", "swap", "compulsory"]],
    ["Collect money", ["rentA", "rentB", "rentC", "rentD", "rentE", "rentOne", "review", "debt", "service"]],
    ["Build", ["approval", "penthouse"]],
    ["Draw cards", ["loan"]],
  ];
  const TIP = {
    objection: "Hold it rather than banking it, and save it for a Compulsory Purchase or a big rent. If they answer with their own Objection, the action goes ahead.",
    gazump: "Take the card that completes one of your sets, or the one that stops a rival finishing theirs.",
    swap: "Give away a stray card you can't use for one that completes a set.",
    compulsory: "The biggest swing in the game: one card moves a whole development, upgrades included. Check who might still hold an Objection.",
    debt: "Aim at whoever has the most cash: debts come out of the bank first.",
    service: "Best when everyone has something in the bank.",
    rentA: "Southside is the quickest set to finish; Prime has the biggest rents. Add a Rent Review to double it.",
    rentB: "Cheap groups, but it charges every player. Add a Rent Review to double it.",
    rentC: "Docklands and Riverside rents climb fast once complete. Add a Rent Review to double it.",
    rentD: "Tech City and West End reach £6m–£7m when complete. Add a Rent Review to double it.",
    rentE: "Royal Borough reaches £8m when complete. Add a Rent Review to double it.",
    rentOne: "Works with any of your sets. Choose the player with the most cash.",
    review: "It costs an extra play, so play the rent card with plays to spare. Pair it with rent on a completed or upgraded development.",
    loan: "Play it early in your turn so you have more cards to choose from.",
    approval: "+£3m rent on a completed development. If the set is broken up, the card goes back to the owner's bank.",
    penthouse: "+£4m rent on a completed development. Stacks with Planning Approval for +£7m.",
  };
  const BLOCKABLE = new Set(["gazump", "swap", "compulsory", "debt", "service", "rentA", "rentB", "rentC", "rentD", "rentE", "rentOne"]);
  const firstCard = (f) => CARDS.find(f).id;
  function glossRow(id, name, badges, what, tip, key) {
    return `<div class="gl" data-k="${esc((key || name + " " + what + " " + (tip || "")).toLowerCase())}">${cardHTML(id, { div: true, sm: true })}
      <div class="gl-t"><b>${esc(name)}</b><div class="gl-b">${badges.map((b) => `<span class="${b[1] || ""}">${esc(b[0])}</span>`).join("")}</div>
      <p>${esc(what)}</p>${tip ? `<p class="tip">${esc(tip)}</p>` : ""}</div></div>`;
  }
  const fig = (src, cap, alt, phoneSrc) => `<figure class="shot">${phoneSrc ? `<picture><source media="(max-width: 760px)" srcset="img/help/${phoneSrc}.webp">` : ""}<img src="img/help/${src}.webp" alt="${esc(alt)}" loading="lazy">${phoneSrc ? "</picture>" : ""}${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;
  const keys = (list) => `<ol class="keys">${list.map((t, i) => `<li><span>${i + 1}</span><div>${t}</div></li>`).join("")}</ol>`;
  function helpCards() {
    const basics = [
      glossRow(firstCard((c) => c.kind === "money" && c.value === 5), "Cash", [["24 cards"], ["£1m–£5m"]], "Bank it. Cash cards are the only cards that count towards your £20m goal. Banked cards pay your debts.", "Bank cash early: debts come out of your bank first, so a bigger bank also protects your properties."),
      glossRow(firstCard((c) => c.kind === "prop" && c.group === 6), "Property", [["25 cards"], ["9 groups"]], "Place it in front of you to build a development. A group's card count completes it. Properties can't be banked; their value is used only when you pay in property.", "Collect the groups you can finish soonest. Two-card groups (Southside, Prime) complete fastest."),
      glossRow(firstCard((c) => c.kind === "wild" && !c.any), "Wildcard", [["6 cards"]], "Counts as either of its two groups. You can move it between them on your turn for free.", "Keep it flexible: move it to whichever set it completes."),
      glossRow(firstCard((c) => c.any), "Any group wildcard", [["2 cards"], ["£0m"]], "Counts as any group, but has no cash value and can't complete a development on its own.", "Use it to finish a set you're one card short of."),
    ].join("");
    const CAT_SHOT = {
      "Defence": fig("block", "When someone targets you and you hold a Planning Objection, you're asked whether to block.", "The Block it? prompt"),
      "Take property": fig("gazump", "Gazumped: pick any property that isn't part of a completed development.", "Choosing a property to take"),
      "Collect money": fig("rent", "Rent Day: choose which of your sets to charge rent for. Everyone else pays.", "Choosing a set to charge rent for"),
    };
    const acts = CAT.map(([cat, keys]) => `<div class="sect">${cat}</div>` + (CAT_SHOT[cat] ? `<div class="gfig">${CAT_SHOT[cat]}</div>` : "") + keys.map((k) => {
      const a = ACTIONS[k];
      const badges = [["×" + a.n], ["Bank £" + a.v + "m"]];
      if (BLOCKABLE.has(k)) badges.push(["Can be blocked", "blk"]);
      if (k === "review") badges.push(["Uses a play"]);
      return glossRow(firstCard((c) => c.act === k), a.name, badges, a.text, TIP[k], [a.name, a.short, a.text, TIP[k], cat, ...badges.map((b) => b[0])].join(" "));
    }).join("")).join("");
    return `<div class="gfig">${fig("cards", "", "Five example cards, numbered")}
      ${keys(["The group's colour and code (West End). Collect the whole group to complete a development.", "What the card is worth if you bank it or pay with it.", "Rent for 1, 2 and 3 cards. The ✓ marks the number that completes the set.",
        "A wildcard counts as either of its two groups.", "Cash: bank it. Only cash counts towards the £20m.", "A Rent Day charges everyone, for one of your sets in its two groups.", "Action cards: the icon and colour show what kind of action it is."])}</div>
      <input class="gl-q" id="glq" type="search" placeholder="Search cards" aria-label="Search cards">
      <div id="glList"><div class="sect">Basics</div>${basics}${acts}<p class="empty hidden" id="glNone">No cards match.</p></div>
      <p class="note">Every action card can be banked for its value instead of played. Banked action cards pay debts but don't count towards the £20m.</p>`;
  }
  function helpBasics() {
    return `<p class="sub">Be the first to own <b>3 completed developments</b> in different groups <b>and</b> have <b>£20m in cash cards</b> in your bank at the same time.</p>
      <h3>The table</h3>
      ${fig("table", "", "The game table, numbered", "table-phone")}
      ${keys(["Your opponents sit around the table and play in turn: left, top, then right. Tap a seat to see their developments, bank and last turn.",
        "The middle of the table shows the last card played, who played it and what it did.",
        "Your seat: developments completed and cash towards £20m. Tap the cash for your bank.",
        "Your developments. Tap one for its rent, or to move a wildcard.",
        "Your hand. Tap a card to see what you can do with it.",
        "End your turn when you're done. The dots show how many plays you have left."])}
      <h3>Whose turn is it?</h3>
      ${fig("turn", "", "An opponent's turn")}
      ${keys(["The player whose turn it is glows and shows Playing. A banner with their name crosses the table as each turn starts.", "The header always names whose turn it is.", "Each card they play flies from their seat to the middle and stays there until the next play. A red outline and Targets you mean it's aimed at you."])}
      <p>Too fast or too slow? Change <b>Game speed</b> in the menu (top left).</p>
      <h3>Your turn</h3><ul><li>Draw 2 cards (5 if your hand is empty).</li><li>Make up to 3 plays: bank a card, place a property or play an action.</li><li>Moving a wildcard between its groups is free.</li><li>End your turn with 7 cards or fewer. On the game's opening turn the first player draws 1 card and makes 2 plays.</li></ul>
      <div class="shots2">${fig("play", "Tap a card to see your options.", "Options for a card")}${fig("rent", "Then choose how to play it, here which set to charge rent for.", "Choosing a set to charge rent for")}</div>
      <h3>Paying</h3><ul><li>Debts come out of your bank first; when amounts tie, action cards go before cash.</li><li>If your bank can't cover a debt, you pay the rest in properties of your choice. No change is given.</li><li>Cards in your hand are never taken. If a development is broken up, its upgrades go to the owner's bank.</li></ul>
      ${fig("pay", "When your bank runs out you choose which properties to pay with.", "Paying in property")}
      <h3>Blocking</h3><ul><li>When someone targets you and you hold a Planning Objection, you're asked whether to block. They can answer with their own, and so on.</li></ul>
      ${fig("block", "", "The Block it? prompt")}
      <p class="note">${BG.DECK_IDS.length} cards: 24 cash (£64m), 25 properties, 8 wildcards and ${CARDS.filter((c) => c.kind === "action").length} actions. The Card glossary lists them all.</p>`;
  }
  function helpGroups() {
    return `<p class="sub">Rent shown for 1, 2 and 3 cards. A completed development can also take Planning Approval (+£3m) and a Penthouse (+£4m).</p>` +
      GROUPS.map((g) => `<div class="gg" style="--g:${g.color}"><div class="gg-h"><span class="pill full" style="--g:${g.color}">${g.code}</span><b>${g.name}</b><span class="r">${g.size} cards</span></div>
        <div class="gg-r">${g.rents.map((r, i) => `<span>${i + 1} card${i ? "s" : ""}<b>£${r}m</b></span>`).join("")}</div>
        <p>${g.deck.join(", ")}</p></div>`).join("");
  }
  function showHelp(tab = "basics") {
    const tabs = [["basics", "How to play"], ["cards", "Card glossary"], ["groups", "Groups"]];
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
        sh.querySelectorAll("#glList .sect, #glList .gfig").forEach((h) => h.classList.toggle("hidden", !!v));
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
    const sp = speedKey(), order = ["slow", "normal", "fast"];
    openSheet(`<h2>Menu</h2><div class="opts">
      <button class="opt top" data-a="rules">How to play<small>The table, your turn, paying and blocking, with screenshots</small></button>
      <button class="opt top" data-a="cards">Card glossary<small>Every card and what it does</small></button>
      <button class="opt" data-a="resume">Resume</button>
      <button class="opt" data-a="speed">Game speed<small>How long each AI play stays on the table</small><span class="r">${SPEED_NAME[sp]}</span></button>
      <button class="opt" data-a="quit">Leave game<small>Your game is saved. Continue it from the start screen.</small></button></div>`, (sh) => {
      sh.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => {
        const a = b.dataset.a;
        if (a === "resume") closeSheet();
        if (a === "speed") { store.set("speed", order[(order.indexOf(sp) + 1) % 3]); showMenu(); }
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
    $("#btnContinue").classList.toggle("hidden", !(saved && saved.v === 3 && saved.winner == null));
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
    if (!saved || saved.v !== 3) return;
    S = saved; S.events = []; winShown = false; seenHand = new Set(); lastTurnShown = S.turnCount;
    lastOpts = { opps: S.players.length - 1, level: S.players[1].level, name: S.players[0].name };
    enterGame();
  });
  $("#btnRules0").addEventListener("click", showRules);
  $("#btnCards0").addEventListener("click", () => showHelp("cards"));

  // ---------- game screen wiring (delegated) ----------
  $("#hand").addEventListener("click", (e) => { const b = e.target.closest(".card"); if (b) cardFlow(+b.dataset.id); });
  $("#mySets").addEventListener("click", (e) => { const b = e.target.closest(".set"); if (b) setFlow(+b.dataset.sid, ME); });
  $("#table").addEventListener("click", (e) => {
    const b = e.target.closest("[data-opp]"); if (b) return oppFlow(+b.dataset.opp);
    if (e.target.closest("#gBank")) bankFlow(); else if (e.target.closest("#gDev")) showRules();
  });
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
  window.BG27 = { get state() { return S; }, set state(v) { S = v; }, act, cardHTML, seenHand: (ids) => { seenHand = new Set(ids); }, startGame, render, cardFlow, actionFlow, showPrompt, showWin, showHelp, showPlay, banner, stop: () => clearTimeout(timer) };
}
