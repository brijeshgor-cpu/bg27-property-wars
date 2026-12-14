/* BG27 Property Wars: card data. Plain script; attaches to globalThis.BG. */
(function (G) {
  const BG = (G.BG = G.BG || {});

  // Ten development groups, cheapest to most expensive, plus Transport and Utilities.
  // size: cards to complete · rents: rent with 1..size cards · value: bank value of a card
  // noBuild: Planning Approval and Penthouse can't be added.
  const GROUPS = [
    { key: "ss", code: "SS", name: "Southside",  color: "#2EC4B6", size: 2, rents: [1, 2],    value: 1,
      deck: ["Peckham", "Brixton"] },
    { key: "ee", code: "EE", name: "East End",   color: "#A6D94B", size: 3, rents: [1, 2, 3], value: 1,
      deck: ["Hackney", "Bethnal Green", "Walthamstow"] },
    { key: "ns", code: "NS", name: "Northside",  color: "#FF7A59", size: 3, rents: [1, 2, 4], value: 2,
      deck: ["Camden", "Islington", "Highbury"] },
    { key: "dl", code: "DL", name: "Docklands",  color: "#4FC3F7", size: 3, rents: [1, 3, 5], value: 2,
      deck: ["Canary Wharf", "Royal Docks", "Greenwich"] },
    { key: "rs", code: "RS", name: "Riverside",  color: "#A07CFF", size: 3, rents: [2, 3, 6], value: 3,
      deck: ["Battersea", "Nine Elms", "Vauxhall"] },
    { key: "tc", code: "TC", name: "Tech City",  color: "#FF5CA8", size: 3, rents: [2, 4, 6], value: 3,
      deck: ["Shoreditch", "Old Street", "Hoxton"] },
    { key: "we", code: "WE", name: "West End",   color: "#F5B83D", size: 3, rents: [2, 4, 7], value: 4,
      deck: ["Soho", "Covent Garden", "Marylebone"] },
    { key: "pr", code: "PR", name: "Prime",      color: "#E5484D", size: 2, rents: [3, 8],    value: 4,
      deck: ["Belgravia", "Knightsbridge"] },
    { key: "lt", code: "LT", name: "Transport",  color: "#8A9BB0", size: 4, rents: [1, 2, 3, 4], value: 2, noBuild: true,
      deck: ["King's Cross", "Paddington", "Waterloo", "Liverpool Street"] },
    { key: "ut", code: "UT", name: "Utilities",  color: "#C8A27A", size: 2, rents: [1, 2],    value: 2, noBuild: true,
      deck: ["Waterworks", "Power Station"] },
  ];

  // Action cards. n = copies, v = bank value. target: none | one | all | self-set.
  // Same effects and counts as the classic deal-style deck, with BG27's own names.
  const ACTIONS = {
    objection:  { n: 3, v: 4, name: "Planning Objection", short: "Block an action against you",
      text: "Play when another player's action targets you to cancel it. They can answer with their own Objection." },
    gazump:     { n: 3, v: 3, name: "Gazumped", short: "Take 1 property",
      text: "Take one property from another player. It can't be part of a completed development." },
    swap:       { n: 3, v: 3, name: "Land Swap", short: "Swap 1 property",
      text: "Swap one of your properties for one of another player's. Neither can be in a completed development." },
    compulsory: { n: 2, v: 5, name: "Compulsory Purchase", short: "Take a development",
      text: "Take a completed development from another player, with its upgrades." },
    debt:       { n: 3, v: 3, name: "Bailiff Notice", short: "1 player pays £5m",
      text: "Choose a player. They pay you £5m." },
    service:    { n: 3, v: 2, name: "Service Charge", short: "Everyone pays £2m",
      text: "Every other player pays you £2m." },
    rentA:      { n: 2, v: 1, name: "Rent Day: SS / EE", rent: "all", band: [0, 1], short: "Rent from all · Southside or East End" },
    rentB:      { n: 2, v: 1, name: "Rent Day: NS / DL", rent: "all", band: [2, 3], short: "Rent from all · Northside or Docklands" },
    rentC:      { n: 2, v: 1, name: "Rent Day: RS / TC", rent: "all", band: [4, 5], short: "Rent from all · Riverside or Tech City" },
    rentD:      { n: 2, v: 1, name: "Rent Day: WE / PR", rent: "all", band: [6, 7], short: "Rent from all · West End or Prime" },
    rentE:      { n: 2, v: 1, name: "Rent Day: LT / UT", rent: "all", band: [8, 9], short: "Rent from all · Transport or Utilities" },
    rentOne:    { n: 3, v: 3, name: "Rent Notice", rent: "one", band: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], short: "Rent from 1 · any group",
      text: "Choose one player. They pay you rent for any one of your developments." },
    review:     { n: 2, v: 1, name: "Rent Review", short: "Double a rent",
      text: "Play with a rent card to double the rent. It uses one of your plays." },
    loan:       { n: 10, v: 1, name: "Bridging Loan", short: "Draw 2 cards",
      text: "Draw 2 cards." },
    approval:   { n: 3, v: 3, name: "Planning Approval", short: "+£3m rent on a development",
      text: "Add to one of your completed developments (not Transport or Utilities): its rent rises by £3m." },
    penthouse:  { n: 2, v: 4, name: "Penthouse", short: "+£4m rent (needs Approval)",
      text: "Add to a completed development that already has Planning Approval (not Transport or Utilities): its rent rises by £4m." },
  };


  // 20 cash cards, £57m in all.
  const MONEY = [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]];
  // Two-group rent cards charge everyone; their text is built from the groups.
  Object.values(ACTIONS).forEach((a) => { if (a.rent === "all") a.text = "Every other player pays you rent for one of your " + a.band.map((g) => GROUPS[g].name).join(" or ") + " developments."; });

  // Two-group wildcards: [groupA, groupB, value].
  const WILDS = [[2, 3, 2], [2, 3, 2], [1, 0, 1], [1, 8, 4], [7, 6, 4], [8, 6, 4], [4, 5, 3], [4, 5, 3], [9, 8, 2]];
  const ANY_WILDS = 2;

  const CARDS = [];
  const add = (c) => { c.id = CARDS.length; CARDS.push(c); return c.id; };
  const DECK = [];

  MONEY.forEach(([v, n]) => { for (let i = 0; i < n; i++) DECK.push(add({ kind: "money", name: "£" + v + "m", value: v })); });
  GROUPS.forEach((g, gi) => {
    g.deck.forEach((nm) => DECK.push(add({ kind: "prop", name: nm, group: gi, value: g.value })));
  });
  WILDS.forEach(([a, b, v]) => DECK.push(add({ kind: "wild", name: GROUPS[a].code + " / " + GROUPS[b].code, groups: [a, b], value: v })));
  for (let i = 0; i < ANY_WILDS; i++) DECK.push(add({ kind: "wild", name: "Any group", groups: GROUPS.map((_, i) => i), value: 0, any: true }));
  Object.entries(ACTIONS).forEach(([act, a]) => { for (let i = 0; i < a.n; i++) DECK.push(add({ kind: "action", act, name: a.name, value: a.v })); });

  BG.GROUPS = GROUPS;
  BG.ACTIONS = ACTIONS;
  BG.CARDS = CARDS;
  BG.DECK_IDS = DECK;
  BG.WIN_CASH = 20;
  BG.WIN_SETS = 3;
  BG.HAND_LIMIT = 7;
  BG.PLAYS = 3;
  BG.APPROVAL_RENT = 3;
  BG.PENTHOUSE_RENT = 4;
})(typeof window !== "undefined" ? window : globalThis);
