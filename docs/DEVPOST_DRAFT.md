# CompactionLab

## Project description

Pump too much groundwater and the land sinks for good. CompactionLab is a simulator for anyone deciding how hard to pump: it shows how much of the sinking would come back if the water returned, and how much never will. Everything in it is a simulated twin; it holds no real Houston measurements.

## Inspiration

In Baytown, near Houston, the Brownwood neighbourhood sank nearly ten feet and was abandoned [9]. Sinking land means damaged homes, roads and pipes, weaker drainage and more flood risk [9]. USGS reports more than 10 feet of subsidence near Pasadena, Texas, over 1906-95, caused mainly by groundwater pumping [5]; pumping less or recharging more are the levers [4]. A map of today's sinking cannot say what happens if pumping changes, or how much would be permanent.

## Who it is for and what it changes (impact)

A groundwater planner choosing how far to let water levels fall. The line to watch is the lowest level the clay has had before. Above it, sinking is small and comes back. Below it, most of it stays. It is also for explaining that line to residents. It is a teaching and discussion tool, not a forecast for any property.

## What is new (innovation)

The hero control is the method itself: drag a pump on a cut block of ground and watch the permanent part turn red. The model remembers past pumping, so two places with the same water level today can behave very differently. It also says no: ask it to forecast real Houston and it refuses.

## How it works (technical)

A reduced one-dimensional form of the MODFLOW SUB formulation [1]. Squeeze is springy above the previous lowest water level and permanent below it [2]. Pressure inside the clay lags the aquifer by one delay time. It follows the approach of the USGS subsidence packages [1][3]. Plain JavaScript and SVG, no dependencies or network calls, 28 automated tests.

## Science and maths (accuracy)

**Does memory help?** Setup written down before the first run (`docs/MEMORY_TEST_PROTOCOL.md`; it was committed together with the results, so the repository cannot show the order): made-up places are pumped, recover and are pumped again. 20 runs, 12 hidden stations each. Typical miss (RMSE, middle of 20 runs), mm a year:

| Method | Miss | Runs the model with memory won |
|---|---:|---:|
| Model with memory | 3.7 | |
| Simple formula told the old low | 4.3 | 14 of 20 |
| Same model, memory switched off | 9.4 | 20 of 20 |
| One-line formula | 9.7 | 20 of 20 |
| Guessing from nearby stations [7] | 16.6 | 20 of 20 |

**Where it breaks** (checked after the results). The model assumes a 2-year drainage delay. With the true delay near 4 years it still wins (3.0 against 3.6 for the formula told the old low); near 8 years that formula wins (3.2 against 3.5); near 16 years the model with memory switched off does better too (2.9 against 3.7). Guessing the average of the fitting places scores 14.3, better than the nearby-station guess, so that row is a weak yardstick.

**Steady pumping only**, one run, 28 stations to fit and 12 hidden: model 2.35, nearby-station guess 4.19, one-line formula 2.34. The model ties the formula here because the past does not matter yet. It also leans low more than the neighbour guess (−1.40 against −1.23), and its 80% range held 12 of 12 simulated readings (true value plus noise) only because it is 12.5 mm a year wide.

In both tests the true values come from the model's own equations. They show what memory adds in principle, not accuracy on real ground.

**Against published evidence.** After Houston-Galveston cut groundwater withdrawal, permanent compaction slowed from as much as about 40 mm a year in the early 1980s to negligible amounts by 2000 in some areas, land rose only in places, and about 90% of compaction is permanent [8]. The same study found slow creep that this model leaves out. The model's tenfold gap between permanent and springy storage is an assumption, well below the 100 to 1,000 times reported for Houston [8]. The absolute storage values, 100 m clay thickness and 2-year delay are assumptions.

**Other tools.** The Texas SUBSIDE app (https://ckan.tacc.utexas.edu/dataset/groundwatergo-pod-app) shows satellite-measured ground movement and a screening risk score. CompactionLab does not replace it; it is for seeing why past pumping matters.

## Presentation

Seven pages in plain words: Start, Try it, History, What if, Test, How it works, Report. A Guided tour plays the whole path.

## Challenges and what comes next

The hardest part was being honest about the tests. Next: run the same hold-out test on real station records and publish the result whichever way it falls, then add creep. USGS records warn against carrying a compaction rate from one measuring well to a neighbouring area [6].

## AI disclosure

The first version of the model, tests and text was built with Muse. GPT gave concept input on the picture of the earth block. Claude Code built the current interface, the added tests including the memory test and its written setup, the source lookup and this draft. The method grew out of my earlier TerraGauge Houston subsidence project; the code here is new for this event.

## Try it

Live demo: https://compactionlab.vercel.app

## Source code

github.com/aquatichan/compactionlab

## Screenshots, in order (`screenshots/polished/`)

1. `mission-1440.png` 2. `lab-1440.png` 3. `memory-1440.png` 4. `proof-1440.png` 5. `uncertainty-1440.png` 6. `method-1440.png`

## Sources

1. Hoffmann, J., Leake, S.A., Galloway, D., and Wilson, A.M., 2003, MODFLOW-2000 ground-water model: user guide to the Subsidence and Aquifer-System Compaction (SUB) Package. USGS Open-File Report 2003-233, 44 p. https://doi.org/10.3133/ofr03233
2. Leake, S.A., and Prudic, D.E., 1991, Documentation of a computer program to simulate aquifer-system compaction using the modular finite-difference ground-water flow model. USGS Techniques of Water-Resources Investigations 06-A2, 68 p. https://doi.org/10.3133/twri06A2
3. Hughes, J.D., Leake, S.A., Galloway, D.L., and White, J.T., 2022, Documentation for the Skeletal Storage, Compaction, and Subsidence (CSUB) Package of MODFLOW 6. USGS Techniques and Methods, book 6, chap. A62, 57 p. https://doi.org/10.3133/tm6A62
4. Galloway, D.L., and Burbey, T.J., 2011, Review: Regional land subsidence accompanying groundwater extraction. Hydrogeology Journal, v. 19, no. 8, p. 1459–1486. https://doi.org/10.1007/s10040-011-0775-5
5. Stork, S.V., and Sneed, M., 2002, Houston-Galveston Bay area, Texas, from space: a new tool for mapping land subsidence. USGS Fact Sheet 110-02. https://pubs.usgs.gov/fs/fs-110-02/Fact%20Sheet%20110-02.htm
6. Kasmarek, M.C., Ramage, J.K., and Johnson, M.R., 2016, Water-level altitudes 2016 and water-level changes in the Chicot, Evangeline, and Jasper aquifers and compaction 1973–2015 in the Chicot and Evangeline aquifers, Houston-Galveston region, Texas. USGS Scientific Investigations Map 3365. https://doi.org/10.3133/sim3365
7. Shepard, D., 1968, A two-dimensional interpolation function for irregularly-spaced data. Proceedings of the 1968 ACM National Conference, p. 517–524. https://doi.org/10.1145/800186.810616
8. Liu, Y., Li, J., Fang, Z.N., Rashvand, M., and Griffin, T., 2020, The secondary consolidation (creep) due to geohistorical overburden pressure in the Houston-Galveston region, Texas. Proceedings of IAHS, v. 382, p. 315–320. https://piahs.copernicus.org/articles/382/315/2020/
9. Harris-Galveston Subsidence District, What is subsidence? (read Dec 25, 2026). https://hgsubsidence.org/science-research/what-is-subsidence/
