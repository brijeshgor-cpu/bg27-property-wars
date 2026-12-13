/* BG27 Property Wars: card data. Plain script; attaches to globalThis.BG. */
(function (G) {
  const BG = (G.BG = G.BG || {});

  // Nine development groups, cheapest to most expensive.
  // size: cards to complete · rents: rent with 1..size cards · value: bank value of a card · price: market price
  const GROUPS = [
    { key: "ss", code: "SS", name: "Southside",     color: "#B07A52", size: 2, rents: [1, 2],    value: 1, price: 2,
      deck: ["Peckham", "Brixton"], market: ["Rye Lane", "Coldharbour Lane"] },
    { key: "ee", code: "EE", name: "East End",      color: "#7DB9E3", size: 3, rents: [1, 2, 3], value: 1, price: 2,
      deck: ["Hackney", "Bethnal Green", "Walthamstow"], market: ["Brick Lane", "Columbia Road"] },
    { key: "ns", code: "NS", name: "Northside",     color: "#D873AE", size: 3, rents: [1, 2, 4], value: 2, price: 3,
      deck: ["Camden", "Islington", "Highbury"], market: ["Upper Street", "Parkway"] },
    { key: "dl", code: "DL", name: "Docklands",     color: "#F08F3C", size: 3, rents: [1, 3, 5], value: 2, price: 3,
      deck: ["Canary Wharf", "Royal Docks", "Greenwich"], market: ["Wapping High Street", "Marsh Wall"] },
    { key: "rs", code: "RS", name: "Riverside",     color: "#EF5350", size: 3, rents: [2, 3, 6], value: 3, price: 4,
      deck: ["Battersea", "Nine Elms", "Vauxhall"], market: ["Albert Embankment", "Queenstown Road"] },
    { key: "tc", code: "TC", name: "Tech City",     color: "#E9C64A", size: 3, rents: [2, 4, 6], value: 3, price: 4,
      deck: ["Shoreditch", "Old Street", "King's Cross"], market: ["Curtain Road", "Granary Square"] },
    { key: "we", code: "WE", name: "West End",      color: "#3DB884", size: 3, rents: [2, 4, 7], value: 3, price: 4,
      deck: ["Soho", "Covent Garden", "Marylebone"], market: ["Carnaby Street", "Seven Dials"] },
    { key: "rb", code: "RB", name: "Royal Borough", color: "#5E80FA", size: 3, rents: [3, 5, 8], value: 4, price: 5,
      deck: ["Kensington", "Chelsea", "Knightsbridge"], market: ["King's Road", "Sloane Square"] },
    { key: "pr", code: "PR", name: "Prime",         color: "#C9CFD8", size: 2, rents: [4, 8],    value: 4, price: 5,
      deck: ["Belgravia", "St James's"], market: ["Eaton Square", "Mount Street"] },
  ];

  // Action cards. n = copies, v = bank value. target: none | one | all | self-set.
  const ACTIONS = {
    objection:  { n: 3, v: 4, name: "Planning Objection", short: "Block an action against you",
      text: "Play when another player's action targets you to cancel it. They can answer with their own Objection." },
    gazump:     { n: 3, v: 3, name: "Gazumped", short: "Take 1 property",
      text: "Take one property from another player. It can't be part of a completed development." },
    swap:       { n: 3, v: 3, name: "Land Swap", short: "Swap 1 property",
      text: "Swap one of your properties for one of another player's. Neither can be in a completed development." },
    compulsory: { n: 2, v: 5, name: "Compulsory Purchase", short: "Take a development",
      text: "Take a completed development from another player, with its upgrades." },
    debt:       { n: 3, v: 3, name: "Debt Collector", short: "1 player pays £5m",
      text: "Choose a player. They pay you £5m." },
    service:    { n: 3, v: 2, name: "Service Charge", short: "Everyone pays £2m",
      text: "Every other player pays you £2m." },
    tax:        { n: 2, v: 3, name: "Tax Audit", short: "1 player pays £3m from bank",
      text: "Choose a player. They pay you £3m from their bank only. If they have less, they pay all of it." },
    rentOuter:  { n: 4, v: 1, name: "Rent Day: Outer", short: "Rent from all · SS EE NS DL",
      text: "Every other player pays you rent for one of your Southside, East End, Northside or Docklands developments.", band: [0, 1, 2, 3] },
    rentInner:  { n: 4, v: 1, name: "Rent Day: Inner", short: "Rent from all · RS TC WE RB PR",
      text: "Every other player pays you rent for one of your Riverside, Tech City, West End, Royal Borough or Prime developments.", band: [4, 5, 6, 7, 8] },
    rentOne:    { n: 3, v: 3, name: "Rent Notice", short: "Rent from 1 · any group",
      text: "Choose one player. They pay you rent for any one of your developments.", band: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
    review:     { n: 2, v: 1, name: "Rent Review", short: "Double a rent",
      text: "Play with a rent card to double the rent. It doesn't use a play." },
    loan:       { n: 6, v: 1, name: "Bridging Loan", short: "Draw 2 cards",
      text: "Draw 2 cards." },
    crash:      { n: 2, v: 2, name: "Market Crash", short: "New listings, −£2m",
      text: "Replace all market listings with new ones. For the rest of your turn, market properties cost £2m less (minimum £1m)." },
    approval:   { n: 3, v: 3, name: "Planning Approval", short: "+£3m rent on a development",
      text: "Add to one of your completed developments: its rent rises by £3m." },
    penthouse:  { n: 2, v: 4, name: "Penthouse", short: "+£4m rent on a development",
      text: "Add to any completed development without one: its rent rises by £4m. It can sit alongside Planning Approval." },
  };

  const MONEY = [[1, 6], [2, 6], [3, 5], [4, 4], [5, 3]];
  // Two-group wildcards: [groupA, groupB]; value is the higher group's value.
  const WILDS = [[0, 1], [2, 3], [3, 4], [4, 5], [6, 7], [7, 8]];
  const ANY_WILDS = 2;

  const CARDS = [];
  const add = (c) => { c.id = CARDS.length; CARDS.push(c); return c.id; };
  const DECK = [], MARKET = [];

  MONEY.forEach(([v, n]) => { for (let i = 0; i < n; i++) DECK.push(add({ kind: "money", name: "£" + v + "m", value: v })); });
  GROUPS.forEach((g, gi) => {
    g.deck.forEach((nm) => DECK.push(add({ kind: "prop", name: nm, group: gi, value: g.value })));
    g.market.forEach((nm) => MARKET.push(add({ kind: "prop", name: nm, group: gi, value: g.value, street: true })));
  });
  WILDS.forEach(([a, b]) => DECK.push(add({ kind: "wild", name: GROUPS[a].code + " / " + GROUPS[b].code, groups: [a, b],
    value: Math.max(GROUPS[a].value, GROUPS[b].value) })));
  for (let i = 0; i < ANY_WILDS; i++) DECK.push(add({ kind: "wild", name: "Any group", groups: GROUPS.map((_, i) => i), value: 0, any: true }));
  Object.entries(ACTIONS).forEach(([act, a]) => { for (let i = 0; i < a.n; i++) DECK.push(add({ kind: "action", act, name: a.name, value: a.v })); });

  BG.GROUPS = GROUPS;
  BG.ACTIONS = ACTIONS;
  BG.CARDS = CARDS;
  BG.DECK_IDS = DECK;
  BG.MARKET_IDS = MARKET;
  BG.WIN_CASH = 20;
  BG.WIN_SETS = 3;
  BG.HAND_LIMIT = 7;
  BG.PLAYS = 3;
  BG.MARKET_SIZE = 3;
  BG.APPROVAL_RENT = 3;
  BG.PENTHOUSE_RENT = 4;
})(typeof window !== "undefined" ? window : globalThis);
