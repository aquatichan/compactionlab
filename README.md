# CompactionLab

**Live demo:** https://compactionlab.vercel.app

**Pump too much groundwater and the land sinks for good.** CompactionLab is a simulator of that sinking
(land subsidence). On a simulated twin, the model's typical miss (RMSE) is 2.35 mm a year against 4.19 for
guessing from nearby stations, and a one-line formula does as well (2.34).

![Start page](screenshots/polished/mission-1440.png)

Pump water out of the ground and the ground sinks. Put the water back and only
part of it returns. CompactionLab is a small offline web app that lets you see
where that line is, how much is permanent, and how unsure the answer is.

**The app itself uses no real Houston station data.** A separate offline test on real records is described under "Real Houston test".

## What has been measured

All of it is on the simulated twin.

| Fact | Value |
|---|---|
| Stations | 40 simulated; 28 calibrate, 12 held out; seed 20261222 |
| Simulated observation noise | 1.5 mm/yr |
| Held-out RMSE, physics | **2.35 mm/yr** |
| Held-out RMSE, naive IDW interpolation [7] | **4.19 mm/yr** (physics 44% lower) |
| Held-out RMSE, straight line `k × drawdown × thickness` | 2.34 mm/yr |
| MAE, physics / IDW | 1.88 / 3.53 mm/yr |
| Bias, physics / IDW | −1.40 / −1.23 mm/yr (physics is worse) |
| Fitted scale | 0.96 (truth 1.00); calibration stations only; calibration RMSE 2.36 mm/yr |
| 80% interval | covered 12/12 at a median width of 12.5 mm/yr. That is wide; coverage alone is a weak claim |

**Read the straight-line row.** A one-constant formula with the same inputs does
as well as the physics model. The win over interpolation comes from knowing the
pumping and clay thickness. This first test does not check the preconsolidation memory (the memory test below does),
and the stations come from the same equations as the model.

### Memory test (added after the table above)

Setup written first: `docs/MEMORY_TEST_PROTOCOL.md`. Places are pumped, recover and are pumped again; 20 runs.
Median RMSE, mm/yr: model with memory 3.7, two-constant formula told the old low 4.3, memory switched off 9.4,
one-line formula 9.7, nearby-station guess 16.6. The truth comes from the model's own equations. The model assumes a 2-year drainage delay: with a true delay near
8 years the two-constant formula wins (3.2 against 3.5), and near 16 years memory off wins (2.9 against 3.7). Guessing the
calibration average scores 14.3, so the nearby-station guess is a weak baseline.

![Test page](screenshots/polished/proof-1440.png)

## Run it

```sh
open index.html                  # works straight from disk
python3 -m http.server 8000      # or serve it, then visit http://localhost:8000
node --test                      # 28 tests: the core model and the app layer
npm run validate                 # prints the twin experiment behind the table above
npm run build                    # after editing src/: rebuilds app.classic.js
```

No dependencies, no API keys, no network calls.

## Pages

| Route | What it does |
|---|---|
| `#/` | Start: earth block with a pump handle. Pull it down and the ground sinks. |
| `#/lab` | Try it: Pump, release, refill. The preconsolidation crossing is split into elastic and inelastic. |
| `#/memory` | History: Same water level today, different history, different permanent sinking. |
| `#/uncertainty` | What if: p10 to p90 ghost layers from 200 seeded parameter draws; refuses impossible soil. |
| `#/proof` | Test: The twin experiment, recomputed in the page; click a held-out station. |
| `#/method` | How it works: Equations, limitations, references, AI disclosure; refuses to forecast real Houston. |
| `#/export` | Report: Scenario report: print or PDF, JSON and CSV. |

Keys: `1` to `7` switch pages; space and arrows drive the current one. **Guided
tour** walks the demo path by itself; `Esc` leaves it.

## Architecture

```
src/compaction.js     model core (pure, no DOM)  ─┐
src/validation.js     twin experiment            ─┤
                                                  ▼
src/lib/scenario.js   head histories, starting memory, ensemble
src/lib/report.js     report, JSON, CSV
                                                  ▼
src/store.js          one shared state, saved in localStorage
                                                  ▼
src/pages/*.js        mission | lab | memory | uncertainty | proof | method | export
src/components/*.js   earth block, charts, tour, mark
                                                  ▼
scripts/build.mjs  →  app.classic.js  (plain script, so file:// works)
```

## Model

Reduced-order, 1-D implementation of the MODFLOW SUB formulation (USGS OFR
2003-233) [1], with storage split at the previous minimum head [2].

- Delayed drainage: `dh_i/dt = (h − h_i)/τ`, exact exponential update per step.
  The single-τ relaxation is our simplification.
- At or above the old low `h_pc`: `dS = −S_se·b·dh_i`, elastic and recoverable.
- Below it: `dS = −S_sv·b·dh_i`, inelastic; `h_pc` moves down. A step that
  crosses is split.
- Defaults: b = 100 m, S_se = 2×10⁻⁵ /m, S_sv = 2×10⁻⁴ /m, τ = 2 yr.
  1 m of first-time drawdown is 20 mm.
- **"Never comes back"** on screen is what would remain after a full refill. The
  model's inelastic ledger counts all compaction below `h_pc` at `S_sv`, and a
  tenth of that squeeze still rebounds at default settings.
- The Lab's "lowest level felt before" sets the starting `h_pc`.

## Limitations

- No creep (secondary consolidation).
- One dimension. No lateral flow, faulting, differential settling or poroelastic coupling.
- A single compacting interbed with one τ, not full aquitard diffusion.
- Water level is an input, not solved from wells or coupled groundwater flow.
- Constant storage values within a scenario.
- The ensemble covers parameter uncertainty only, and it is not scored against held-out data.
  The 12/12 coverage belongs to a separate interval in the twin experiment.
- Validation is simulated. The USGS record warns against extrapolating compaction
  rates from one extensometer to a neighbouring area [6].

## Why it matters (context, not data from this project)

Extraction of groundwater compacts susceptible aquifer systems; the levers are
less pumping or more recharge [4]. USGS reports more than 10 ft of subsidence
near Pasadena, Texas, over 1906–95, and almost 3,200 sq mi down more than 1 ft,
caused mainly by groundwater pumping [5]. In Baytown the Brownwood
neighbourhood sank nearly ten feet and was abandoned [9]. A published Houston
study also reports slow creep, which this model leaves out [8].

## Next steps

Run the same calibrate-then-hold-out test on real extensometer or GNSS rates [6]
and publish the RMSE whichever way it falls. Couple the scenario layer to a
CSUB-class model [3]. Neither is in this build.

## AI disclosure and lineage

The first version of the model, tests and text was built with Muse. GPT gave
concept input on the earth-block picture. Claude Code built this interface, the
scenario layer, the added tests and the documentation, and added the
straight-line baseline to `validation.js`. Method lineage: the author's earlier
TerraGauge Houston subsidence project; this code is new for the event.

## Real Houston test

Fits the model to USGS extensometer records up to 2000 and asks it to predict 2001-2023 at 13 sites. With Node installed, from the repository root:

```bash
node scripts/houston.mjs
```

It prints the table and writes `data/houston/results.json`. Median miss: model 24.9 mm, assume nothing changes 24.9 mm, continue the old trend 28.6 mm. The rule was written before the data was downloaded: [`docs/REAL_DATA_PROTOCOL.md`](docs/REAL_DATA_PROTOCOL.md).

The data in `data/houston/` is public U.S. Geological Survey material, as downloaded on 2026-12-25: cumulative compaction from Adams and Ramage, 2024 (https://doi.org/10.5066/P9YGUE2V), and water levels from https://api.waterdata.usgs.gov/.

## References

1. Hoffmann, J., Leake, S.A., Galloway, D., and Wilson, A.M., 2003, MODFLOW-2000 ground-water model: user guide to the Subsidence and Aquifer-System Compaction (SUB) Package. USGS Open-File Report 2003-233, 44 p. https://doi.org/10.3133/ofr03233
2. Leake, S.A., and Prudic, D.E., 1991, Documentation of a computer program to simulate aquifer-system compaction using the modular finite-difference ground-water flow model. USGS Techniques of Water-Resources Investigations 06-A2, 68 p. https://doi.org/10.3133/twri06A2
3. Hughes, J.D., Leake, S.A., Galloway, D.L., and White, J.T., 2022, Documentation for the Skeletal Storage, Compaction, and Subsidence (CSUB) Package of MODFLOW 6. USGS Techniques and Methods, book 6, chap. A62, 57 p. https://doi.org/10.3133/tm6A62
4. Galloway, D.L., and Burbey, T.J., 2011, Review: Regional land subsidence accompanying groundwater extraction. Hydrogeology Journal, v. 19, no. 8, p. 1459–1486. https://doi.org/10.1007/s10040-011-0775-5
5. Stork, S.V., and Sneed, M., 2002, Houston-Galveston Bay area, Texas, from space: a new tool for mapping land subsidence. USGS Fact Sheet 110-02. https://pubs.usgs.gov/fs/fs-110-02/Fact%20Sheet%20110-02.htm
6. Kasmarek, M.C., Ramage, J.K., and Johnson, M.R., 2016, Water-level altitudes 2016 and water-level changes in the Chicot, Evangeline, and Jasper aquifers and compaction 1973–2015 in the Chicot and Evangeline aquifers, Houston-Galveston region, Texas. USGS Scientific Investigations Map 3365. https://doi.org/10.3133/sim3365
7. Shepard, D., 1968, A two-dimensional interpolation function for irregularly-spaced data. Proceedings of the 1968 ACM National Conference, p. 517–524. https://doi.org/10.1145/800186.810616
8. Liu, Y., Li, J., Fang, Z.N., Rashvand, M., and Griffin, T., 2020, The secondary consolidation (creep) due to geohistorical overburden pressure in the Houston-Galveston region, Texas. Proceedings of IAHS, v. 382, p. 315–320. https://piahs.copernicus.org/articles/382/315/2020/
9. Harris-Galveston Subsidence District, What is subsidence? (read Dec 25, 2026). https://hgsubsidence.org/science-research/what-is-subsidence/
