# Balance report (v1)

AI vs AI, Normal level unless stated, `node sim/simulate.js GAMES PLAYERS LEVELS`. Seeded, so the runs can be repeated.

## Headlines
- **Game length:** median 8 rounds with 4 players (10th–90th percentile 6–9), 9 with 2 players. No game reached the turn limit.
- **Seat fairness:** with 3–5 players every seat wins within about 3 points of a fair share once the first player makes 2 plays on
  the opening turn (without that, seat 1 won 35% of 4-player games). With 2 players seat 1 still wins about 55–58%, so the game
  picks the first player at random.
- **AI levels:** Normal beats Easy 63–37 (two seats each); Shark beats Normal about 55–45. Shark could be stronger.
- **The market is used:** about 8 purchases a game with 4 players.
- **Developments decide the game, not cash:** the winner's last condition to be met was the 3rd development in 96% of games.
  Banks reach £20m fairly easily (winners finish with a median of £25m). Raising the target to £30m only moves that to 77%.
  If the £20m goal should matter more, reduce the cash supply or make developments easier to finish. That's a design
  decision for the owner.
- **Under-used cards:** Penthouse is never played (games end soon after developments complete), Market Crash rarely (0.2 a game).
  Both are banked instead, so they aren't dead cards, but they could be reworked.

## Raw output: 4 players
```
400 games, 4 players, levels normal, 32 ms/game
wins by seat: 26.3%  26.0%  21.3%  26.5%
rounds  p10/median/p90: 6 8 9  timeouts: 0
winner bank median: 25  market buys/game: 8.2  paid/game: £101m
per game played/banked: objection 0.0/1.1, gazump 1.1/1.4, swap 0.6/1.8, compulsory 0.9/0.8, debt 2.3/0.2, service 2.3/0.0, tax 1.3/0.3, rentOuter 2.1/0.8, rentInner 3.1/0.3, rentOne 1.3/1.1, review 0.7/0.6, loan 4.7/0.1, crash 0.2/1.2, approval 0.4/2.0, penthouse 0.0/1.4  blocks: 1.0
winner's last condition met: cash 4%, developments 96%
```

## Raw output: 2 players
```
400 games, 2 players, levels normal, 13 ms/game
wins by seat: 57.8%  42.3%
rounds  p10/median/p90: 7 9 12  timeouts: 0
winner bank median: 21  market buys/game: 5.1  paid/game: £31m
per game played/banked: objection 0.0/0.6, gazump 0.6/0.9, swap 0.3/1.0, compulsory 0.5/0.5, debt 1.3/0.2, service 1.3/0.1, tax 0.8/0.2, rentOuter 1.4/0.3, rentInner 1.8/0.1, rentOne 0.9/0.5, review 0.5/0.3, loan 2.8/0.1, crash 0.2/0.6, approval 0.3/1.0, penthouse 0.0/0.8  blocks: 0.6
winner's last condition met: cash 6%, developments 95%
```
