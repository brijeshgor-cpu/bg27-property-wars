# BG27 Property Wars: rules (v1.3)

## Goal
Be the first to have **3 completed developments in different groups** and **£20m in cash cards** in your bank at the same time.
Banked action cards don't count towards the £20m, but they still pay debts.
The game checks after every play, so you can win in the middle of someone else's action (e.g. when rent is paid to you).

## Setup
You play against 1–3 AI opponents. Everyone is dealt 5 cards and a random player goes first. On the opening turn of
the game, the first player draws 1 card instead of 2 and makes 2 plays instead of 3.

## Your turn
1. Draw 2 cards (5 if your hand is empty).
2. Make up to **3 plays**. A play is one of:
   - bank a cash or action card (action cards bank at their value but don't count towards the £20m);
   - place a property or wildcard in front of you;
   - play an action card (a Rent Review played with a rent card uses a second play).
3. Moving a wildcard between its groups is free.
4. End your turn with no more than 7 cards; discard the extra.

## Paying
- Debts are paid **from your bank first**. You can't protect cash by paying in property. The bank cards paid are chosen to
  overpay as little as possible; when two choices overpay equally, action cards go before cash.
- If your bank can't cover a debt, it all goes, and you choose properties to cover the rest.
- No change is given. If you can't cover a debt, you pay everything you have. Cards in your hand are never taken.
- After you pay, a receipt shows what you owed, every card you handed over (cash, banked actions, property), any overpayment and your cash and bank before and after. The game waits until you tap OK.
- If a development is broken up, its upgrades go to the owner's bank.

## Groups
| Group | Districts | Cards | Rent (1 / 2 / 3 / 4) | Card value |
|---|---|---|---|---|
| Southside | Peckham, Brixton | 2 | £1m / £2m | £1m |
| East End | Hackney, Bethnal Green, Walthamstow | 3 | £1m / £2m / £3m | £1m |
| Northside | Camden, Islington, Highbury | 3 | £1m / £2m / £4m | £2m |
| Docklands | Canary Wharf, Royal Docks, Greenwich | 3 | £1m / £3m / £5m | £2m |
| Riverside | Battersea, Nine Elms, Vauxhall | 3 | £2m / £3m / £6m | £3m |
| Tech City | Shoreditch, Old Street, Hoxton | 3 | £2m / £4m / £6m | £3m |
| West End | Soho, Covent Garden, Marylebone | 3 | £2m / £4m / £7m | £4m |
| Prime | Belgravia, Knightsbridge | 2 | £3m / £8m | £4m |
| Transport | King's Cross, Paddington, Waterloo, Liverpool Street | 4 | £1m / £2m / £3m / £4m | £2m |
| Utilities | Waterworks, Power Station | 2 | £1m / £2m | £2m |

Upgrades on a completed development: Planning Approval +£3m rent, then a Penthouse +£4m (only on a development that
already has Planning Approval). Each development can hold one of each. Transport and Utilities can't be upgraded.
BG27 uses its own colours for the groups and cash values.

## Deck (106 cards)
- **Cash (20 cards, £57m):** £1m ×6, £2m ×5, £3m ×3, £4m ×3, £5m ×2, £10m ×1.
- **Properties (28):** the districts above.
- **Wildcards (11):** NS/DL ×2 (£2m), SS/EE (£1m), EE/LT (£4m), PR/WE (£4m), LT/WE (£4m), RS/TC ×2 (£3m), UT/LT (£2m),
  and Any group ×2 (no cash value; can't complete a development on its own).
- **Actions (47, including 13 rent cards):** the same counts, values and effects as the classic property-dealing card
  game, with BG27's own names and wording.

| Card | Copies | Value | Effect |
|---|---|---|---|
| Planning Objection | 3 | £4m | Cancel an action that targets you. The other player can answer with their own. |
| Gazumped | 3 | £3m | Take one property that isn't in a completed development. |
| Land Swap | 3 | £3m | Swap one of your properties for one of theirs (neither in a completed development). |
| Compulsory Purchase | 2 | £5m | Take a completed development, with its upgrades. |
| Bailiff Notice | 3 | £3m | One player pays you £5m. |
| Service Charge | 3 | £2m | Every other player pays you £2m. |
| Rent Day (5 kinds) | 2 each | £1m | Everyone pays rent for one of your sets in the card's two groups: SS/EE, NS/DL, RS/TC, WE/PR, LT/UT. |
| Rent Notice | 3 | £3m | One player pays rent for any one of your sets. |
| Rent Review | 2 | £1m | Play with a rent card to double it. It uses a play of its own. |
| Bridging Loan | 10 | £1m | Draw 2 cards. |
| Planning Approval | 3 | £3m | +£3m rent on a completed development (not Transport or Utilities). |
| Penthouse | 2 | £4m | +£4m rent on a completed development that has Planning Approval (not Transport or Utilities). |

## Safety rule
If nobody has won after 400 turns, the player with the most developments (then the most cash) wins. Simulations have
never reached it.

## Danger warnings
- An opponent's chip shows how far they are from winning. **Amber** (getting close): one development or £10m away, or
  one of the two conditions already met. **Red** (close to winning): all three developments and £6m or less to go;
  £20m and one development to go; or one development a card away and £4m or less to go.
- A pop-up says when an opponent first turns red. At the start of your turn the play panel lists who's close and which
  cards in your hand could slow them down (Compulsory Purchase, Gazump or Land Swap, Bailiff Notice, rent, Planning Objection).

## Offline
- After the first visit the game works without a connection (a service worker keeps a copy). Updates arrive the next
  time it opens online.

## Opponents
**Fair play.** Every game is shuffled with fresh randomness from your device, and so is every reshuffle of the discard
pile. The AI never sees your hand, the other AIs' hands or the draw pile: when it thinks ahead it uses a copy of the game
in which all hidden cards are scrambled, so it only knows what's on the table, what's been played and how many cards each
player holds. The Daily deal is the one exception: its opening deal comes from the date, so everyone gets the same start
that day.

Each game picks 1–3 opponents at random from ten personalities; no two in a game share a style. Styles sit on top of
the difficulty (Easy, Normal, Shark). Defined in `js/ai.js` (`STYLES`).

| Name | Style | Plays like |
|---|---|---|
| Ava | The Raider | Takes properties whenever she can |
| Kofi | The Banker | Banks cash early and races to £20m |
| Priya | The Builder | Completes developments and upgrades them; rarely attacks |
| Leo | The Landlord | Charges rent at every chance, often doubled |
| Mei | The Guardian | Keeps Planning Objections, blocks often, rarely attacks |
| Tom | The Hustler | Sends Bailiff Notices and Service Charges |
| Zara | The Hunter | Goes after whoever is winning |
| Sam | The Gambler | Takes risks and draws extra cards |
| Nia | The Collector | Starts lots of groups and plays wildcards cleverly |
| Omar | The Rival | Aims most attacks at you |

