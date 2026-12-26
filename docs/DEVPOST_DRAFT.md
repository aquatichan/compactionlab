# CompactionLab

## Project description

Pump too much groundwater and the land sinks for good. CompactionLab is a simulator for anyone deciding how hard to pump: it shows how much of the sinking would come back if the water returned, and how much never will. Everything in it is a simulated twin; it holds no real Houston measurements.

## Inspiration

In Baytown, near Houston, the Brownwood neighbourhood sank nearly ten feet and was abandoned [9]. Sinking land means damaged homes, roads and pipes, weaker drainage and more flood risk [9]. A map of today's sinking cannot say what happens if pumping changes, or how much would be permanent.

## Who it is for and what it changes (impact)

A groundwater planner choosing how far to let water levels fall. The line to watch is the lowest level the clay has had before. Above it, sinking is small and comes back. Below it, most of it stays. It is also for explaining that line to residents. It is a teaching and discussion tool, not a forecast for any property.

## What is new (innovation)

The hero control is the method itself: drag a pump on a cut block of ground and watch the permanent part turn red. The model remembers past pumping, so two places with the same water level today can behave very differently. It also says no: ask it to forecast real Houston and it refuses.

## How it works (technical)

A reduced one-dimensional form of the MODFLOW SUB formulation [1]. Squeeze is springy above the previous lowest water level and permanent below it [2]. Pressure inside the clay lags the aquifer by one delay time. Plain JavaScript and SVG, no dependencies or network calls, 27 automated tests.

## Science and maths (accuracy)

**Does memory help?** Setup written down before the first run (`docs/MEMORY_TEST_PROTOCOL.md`): made-up places are pumped, recover and are pumped again. 20 runs, 12 hidden stations each. Typical miss (RMSE, middle of 20 runs), mm a year:

| Method | Miss | Runs the model with memory won |
|---|---:|---:|
| Model with memory | 3.7 | |
| Simple formula told the old low | 4.3 | 14 of 20 |
| Same model, memory switched off | 9.4 | 20 of 20 |
| One-line formula | 9.7 | 20 of 20 |
| Guessing from nearby stations [7] | 16.6 | 20 of 20 |

**Steady pumping only**, one run, 28 stations to fit and 12 hidden: model 2.35, nearby-station guess 4.19, one-line formula 2.34. The model ties the formula here because the past does not matter yet. It also leans low more than the neighbour guess (−1.40 against −1.23), and its 80% range held 12 of 12 true values only because it is 12.5 mm a year wide.

In both tests the true values come from the model's own equations. They show what memory adds in principle, not accuracy on real ground.

**Against published evidence.** After Houston-Galveston cut groundwater withdrawal, permanent compaction slowed from as much as about 40 mm a year in the early 1980s to negligible amounts by 2000 in some areas, land rose only in places, and about 90% of compaction is permanent [8]. The same study found slow creep that this model leaves out. The model's tenfold gap between permanent and springy storage is the low end of the published 10 to over 100 [8]. The absolute storage values, 100 m clay thickness and 2-year delay are assumptions.

## Presentation

Seven pages in plain words: Start, Try it, History, What if, Test, How it works, Report. A Guided tour plays the whole path.

## Challenges and what comes next

The hardest part was being honest about the tests. Next: run the same hold-out test on real station records and publish the result whichever way it falls, then add creep.

## AI disclosure

The first version of the model, tests and text was built with Muse. GPT gave concept input on the picture of the earth block. Claude Code built the current interface, the added tests including the memory test and its written setup, the source lookup and this draft. The method grew out of my earlier TerraGauge Houston subsidence project; the code here is new for this event.

## Source code

github.com/aquatichan/compactionlab

## Screenshots, in order (`screenshots/polished/`)

1. `mission-1440.png` 2. `lab-1440.png` 3. `memory-1440.png` 4. `proof-1440.png` 5. `uncertainty-1440.png` 6. `method-1440.png`

## Sources

- [1] https://doi.org/10.3133/ofr03233
- [2] https://doi.org/10.3133/twri06A2
- [7] https://doi.org/10.1145/800186.810616
- [8] https://piahs.copernicus.org/articles/382/315/2020/
- [9] https://hgsubsidence.org/science-research/what-is-subsidence/
