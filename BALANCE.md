# Balance report (v1.2)

AI vs AI, `node sim/simulate.js GAMES PLAYERS LEVELS`, Normal unless stated. Seeded, so the runs can be repeated.

## Change in v1.2 (owner's decision)
Only **cash cards** count towards the £20m goal. Banked action cards still pay debts and market purchases, and when two
payments overpay by the same amount, action cards are paid before cash.

## Headlines
- **Both goals now matter.** The winner's last condition met is £20m cash in 40% of 4-player games and the 3rd development
  in 61% (v1.1: 8% / 93%). With 2 players it's 51% / 50%.
- **Game length:** median 8 rounds with 4 players (10th–90th percentile 5–11), 11 with 2 (8–15), 7 with 5. No timeouts,
  no stuck games.
- **Seat fairness:** 3–5 players within about 3 points of a fair share. 2 players: first seat about 56%, so the starting
  player stays random.
- **More interaction:** action cards are now played rather than banked (Compulsory Purchase 1.9 a game, up from 1.0;
  Penthouse 1.3, up from 0.2; Market Crash 0.6, up from 0.2). Objections block 2.2 actions a game. Market purchases fell to
  4.6 a game, because cash is now precious.
- **AI levels:** Normal beats Easy about 62–38. Shark's edge over Normal is small: about 53–47 (2 players, both seat
  orders) and 53–47 with two of each in 4-player games. Weight tuning didn't help under the new rule; the next step for a
  real Shark is a full-turn search (planning all 3 plays together).

## Raw output
### 4 players, Normal
```
400 games, 4 players, levels normal, 45 ms/game
wins by seat: 26.3%  22.3%  25.5%  26.0%
rounds  p10/median/p90: 5 8 11  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 4.6  paid/game: £101m
per game played/banked: objection 0.0/0.0, gazump 2.6/0.0, swap 2.0/0.0, compulsory 1.9/0.0, debt 2.8/0.0, service 2.7/0.0, tax 1.8/0.0, rentOuter 3.2/0.0, rentInner 3.7/0.0, rentOne 2.8/0.0, review 1.2/0.0, loan 5.5/0.0, crash 0.6/0.0, approval 1.8/0.0, penthouse 1.3/0.0  blocks: 2.2
winner's last condition met: cash 40%, developments 61%
```
### 2 players, Normal
```
400 games, 2 players, levels normal, 23 ms/game
wins by seat: 56.5%  43.5%
rounds  p10/median/p90: 8 11 15  timeouts: 0  stuck: 0
winner bank median: 21  market buys/game: 3.3  paid/game: £38m
per game played/banked: objection 0.0/0.0, gazump 1.7/0.0, swap 1.2/0.2, compulsory 1.2/0.0, debt 1.8/0.0, service 1.8/0.0, tax 1.2/0.0, rentOuter 2.2/0.0, rentInner 2.4/0.0, rentOne 1.8/0.0, review 0.7/0.0, loan 3.6/0.0, crash 0.6/0.1, approval 1.5/0.0, penthouse 1.1/0.0  blocks: 1.3
winner's last condition met: cash 51%, developments 50%
```
### 4 players, Shark in seats 1 and 3 / Normal in 2 and 4, then swapped
```
400 games, 4 players, levels shark/normal, 109 ms/game
wins by seat: 28.8%  25.3%  23.3%  22.8%
rounds  p10/median/p90: 5 8 10  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 4.5  paid/game: £99m
per game played/banked: objection 0.0/0.0, gazump 2.6/0.0, swap 2.0/0.0, compulsory 1.8/0.0, debt 2.7/0.0, service 2.7/0.0, tax 1.8/0.0, rentOuter 3.3/0.0, rentInner 3.6/0.0, rentOne 2.7/0.0, review 1.1/0.0, loan 5.2/0.0, crash 0.4/0.0, approval 1.6/0.0, penthouse 1.3/0.0  blocks: 2.2
winner's last condition met: cash 45%, developments 55%
```
```
400 games, 4 players, levels normal/shark, 109 ms/game
wins by seat: 22.8%  25.3%  24.3%  27.8%
rounds  p10/median/p90: 5 8 10  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 4.5  paid/game: £100m
per game played/banked: objection 0.0/0.0, gazump 2.6/0.0, swap 2.0/0.0, compulsory 1.8/0.0, debt 2.8/0.0, service 2.7/0.0, tax 1.8/0.0, rentOuter 3.3/0.0, rentInner 3.7/0.0, rentOne 2.8/0.0, review 1.2/0.0, loan 5.3/0.0, crash 0.4/0.0, approval 1.6/0.0, penthouse 1.3/0.0  blocks: 2.2
winner's last condition met: cash 42%, developments 58%
```
### 4 players, Normal in seats 1 and 3 / Easy in 2 and 4
```
300 games, 4 players, levels normal/easy, 48 ms/game
wins by seat: 37.3%  22.7%  24.7%  15.3%
rounds  p10/median/p90: 6 8 10  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 4.1  paid/game: £99m
per game played/banked: objection 0.0/0.0, gazump 2.7/0.0, swap 2.0/0.0, compulsory 1.9/0.0, debt 2.8/0.0, service 2.7/0.0, tax 1.8/0.0, rentOuter 3.1/0.0, rentInner 3.7/0.0, rentOne 2.8/0.0, review 1.2/0.0, loan 5.3/0.0, crash 0.5/0.0, approval 1.7/0.0, penthouse 1.2/0.1  blocks: 2.3
winner's last condition met: cash 41%, developments 59%
```
