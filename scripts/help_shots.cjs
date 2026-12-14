// Builds the screenshots used in How to play and the Card glossary (img/help/*.webp).
// Needs a local server on :8765 (python3 -m http.server 8765) and Playwright. Run: node scripts/help_shots.cjs
const { chromium, devices } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const OUT = path.join(__dirname, "..", "img", "help");
const TMP = fs.mkdtempSync("/tmp/bg27shots-");
fs.mkdirSync(OUT, { recursive: true });

// Runs in the page: a mid-game table with three opponents.
function stage(opts) {
  const { BG, BG27 } = window, E = BG.E;
  localStorage.setItem("bg27.speed", '"fast"');
  localStorage.setItem("bg27.sound", "false");
  BG27.startGame({ opps: opts.opps || 3, level: "normal", name: "You" }, false);
  BG27.stop();
  const S = BG27.state;
  const id = (name) => BG.CARDS.find((c) => c.name === name && !S._used.has(c.id) && (S._used.add(c.id), true)).id;
  const cash = (v) => BG.CARDS.find((c) => c.kind === "money" && c.value === v && !S._used.has(c.id) && (S._used.add(c.id), true)).id;
  const act = (a) => BG.CARDS.find((c) => c.act === a && !S._used.has(c.id) && (S._used.add(c.id), true)).id;
  S._used = new Set();
  let sid = 1;
  const set = (g, names, ups = {}) => ({ sid: sid++, group: g, cards: names.map(id), approval: ups.a ? act("approval") : null, penthouse: null });
  const P = S.players;
  P.forEach((p) => { p.hand = []; p.bank = []; p.sets = []; });
  P[0].sets = [set(0, ["Peckham", "Brixton"]), set(3, ["Canary Wharf", "Greenwich"])];
  P[0].bank = [cash(5), cash(3), cash(2)];
  P[0].hand = (opts.hand || ["Royal Docks", "@rentC", "@gazump", "$4", "@review", "Hackney"]).map((x) => x[0] === "@" ? act(x.slice(1)) : x[0] === "$" ? cash(+x.slice(1)) : id(x));
  P[1].sets = [set(4, ["Battersea", "Vauxhall"]), set(1, ["Bethnal Green"])];
  P[1].bank = [cash(4), cash(1)];
  P[1].hand = [act("loan"), act("objection"), cash(2), act("debt")];
  if (P[2]) { P[2].sets = [set(6, ["Soho", "Covent Garden", "Marylebone"]), set(7, ["Belgravia"])]; P[2].bank = [cash(5), cash(3), cash(1)]; P[2].hand = [act("loan"), cash(2), act("swap")]; }
  if (P[3]) { P[3].sets = [set(2, ["Camden", "Islington"]), set(5, ["Shoreditch"])]; P[3].bank = [cash(4), cash(2)]; P[3].hand = [act("loan"), act("service"), cash(1), act("approval"), act("rentOne")]; }
  S.nextSid = sid;
  S.deck = S.deck.filter((x) => !S._used.has(x));
  delete S._used;
  S.turn = opts.turn != null ? opts.turn : 0; S.plays = opts.plays != null ? opts.plays : 1; S.round = 4; S.turnCount = 13;
  S.prompt = null; S.action = null; S.events = [];
  S.log = [{ t: "Priya banked £2m.", p: 3, n: 12 }, { t: "You drew 2 cards.", p: 0, n: 13 }, { t: "You placed Greenwich in Docklands.", p: 0, n: 13 }];
  BG27.seenHand(P[0].hand);
  const step = (card, verb, detail, targets, res, cost = 1) => ({ card, verb, detail, targets: targets || [], res: res || [], cost });
  const prev = P[3] ? { pid: 3, steps: [step(P[3].bank[1], "Banked"), step(P[3].sets[1].cards[0], "Placed", "Tech City · 1/3")] } : null;
  BG27.stageSet({ pid: 0, drew: 2, cur: 0, steps: [step(P[0].sets[1].cards[1], "Placed", "Docklands · 2/3")] }, prev);
  BG27.state.events = [];
  return true;
}
// Numbered markers on top of elements: [selector, n, x (0..1 across the element), y]
function mark(list) {
  document.querySelectorAll(".mk").forEach((m) => m.remove());
  for (const [sel, n, fx = 0, fy = 0] of list) {
    const el = document.querySelector(sel); if (!el) continue;
    const r = el.getBoundingClientRect();
    const m = document.createElement("div");
    m.className = "mk"; m.textContent = n;
    m.style.left = r.left + r.width * fx - 14 + "px"; m.style.top = r.top + r.height * fy - 14 + "px"; m.style.position = "fixed";
    document.body.appendChild(m);
  }
}

async function shot(pg, name, clip) {
  const png = path.join(TMP, name + ".png");
  await pg.screenshot({ path: png, clip });
  const webp = path.join(OUT, name + ".webp");
  execFileSync("python3", ["-c", `from PIL import Image; im = Image.open("${png}").convert("RGB"); im.save("${webp}", "WEBP", quality=82, method=6)`]);
  console.log(name, Math.round(fs.statSync(webp).size / 1024) + " KB");
}
const sheetClip = async (pg, pad = 16) => {
  const r = await pg.evaluate(() => { const b = document.querySelector("#sheet").getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
  return { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + pad * 2, height: r.height + pad * 2 };
};

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // ---- desktop table ----
  let ctx = await b.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1.25 });
  let pg = await ctx.newPage();
  pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto("http://localhost:8765/?shots");
  await pg.evaluate(stage, {});
  await pg.waitForTimeout(900);
  await pg.evaluate(mark, [["#opps .opp", 1, 0, 0], ["#stage", 2, 0, 0], ["#goals", 3, 0, 0], ["#mySets", 4, 0, 0], ["#hand", 5, 0, .1], ["#btnEnd", 6, 0, 0]]);
  await shot(pg, "table");

  // whose turn: an AI seat glowing, with the banner
  await pg.evaluate(() => { document.querySelectorAll(".mk").forEach((m) => m.remove()); const S = BG27.state, P = S.players; S.turn = 2; S.plays = 2;
    const st = (card, verb, detail, targets, res) => ({ card, verb, detail, targets: targets || [], res: res || [], cost: 1 });
    BG27.stageSet({ pid: 2, drew: 2, cur: 1, steps: [st(P[2].sets[0].cards[2], "Placed", "West End · 3/3 complete"),
      st(BG.CARDS.find((c) => c.act === "rentD").id, "Played", "For West End: £6m from everyone", [0, 1, 3], [{ c: "minus", t: "You paid £6m to Priya" }, { c: "", t: "Ava paid Priya £5m" }, { c: "blk", t: "Hugo played a Planning Objection" }])] },
      { pid: 1, steps: [st(P[1].bank[0], "Banked"), st(P[1].sets[0].cards[1], "Placed", "Southside · 2/2 complete")] }); });
  await pg.waitForTimeout(700);
  await pg.evaluate(mark, [["#opps .opp.active", 1, 0, 0], [".tpill", 2, -.04, .5], ["#stCard", 3, 0, 0], ["#stRes", 4, -.04, 0], ["#stSteps", 5, 0, 0], ["[data-st=pause]", 6, 0, 0]]);
  await shot(pg, "turn", { x: 0, y: 0, width: 1280, height: 500 });

  // playing a card from your hand
  await pg.evaluate(() => { document.querySelectorAll(".mk").forEach((m) => m.remove()); const S = BG27.state; S.turn = 0; S.plays = 1; BG27.render(); BG27.cardFlow(S.players[0].hand[1]); });
  await pg.waitForTimeout(500);
  await shot(pg, "play", await sheetClip(pg));
  // choosing what to charge rent for
  await pg.evaluate(() => { const S = BG27.state; BG27.actionFlow(S.players[0].hand[1]); });
  await pg.waitForTimeout(500);
  await shot(pg, "rent", await sheetClip(pg));
  // taking a property
  await pg.evaluate(() => { const S = BG27.state; BG27.actionFlow(S.players[0].hand[2]); });
  await pg.waitForTimeout(500);
  await shot(pg, "gazump", await sheetClip(pg));

  // being targeted: block it?
  await pg.evaluate(() => {
    document.querySelector("#sheet").classList.add("hidden"); document.querySelector("#scrim").classList.add("hidden");
    const S = BG27.state, oid = BG.CARDS.find((c) => c.act === "objection" && !S.players.some((p) => p.hand.includes(c.id) || p.bank.includes(c.id))).id;
    S.players[0].hand.push(oid); S.deck = S.deck.filter((x) => x !== oid);
    S.turn = 1; S.plays = 0;
    const debt = S.players[1].hand.find((x) => BG.CARDS[x].act === "debt");
    BG.E.apply(S, 1, { type: "action", card: debt, target: 0 }); S.events = [];
    BG27.seenHand(S.players[0].hand); BG27.stageSet({ pid: 1, drew: 2, cur: 0, steps: [{ card: debt, verb: "Played", detail: "On You (£5m)", targets: [0], res: [], cost: 1 }] }); BG27.showPrompt();
  });
  await pg.waitForTimeout(600);
  await shot(pg, "block", await sheetClip(pg));

  // paying in property when the bank runs out
  await pg.evaluate(() => {
    BG27.startGame({ opps: 3, level: "normal", name: "You" }, false); BG27.stop();
    document.querySelector("#sheet").classList.add("hidden"); document.querySelector("#scrim").classList.add("hidden");
  });
  await pg.evaluate(stage, {});
  await pg.evaluate(() => {
    const S = BG27.state; S.players[0].bank = [BG.CARDS.find((c) => c.kind === "money" && c.value === 2).id];
    S.turn = 1; S.plays = 0;
    const debt = S.players[1].hand.find((x) => BG.CARDS[x].act === "debt");
    BG.E.apply(S, 1, { type: "action", card: debt, target: 0 }); S.events = [];
    BG27.render(); BG27.showPrompt();
  });
  await pg.waitForTimeout(600);
  await shot(pg, "pay", await sheetClip(pg));

  // reading a card: four cards side by side
  await pg.evaluate(() => {
    document.querySelector("#sheet").classList.add("hidden"); document.querySelector("#scrim").classList.add("hidden");
    const st = document.createElement("div");
    st.id = "cardsShow"; st.style.cssText = "position:fixed;inset:0;z-index:50;background:#0E1020;display:flex;gap:44px;align-items:center;justify-content:center;--cw:150px;--ch:210px";
    const f = (p) => BG.CARDS.find(p).id;
    st.innerHTML = [f((c) => c.name === "Soho"), f((c) => c.kind === "wild" && !c.any && c.groups[0] === 4), f((c) => c.kind === "money" && c.value === 3), f((c) => c.act === "rentC"), f((c) => c.act === "gazump")].map((id) => BG27.cardHTML(id, { div: true })).join("");
    st.querySelectorAll(".card").forEach((c, i) => { c.id = "c" + i; c.style.fontSize = "1.4em"; });
    document.body.appendChild(st);
  });
  await pg.waitForTimeout(300);
  await pg.evaluate(mark, [["#c0 .band", 1, -.08, .5], ["#c0 .val", 2, .5, -.9], ["#c0 .rents", 3, -.08, .5], ["#c1 .band", 4, -.08, .5], ["#c2", 5, -.08, .5], ["#c3 .band", 6, -.08, .5], ["#c4 .glyph", 7, 1.9, .5]]);
  const cr = await pg.evaluate(() => { const r = [...document.querySelectorAll("#cardsShow .card")].map((c) => c.getBoundingClientRect()); return { x: r[0].x - 40, y: r[0].y - 40, width: r[4].right - r[0].x + 80, height: r[0].height + 80 }; });
  await shot(pg, "cards", cr);
  await ctx.close();

  // ---- phone table ----
  ctx = await b.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 2 });
  pg = await ctx.newPage();
  pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto("http://localhost:8765/?shots");
  await pg.evaluate(stage, {});
  await pg.waitForTimeout(900);
  await pg.evaluate(mark, [["#opps .opp", 1, 0, 0], ["#stage", 2, 0, 0], ["#goals", 3, 0, 0], ["#mySets", 4, 0, 0], ["#hand", 5, 0, .1], ["#btnEnd", 6, 0, 0]]);
  await shot(pg, "table-phone");
  await ctx.close();

  await b.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  if (errs.length) { console.error("page errors:", errs); process.exit(1); }
})();
