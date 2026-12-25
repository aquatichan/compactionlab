# CompactionLab — submission writeup

**Event:** Computational Science Challenge (Global Innovation League).
Deadline Dec 26, 2026, 2:00am CT. Solo: Aaron Qin, 16 (parent permission yes).
**One line:** a mechanistic simulator of groundwater-driven land subsidence —
elastic vs inelastic aquifer compaction with preconsolidation memory and
delayed drainage — validated on held-out stations against a naive
interpolation baseline, with uncertainty intervals. *All validation data in
this submission floor is simulated and labeled as such; see Accuracy.*

## Problem (Impact 20)

Houston–Galveston is among the most subsidence-affected metros in the US:
>10 ft near Pasadena 1906–95 over ~3,200 sq mi subsided >1 ft, driven mainly
by groundwater pumping compacting aquifer interbeds (USGS Fact Sheet 110-02).
Regulation slowed it, but Katy / Jersey Village / The Woodlands still
subside ~1–2 cm/yr (HoustonNet GNSS, via Harris-Galveston Subsidence
District), and Sentinel-1 PS-InSAR (2020–2023) shows up to 2 cm/yr in NW/E
Houston. Subsidence is permanent elevation loss: it worsens flooding,
breaks infrastructure grades, and cannot be undone by later recharge — only
the small elastic part rebounds. Decision-makers need to answer "if pumping
changes, how much more will the ground sink, where, and how sure are we?"
Interpolation of today's rates cannot answer that; a physics model can.

## Method (Technical 25)

Reduced-order 1-D implementation of the MODFLOW SUB physics
(USGS OFR 2003-233), pure JavaScript, no dependencies, runs offline:

- Interbed head relaxes toward aquifer head, dh_i/dt = (h − h_i)/τ
  (delayed drainage; exact exponential update per step).
- Decline above the preconsolidation head h_pc (lowest head reached):
  elastic compaction dS = −S_se·b·dh_i, recoverable.
- Decline below h_pc: inelastic dS = −S_sv·b·dh_i (S_sv ≫ S_se), permanent;
  h_pc ratchets down. Recovery is always elastic.
- Units checked throughout (m, 1/m, mm, yr); defaults give
  0.5 m/yr virgin drawdown ≈ 10 mm/yr subsidence, matching the published
  Houston order of magnitude.
- Uncertainty: 200-member seeded ensemble over storage, thickness, τ →
  p10/p50/p90 bands on every scenario.
- Interactive explorer: drawdown rate/duration, recovery, thickness, S_sv, τ
  in; cumulative subsidence + permanent fraction + interval out.

## Validation (Scientific & Mathematical Accuracy 20)

**Exact-state:** no verified machine-readable Houston station table was
available in-window, so validation is a **synthetic twin experiment** —
40 simulated stations (smooth drawdown/geology fields, known true
parameters, 1.5 mm/yr observation noise). One scale factor fitted on
28 calibration stations only (fitted 0.96 vs truth 1.00); scored on
12 held-out stations against inverse-distance-weighted interpolation:

| Model | Held-out RMSE | MAE | Bias |
|---|---:|---:|---:|
| Physics | **2.35 mm/yr** | 1.88 | −1.40 |
| IDW baseline | 4.19 mm/yr | 3.53 | −1.23 |

80% interval coverage 12/12 at a median interval width of 12.5 mm/yr (wide; coverage alone is weak). 12 unit tests cover limiting cases (no drawdown
→ no subsidence; 1 m virgin drawdown = 20 mm at defaults), permanence,
preconsolidation memory, delayed-drainage lag/continuation, monotonicity,
and the physics-beats-baseline gate; all seeded and reproducible
(`node --test`, `npm run validate`). This establishes estimator correctness,
not real-world accuracy — swapping in HoustonNet/HGSD/OPERA station rates
under the identical protocol is the stated next step, and results will be
reported whichever way they fall.

## Innovation (25)

Not another unvalidated physics sandbox or ML-on-a-CSV: a mechanistic model
whose three signature behaviors — permanent inelastic compaction,
preconsolidation memory (re-pumping above the historic low is nearly free;
exceeding it is not), and delayed drainage (subsidence continues years after
pumping stops) — are exactly the effects interpolation and rate dashboards
miss, each exposed interactively with error bars and a falsifiable
held-out-vs-baseline test.

## Presentation (10)

Static web app (no build step): scenario explorer with ensemble band,
live-recomputed validation table, model equations and limitations on-page,
simulated-data labeling in the header. Repo includes README with run
instructions and this writeup. [Screenshots/video: to add at submit time.]

## Limitations

1-D vertical only; no lateral flow, fault differential subsidence, or
poroelastic coupling; drawdown prescribed, not solved from wells; ensemble
= parameter uncertainty only; validation simulated, not yet real stations.

## AI disclosure

AI assistance (Muse) used for code, tests, and drafting. Verification:
unit/limiting-case tests, held-out baseline comparison, seeded
reproducibility, exact-state labeling. Prior-work lineage: author's
TerraGauge Houston subsidence project (inspiration; code fresh here).

## Sources

- USGS Fact Sheet 110-02, Houston–Galveston subsidence:
  https://pubs.usgs.gov/fs/fs-110-02/Fact%20Sheet%20110-02.htm
- MODFLOW SUB package, USGS OFR 2003-233: https://pubs.usgs.gov/publication/ofr03233
- HGSD monitoring / HoustonNet: https://hgsubsidence.org/2021/07/08/monthly-feature-why-monitor-subsidence/
- Sentinel-1 PS-InSAR Houston 2020–2023: https://link.springer.com/article/10.1186/s40703-024-00215-3
