# Real Houston test: rule fixed before any data was opened

Written 2026-12-25 21:55 CST. Committed before the data files were downloaded.

**Data.** Cumulative compaction: Adams and Ramage, 2024, USGS data release ver. 6.0,
https://doi.org/10.5066/P9YGUE2V. Water levels: USGS NWIS readings at the extensometer
well of the same site. Both reduced to one value per year (median).

**Sites.** Every extensometer whose own well has readings in at least 80% of years in
both periods below. Every site that qualifies is reported. Sites left out are listed
with the reason.

**Split.** Fit on the first year of the record to 2000. Predict 2001 to 2023. Nothing
from 2001 on is used to fit or choose anything.

**Model.** The app's compaction core, one layer per site. Fitted on the fit years only:
elastic storage x thickness, inelastic storage x thickness, delay (grid 0.25 to 30
years). Starting old low = first measured level. Real lows before 1973 are unknown.

**Baselines.** (1) Continue the 1991-2000 straight-line trend. (2) No further change.
(3) One constant times the water-level change. (4) Two constants told the old low.
The model and baselines 3 and 4 are given the measured 2001-2023 water levels, so they
are conditional predictions; baselines 1 and 2 are not. This is stated with the result.

**Score.** RMSE in mm of compaction since 2000, over 2001-2023, per site. Report the
median over sites and, against each baseline, how many sites the model wins.
All results are reported, whichever way they fall.
