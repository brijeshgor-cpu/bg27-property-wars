# Balance report (v1.4)

AI vs AI, `node sim/simulate.js GAMES PLAYERS LEVELS`, Normal unless stated, 400 games each. Seeded, so the runs can be repeated.

## Changes in v1.4 (owner's decision)
- The deck now has the classic property-dealing game's structure, with BG27's own names and colours:
  - 10 groups (28 properties): Prime drops to £3m / £8m, West End cards are worth £4m, Royal Borough is gone, and two
    new groups: Transport (4 stations, £1m–£4m) and Utilities (2 cards, £1m / £2m). Transport and Utilities can't take
    Planning Approval or a Penthouse.
  - 11 wildcards with the classic pairs and values.
  - 13 rent cards: Rent Day SS/EE, NS/DL, RS/TC, WE/PR, LT/UT (2 each) and Rent Notice ×3.
  - Cash: 20 cards, £57m, including one £10m card again.
- The win is unchanged: 3 completed developments in different groups plus £20m in cash cards.

## Headlines
- **Game length:** median 9 rounds with 4 players (10th–90th percentile 6–12), 13 with 2, 11 with 3, 7 with 5. No
  timeouts, no stuck games.
- **Cash decides more often:** the last condition met is £20m cash in 34–43% of games (v1.3: 25–30%), because there is
  less cash in the deck but a £10m card. The winner's median cash is £23m–£25m.
- **Seat fairness:** 2 players 48 / 52; 4 players 22 / 28 / 27 / 24; 3 players 37 / 34 / 30; 5 players 16–23 (fair 20).
  The starting player is random in the app.
- **Rent:** £111m changes hands in a 4-player game (v1.3: £128m).
- **AI levels:** Normal beats Easy about 62–38 and Shark beats Normal about 56–44 (both seat orders, 2 players).

## Raw output
### 2 players, Normal
```
400 games, 2 players, levels normal, 17 ms/game
wins by seat: 48.3%  51.8%
rounds  p10/median/p90: 9 13 17  timeouts: 0  stuck: 0
winner bank median: 23  paid/game: £36m
per game played/banked: objection 0.0/0.0, gazump 1.8/0.1, swap 1.5/0.3, compulsory 1.2/0.1, debt 2.1/0.0, service 1.9/0.0, rentA 1.0/0.1, rentB 0.8/0.2, rentC 1.1/0.1, rentD 1.2/0.0, rentE 0.8/0.1, rentOne 2.1/0.0, review 0.7/0.2, loan 6.8/0.0, approval 1.5/0.3, penthouse 0.6/0.5  blocks: 1.4
winner's last condition met: cash 34%, developments 66%
```
### 3 players, Normal
```
400 games, 3 players, levels normal, 29 ms/game
wins by seat: 36.8%  33.8%  29.5%
rounds  p10/median/p90: 7 11 15  timeouts: 0  stuck: 0
winner bank median: 23  paid/game: £76m
per game played/banked: objection 0.0/0.0, gazump 2.6/0.1, swap 2.2/0.2, compulsory 2.0/0.0, debt 3.0/0.0, service 2.9/0.0, rentA 1.3/0.1, rentB 1.0/0.1, rentC 1.5/0.0, rentD 1.6/0.0, rentE 1.1/0.1, rentOne 3.0/0.0, review 1.1/0.1, loan 9.6/0.0, approval 1.7/0.2, penthouse 0.7/0.4  blocks: 2.2
winner's last condition met: cash 37%, developments 63%
```
### 4 players, Normal
```
400 games, 4 players, levels normal, 35 ms/game
wins by seat: 22.0%  27.5%  26.5%  24.0%
rounds  p10/median/p90: 6 9 12  timeouts: 0  stuck: 0
winner bank median: 25  paid/game: £111m
per game played/banked: objection 0.0/0.0, gazump 3.3/0.0, swap 2.7/0.1, compulsory 2.4/0.0, debt 3.6/0.0, service 3.5/0.0, rentA 1.5/0.0, rentB 1.3/0.1, rentC 1.8/0.0, rentD 1.9/0.0, rentE 1.1/0.0, rentOne 3.5/0.0, review 1.3/0.0, loan 11.2/0.0, approval 1.8/0.1, penthouse 0.6/0.3  blocks: 2.7
winner's last condition met: cash 39%, developments 62%
```
### 5 players, Normal
```
400 games, 5 players, levels normal, 46 ms/game
wins by seat: 16.3%  20.5%  18.3%  23.3%  21.8%
rounds  p10/median/p90: 5 7 10  timeouts: 0  stuck: 0
winner bank median: 24  paid/game: £146m
per game played/banked: objection 0.0/0.0, gazump 4.0/0.0, swap 2.9/0.1, compulsory 3.1/0.0, debt 4.4/0.0, service 4.4/0.0, rentA 1.8/0.0, rentB 1.4/0.0, rentC 2.1/0.0, rentD 2.2/0.0, rentE 1.2/0.0, rentOne 4.3/0.0, review 1.3/0.0, loan 13.3/0.0, approval 1.5/0.0, penthouse 0.4/0.1  blocks: 3.3
winner's last condition met: cash 43%, developments 58%
```
### Normal vs Easy
```
400 games, 2 players, levels normal/easy, 19 ms/game
wins by seat: 65.0%  35.0%
rounds  p10/median/p90: 9 13 19  timeouts: 0  stuck: 0
winner bank median: 23  paid/game: £36m
per game played/banked: objection 0.0/0.0, gazump 1.8/0.2, swap 1.4/0.5, compulsory 1.3/0.1, debt 2.1/0.1, service 2.0/0.1, rentA 0.9/0.2, rentB 0.8/0.2, rentC 1.1/0.1, rentD 1.1/0.1, rentE 0.7/0.2, rentOne 2.1/0.1, review 0.6/0.2, loan 7.0/0.1, approval 1.5/0.4, penthouse 0.5/0.6  blocks: 1.5
winner's last condition met: cash 34%, developments 66%
```
### Easy vs Normal
```
400 games, 2 players, levels easy/normal, 19 ms/game
wins by seat: 41.3%  58.8%
rounds  p10/median/p90: 9 13 18  timeouts: 0  stuck: 0
winner bank median: 22  paid/game: £35m
per game played/banked: objection 0.0/0.0, gazump 1.8/0.2, swap 1.5/0.4, compulsory 1.3/0.1, debt 2.0/0.1, service 1.9/0.1, rentA 0.9/0.1, rentB 0.8/0.2, rentC 1.1/0.1, rentD 1.1/0.1, rentE 0.8/0.2, rentOne 2.0/0.1, review 0.6/0.3, loan 6.8/0.1, approval 1.4/0.4, penthouse 0.5/0.6  blocks: 1.5
winner's last condition met: cash 39%, developments 61%
```
### Shark vs Normal
```
400 games, 2 players, levels shark/normal, 40 ms/game
wins by seat: 60.5%  39.5%
rounds  p10/median/p90: 9 12 17  timeouts: 0  stuck: 0
winner bank median: 23  paid/game: £36m
per game played/banked: objection 0.0/0.0, gazump 1.8/0.1, swap 1.6/0.2, compulsory 1.2/0.0, debt 2.0/0.0, service 1.9/0.0, rentA 1.0/0.0, rentB 1.0/0.1, rentC 1.1/0.0, rentD 1.2/0.0, rentE 0.9/0.1, rentOne 2.0/0.0, review 0.7/0.1, loan 6.5/0.0, approval 1.5/0.2, penthouse 0.6/0.3  blocks: 1.5
winner's last condition met: cash 36%, developments 64%
```
### Normal vs Shark
```
400 games, 2 players, levels normal/shark, 42 ms/game
wins by seat: 47.8%  52.3%
rounds  p10/median/p90: 9 12 17  timeouts: 0  stuck: 0
winner bank median: 23  paid/game: £36m
per game played/banked: objection 0.0/0.0, gazump 1.8/0.0, swap 1.6/0.2, compulsory 1.2/0.1, debt 2.0/0.0, service 1.9/0.0, rentA 1.0/0.1, rentB 1.0/0.1, rentC 1.1/0.0, rentD 1.1/0.0, rentE 0.9/0.1, rentOne 2.0/0.0, review 0.7/0.1, loan 6.6/0.0, approval 1.5/0.2, penthouse 0.6/0.3  blocks: 1.5
winner's last condition met: cash 37%, developments 63%
```
