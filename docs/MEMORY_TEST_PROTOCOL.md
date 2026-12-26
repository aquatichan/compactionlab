# Memory test: setup fixed before the first run

Written 2026-12-25 18:33 CST, before any result of this test existed.

**Question.** When a place has been pumped, has recovered and is pumped again, does
knowing its history predict the sinking better than not knowing it?

**Stations.** Made up with the same generator as the first test (40 stations, 28 to
fit, 12 hidden). Each gets a water-level history from a seeded generator:

1. 10 years falling to an earlier depth H1, uniform 0 to 30 m.
2. 10 years recovering by a share R of H1, uniform 0.3 to 1.0.
3. 10 years moving in a straight line to a new depth H2, uniform 5 to 30 m.

**Target.** Average sinking rate over the last 5 years, plus noise with a standard
deviation of 1.5 mm a year.

**Seeds.** 20 runs, station seeds 20261222 to 20261241.

**Methods**, each fitted on the 28 only:

- Model with memory: default soil, one fitted scale.
- Same model, memory switched off: it sees only the third leg.
- One-line formula: k x (water drop per year in the last 5 years) x clay thickness.
- Two-constant formula told the old low: a x (drop per year below H1) x thickness
  + b x (drop per year above H1) x thickness.
- Guessing from nearby stations (inverse distance, power 2).

**Score.** Typical miss (RMSE) on the 12 hidden stations. Report the middle value
and the range over 20 runs, and in how many runs the model with memory wins.
All results are reported, whichever way they fall.

**What it cannot show.** The true values come from the model's own equations, so
this shows what memory adds in principle, not accuracy on real ground.

## Added after the results (not part of the setup above)

- A baseline that always guesses the calibration average.
- A sweep that multiplies only the true drainage delay by 2, 4 and 8. Methods still assume 2 years.
