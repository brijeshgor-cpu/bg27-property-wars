# Balance report (v1.1)

AI vs AI, `node sim/simulate.js GAMES PLAYERS LEVELS`, Normal unless stated. Seeded, so the runs can be repeated.

## Changes in v1.1 (owner's decisions)
- Removed the two £10m cash cards (cash in the deck: £84m → £64m).
- Penthouse works on any completed development (it no longer needs Planning Approval first). Market Crash also replaces
  every market listing.
- Shark AI: weighs a rival close to winning more heavily, re-checks its top 10 moves with a follow-up play (was 6), and
  values developments more than cash.
- Fixed a bug where an AI could move a wildcard back and forth forever (each AI wildcard now moves once a turn at most).

## Headlines
- **Game length:** median 8 rounds with 4 players, 10 with 2, 7 with 5. No game reached the turn limit or got stuck.
- **Seat fairness:** 3–5 players within about 4 points of a fair share. With 2 players the first seat wins about 55%, so the
  starting player is random.
- **Cash goal:** cutting the £10m cards barely changed it. The winner's last condition met is still the 3rd development in
  about 92% of Normal games (93% before). Most cash comes from **banked action cards** (45 actions worth about £100m), not
  money cards. In games with Shark players the share where cash comes last rises to about 20%, because Sharks break up the
  leader's developments.
  Options if the £20m should matter more: only cash cards count towards the £20m; or action cards bank at half value.
- **AI levels:** Normal beats Easy about 65–35 (two seats each). Shark beats Normal about 60–40 head to head with 2 players
  (57–43 before) and 54–46 with two of each in a 4-player game. It's a modest step up; a full-turn search would be the next
  improvement.
- **Card use (4 players, per game):** Penthouse 0.2 played (was 0), Market Crash 0.2. Both are still mostly banked.

## Raw output
### 4 players, Normal
```
400 games, 4 players, levels normal, 44 ms/game
wins by seat: 24.3%  26.3%  24.5%  25.0%
rounds  p10/median/p90: 6 8 10  timeouts: 0  stuck: 0
winner bank median: 24  market buys/game: 7.7  paid/game: £102m
per game played/banked: objection 0.0/1.2, gazump 1.1/1.6, swap 0.5/2.0, compulsory 1.0/0.8, debt 2.6/0.1, service 2.6/0.0, tax 1.4/0.3, rentOuter 2.3/0.9, rentInner 3.4/0.3, rentOne 1.4/1.3, review 0.8/0.7, loan 5.2/0.1, crash 0.2/1.3, approval 0.3/2.1, penthouse 0.2/1.5  blocks: 1.2
winner's last condition met: cash 8%, developments 93%
```
### 2 players, Normal
```
400 games, 2 players, levels normal, 20 ms/game
wins by seat: 54.5%  45.5%
rounds  p10/median/p90: 7 10 12  timeouts: 0  stuck: 0
winner bank median: 21  market buys/game: 4.9  paid/game: £32m
per game played/banked: objection 0.0/0.7, gazump 0.6/0.9, swap 0.3/1.2, compulsory 0.5/0.6, debt 1.4/0.1, service 1.4/0.1, tax 0.8/0.2, rentOuter 1.5/0.4, rentInner 2.0/0.1, rentOne 0.9/0.7, review 0.5/0.4, loan 3.1/0.1, crash 0.3/0.6, approval 0.3/1.2, penthouse 0.2/0.8  blocks: 0.6
winner's last condition met: cash 8%, developments 92%
```
### 4 players, Shark in seats 1 and 3 / Normal in 2 and 4, then swapped
```
400 games, 4 players, levels shark/normal, 105 ms/game
wins by seat: 28.0%  20.3%  26.3%  25.5%
rounds  p10/median/p90: 5 7 10  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 6.9  paid/game: £95m
per game played/banked: objection 0.0/0.9, gazump 1.5/0.9, swap 0.7/1.7, compulsory 1.1/0.6, debt 2.4/0.1, service 2.5/0.0, tax 1.5/0.1, rentOuter 2.7/0.5, rentInner 3.3/0.2, rentOne 1.8/0.7, review 0.8/0.5, loan 4.7/0.1, crash 0.1/1.1, approval 0.2/2.1, penthouse 0.1/1.5  blocks: 1.3
winner's last condition met: cash 22%, developments 79%
```
```
400 games, 4 players, levels normal/shark, 91 ms/game
wins by seat: 23.3%  24.8%  23.3%  28.8%
rounds  p10/median/p90: 5 7 10  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 7.2  paid/game: £94m
per game played/banked: objection 0.0/1.0, gazump 1.4/1.0, swap 0.7/1.7, compulsory 1.1/0.6, debt 2.3/0.1, service 2.4/0.1, tax 1.4/0.2, rentOuter 2.5/0.6, rentInner 3.2/0.1, rentOne 1.8/0.7, review 0.8/0.6, loan 4.6/0.1, crash 0.2/1.1, approval 0.2/2.1, penthouse 0.1/1.4  blocks: 1.2
winner's last condition met: cash 18%, developments 82%
```
### 4 players, Normal in seats 1 and 3 / Easy in 2 and 4
```
400 games, 4 players, levels normal/easy, 42 ms/game
wins by seat: 34.0%  18.3%  30.8%  17.0%
rounds  p10/median/p90: 6 8 10  timeouts: 0  stuck: 0
winner bank median: 23  market buys/game: 7.3  paid/game: £97m
per game played/banked: objection 0.0/1.3, gazump 1.1/1.5, swap 0.7/1.9, compulsory 1.0/0.9, debt 2.5/0.2, service 2.4/0.2, tax 1.3/0.3, rentOuter 2.2/1.0, rentInner 3.3/0.4, rentOne 1.4/1.2, review 0.7/0.8, loan 5.0/0.3, crash 0.3/1.3, approval 0.4/2.1, penthouse 0.3/1.4  blocks: 1.1
winner's last condition met: cash 3%, developments 97%
```
