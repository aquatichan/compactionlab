# CompactionLab

Groundwater-drawdown → aquifer compaction → land subsidence simulator with an
uncertainty ensemble and held-out validation against a naive interpolation
baseline. Built for the Computational Science Challenge (Global Innovation
League), deadline Dec 26, 2026, 2:00am CT. Solo entry, Aaron Qin.

## Exact-state claims (read first)

- **All validation numbers in this repo are from a simulated twin experiment.**
  40 synthetic stations were generated from known "true" parameters plus
  1.5 mm/yr observation noise; the model was calibrated on 28 and scored on
  12 held-out stations. This proves the pipeline, units, and estimator — it
  does **not** establish accuracy against real Houston observations.
- **No real station data is used yet.** A verified machine-readable table of
  Houston GNSS/InSAR subsidence rates was not available at build time.
  Published context only: Houston–Galveston subsided >10 ft near Pasadena
  1906–95, mainly from groundwater pumping (USGS Fact Sheet 110-02);
  Katy / Jersey Village / The Woodlands ~1–2 cm/yr since the 2000s
  (HoustonNet, via Harris-Galveston Subsidence District); Sentinel-1
  PS-InSAR 2020–2023 up to 2 cm/yr in NW/E Houston.
- Scenario outputs are **projections under stated assumptions**, not
  predictions of record.
- Physics is a transparent reduced-order implementation of the MODFLOW SUB
  formulation (USGS OFR 2003-233), not a coupled groundwater-flow model.

## Measured result (simulated twin, seed 20261222, reproducible)

| Model | Held-out RMSE | MAE | Bias |
|---|---:|---:|---:|
| Physics (1 fitted scale = 0.96, truth 1.00) | **2.35 mm/yr** | 1.88 mm/yr | −1.40 mm/yr |
| Naive IDW interpolation baseline | 4.19 mm/yr | 3.53 mm/yr | −1.23 mm/yr |

Physics RMSE is 44% lower on held-out stations. 80% ensemble interval
coverage: 12/12 held-out stations, at a median interval width of
12.5 mm/yr (wide — coverage alone is a weak claim). Calibration RMSE
2.36 mm/yr. Split is a seeded Fisher–Yates shuffle, identical in every
JS engine, so the live page reproduces these numbers exactly.
Reproduce: `npm run validate` (prints full JSON) — the web page recomputes
the same numbers live from the same code.

## Run it

No build step, no dependencies, no API keys. Works offline.

```bash
# tests (Node >= 18)
node --test            # 12 tests

# web app: any static server, or open via a local server for ES modules
python3 -m http.server 8000   # then http://localhost:8000
```

Opening `index.html` as a `file://` URL also works: it loads
`app.classic.js`, a classic-script bundle of the same source (ES modules
are CORS-blocked under `file://`).

## Layout

- `src/compaction.js` — pure simulation core (no DOM/IO): elastic/inelastic
  compaction, preconsolidation-head memory, delayed drainage
  (dh_i/dt = (h − h_i)/τ, exact per-step update), seeded parameter ensemble.
- `src/validation.js` — synthetic twin experiment: station generation,
  calibration/holdout split, IDW baseline, RMSE/MAE/bias/coverage.
- `index.html` / `app.js` / `styles.css` — scenario explorer + validation
  panel (computed live). `app.classic.js` is the generated `file://`-safe
  bundle of `src/*.js` + `app.js` that `index.html` actually loads;
  `package.json` provides `npm test` / `npm run validate`.
- `test/compaction.test.js` — 12 tests: limiting cases, units
  (1 m virgin drawdown at defaults = 20 mm), permanence of inelastic
  compaction, preconsolidation memory, delayed-drainage lag, ensemble
  reproducibility, physics-beats-IDW gate.
- `writeup.md` — submission writeup mapped to the rubric.

## Model

Units: head/thickness m, skeletal specific storage 1/m, subsidence mm
(positive down), time yr. Defaults: b = 100 m, S_se = 2×10⁻⁵ /m,
S_sv = 2×10⁻⁴ /m, τ = 2 yr (so 0.5 m/yr virgin drawdown ≈ 10 mm/yr
subsidence, the published Houston order of magnitude).

Limitations: 1-D vertical compaction only; no lateral flow, faulting, or
poroelastic coupling; constant storage per scenario; drawdown is an input,
not solved from wells; ensemble covers parameter uncertainty only, not
structural error.

## AI disclosure

Built with AI assistance (Muse) for code, tests, and drafting, under the
event's AI-disclosure requirement. Checks applied: unit/limiting-case tests,
held-out validation vs a naive baseline, seeded reproducibility, and
exact-state labeling (simulated vs measured) throughout. Method lineage:
author's prior TerraGauge Houston subsidence work (inspiration only; this
simulation code is fresh for this event).

## Ceiling work (not in this floor)

1. Replace/augment the twin experiment with real Houston station rates
   (HoustonNet GNSS velocities / HGSD extensometers / OPERA DISP-S1 InSAR),
   hand-curated with per-row citations if no clean download exists;
   re-run the identical calibration/holdout protocol and report RMSE both
   ways — including if physics loses.
2. Spatial map view (station field + deformation contours) and screenshots.
3. Multi-layer interbed stack with per-layer τ; pumping-well → drawdown
   (Theis) front end so scenarios start from pumping, not head.
4. Sensitivity analysis (which parameter drives interval width).
