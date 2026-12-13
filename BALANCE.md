# Balance report (v1.3)

AI vs AI, `node sim/simulate.js GAMES PLAYERS LEVELS`, Normal unless stated. Seeded, so the runs can be repeated.

## Changes in v1.3 (owner's decision)
- Action cards now match the classic property-dealing game's counts, values and effects, with BG27's own names:
  - five two-group Rent Day cards (2 each);
  - Rent Notice (any group, one player) ×3;
  - Bridging Loan ×10.
- Rent Review uses a play again. A Penthouse needs Planning Approval first.
- Debt Collector is renamed Bailiff Notice.
- Removed: the market (18 streets), Tax Audit and Market Crash. The deck is 104 cards.
- Opening turn: the first player draws 1 card and makes 2 plays. The old "2 plays" alone left seat 1 on about 30% with
  4 players.

## Headlines
- **Longer games:** median 9 rounds with 4 players (10th–90th percentile 6–12), 13 with 2, 11 with 3, 8 with 5. That's
  about one round more than v1.2: with no market, every property comes from the draw pile. No timeouts, no stuck games.
- **Developments decide more games:** the winner's last condition met is the 3rd development in 70–75% of games,
  £20m cash in 25–30% (v1.2, 4 players: 60% / 40%). The winner's median cash is £24m–£28m.
- **Seat fairness:**
  - 2 players: 51 / 49.
  - 4 players: 24 / 27 / 26 / 23.
  - 5 players: within about 4 points of a fair 20%.
  - 3 players: seat 1 is about 37% (fair is 33%). The starting player is random in the app, so this evens out over games.
- **More rent:** £128m changes hands in a 4-player game (v1.2: £101m). Objections block 3.1 actions a game.
- **AI levels:** Normal beats Easy about 61–39. Shark beats Normal about 55–45 with 2 players (both seat orders) and 55–45
  with two of each in 4-player games.

## Raw output
### 2 players, Normal
```
600 games, 2 players, levels normal, 20 ms/game
wins by seat: 50.7%  49.3%
rounds  p10/median/p90: 9 13 18  timeouts: 0  stuck: 0
winner bank median: 24  paid/game: £41m
per game played/banked: objection 0.0/0.0, gazump 2.0/0.0, swap 1.7/0.2, compulsory 1.3/0.0, debt 2.1/0.0, service 2.0/0.0, rentA 1.2/0.0, rentB 0.7/0.1, rentC 1.1/0.1, rentD 1.0/0.0, rentE 1.2/0.0, rentOne 2.1/0.0, review 0.9/0.1, loan 6.9/0.0, approval 1.6/0.1, penthouse 0.6/0.4  blocks: 1.5
winner's last condition met: cash 29%, developments 71%
```
### 3 players, Normal
```
600 games, 3 players, levels normal, 35 ms/game
wins by seat: 37.5%  29.5%  33.0%
rounds  p10/median/p90: 8 11 15  timeouts: 0  stuck: 0
winner bank median: 25  paid/game: £89m
per game played/banked: objection 0.0/0.0, gazump 2.9/0.0, swap 2.5/0.1, compulsory 2.1/0.0, debt 3.1/0.0, service 3.0/0.0, rentA 1.6/0.0, rentB 1.0/0.1, rentC 1.5/0.0, rentD 1.4/0.0, rentE 1.7/0.0, rentOne 3.1/0.0, review 1.2/0.0, loan 9.9/0.0, approval 2.0/0.1, penthouse 0.8/0.3  blocks: 2.5
winner's last condition met: cash 30%, developments 70%
```
### 4 players, Normal
```
600 games, 4 players, levels normal, 48 ms/game
wins by seat: 24.2%  26.8%  26.2%  22.8%
rounds  p10/median/p90: 6 9 12  timeouts: 0  stuck: 0
winner bank median: 26  paid/game: £128m
per game played/banked: objection 0.0/0.0, gazump 3.7/0.0, swap 2.9/0.0, compulsory 2.7/0.0, debt 3.9/0.0, service 3.7/0.0, rentA 2.0/0.0, rentB 1.1/0.0, rentC 1.8/0.0, rentD 1.6/0.0, rentE 1.9/0.0, rentOne 3.8/0.0, review 1.4/0.0, loan 12.0/0.0, approval 1.8/0.0, penthouse 0.6/0.1  blocks: 3.1
winner's last condition met: cash 26%, developments 75%
```
### 5 players, Normal
```
600 games, 5 players, levels normal, 60 ms/game
wins by seat: 23.0%  20.5%  21.7%  15.5%  19.3%
rounds  p10/median/p90: 5 8 10  timeouts: 0  stuck: 0
winner bank median: 28  paid/game: £168m
per game played/banked: objection 0.0/0.0, gazump 4.5/0.0, swap 3.0/0.0, compulsory 3.4/0.0, debt 4.8/0.0, service 4.7/0.0, rentA 2.2/0.0, rentB 1.3/0.0, rentC 1.9/0.0, rentD 1.8/0.0, rentE 2.1/0.0, rentOne 4.6/0.0, review 1.6/0.0, loan 14.3/0.0, approval 1.5/0.0, penthouse 0.4/0.1  blocks: 3.7
winner's last condition met: cash 25%, developments 75%
```
