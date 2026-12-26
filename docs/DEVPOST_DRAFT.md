# CompactionLab: how far can we pump before the ground stays down?

*A working teaching and discussion tool, run on a simulated twin.*

**Try it:** https://compactionlab.vercel.app

## Inspiration

In Baytown, near Houston, the Brownwood neighbourhood sank nearly ten feet and was abandoned [9]. Sinking land damages homes, roads and pipes, weakens drainage and adds flood risk [9]. USGS reports more than 10 feet of subsidence near Pasadena, Texas, over 1906-95, caused mainly by groundwater pumping [5].

The frustrating part is that stopping does not undo it. When groundwater withdrawal was cut in the Houston-Galveston region, permanent compaction slowed from as much as about 40 mm a year in the early 1980s to negligible amounts by 2000 in some areas, land rose back only in places, and about 90% of compaction is permanent [8].

Picture a groundwater planner deciding next year's pumping limit. Their question is simple to say: **how far can water levels fall before the sinking becomes permanent?** The answer depends on something a map of today's water levels does not show: how low the water has been before.

## What it does

CompactionLab lets you find that line by moving things around.

1. **Start.** Drag a pump handle on a cut block of ground. The water drops, the clay squeezes, and the permanent part turns red.
2. **Try it.** Pump, release and refill over 30 simulated years. In the default scenario the land sinks 269 mm, and 245 mm of that would stay even if all the water came back.
3. **History.** Two places have the same water level today. A was pumped deep once before and B never was. They end 130 mm apart, and one identical last round of pumping sinks A by 19 mm and B by 200 mm.
4. **What if.** 200 seeded draws of uncertain soil values show a likely range. Soil that is physically impossible is refused.
5. **Test.** See the model's score against simpler methods, run by run.
6. **How it works.** The equations, the assumptions and the sources behind the soil values.
7. **Report.** Print the scenario or export it as JSON or CSV.

## Results

In a simulated test, **remembering past pumping cut the typical miss from 9.4 to 3.7 mm a year**. Places are pumped, recover, then are pumped again. Each method is fitted on 28 places and scored on 12 it has not seen. All true values are made by a simulator. The table shows the middle result of 20 runs; lower is better.

| Method | Typical miss (mm a year) | Runs the memory model won |
|---|---:|---:|
| **Model with memory** | **3.7** | |
| Simple formula that is also told the old low | 4.3 | 14 of 20 |
| Same model, memory switched off | 9.4 | 20 of 20 |
| One-line formula | 9.7 | 20 of 20 |
| Guessing from nearby stations [7] | 16.6 | 20 of 20 |

The model with memory has the smallest miss of the five. The test setup is written in `docs/MEMORY_TEST_PROTOCOL.md`.

## How we built it

The core is a reduced one-dimensional form of the USGS MODFLOW subsidence (SUB) formulation [1][2], in the same family as the newer CSUB package [3]:

- Above the lowest water level the clay has had before, squeeze is springy and comes back.
- Below that level it is mostly permanent, using ten times the storage, and the old low moves down.
- Pressure inside the clay lags the aquifer by a delay time, set to 2 years.

It is plain JavaScript and SVG with no dependencies and no network calls, so it runs from a file on disk. 28 automated tests cover the model's behaviour, the headline numbers and the documents.

## Who benefits and who could be harmed

A planner, a student or a resident can see why "we will pump less later" is not the same as "the land will come back". Pumping less or recharging more are the levers [4].

The app says "simulated" on every page, so a scenario is not mistaken for a forecast about a real property.

## Related work

The Texas SUBSIDE app (https://ckan.tacc.utexas.edu/dataset/groundwatergo-pod-app) shows satellite-measured ground movement and a screening risk score. CompactionLab does not replace it. It is for seeing why past pumping matters.

## Challenges

The hard part was building a test where history actually matters: places that are pumped, recover and are pumped again, scored on locations the model has not seen.

## What we learned

Knowing how low the water has been before matters as much as knowing where it is today. A fair baseline that gets the same information is the most useful check we had.

## What's next

Add creep and slower, layered drainage, then rerun the same real-data rule.

## Limits

The app runs on a simulated twin and is not a forecast for any place or property. In a separate offline test on 13 real Houston sites [10][11], fitted to 2000 and asked about 2001-2023, the model did no better than assuming nothing changes (median miss 24.9 mm for both). Its lead in the simulated test also disappears if the clay drains much more slowly than the assumed 2 years, and on steady pumping it only ties a one-line formula (2.35 against 2.34, with a nearby-station guess at 4.19). The 80% range on that test is 12.5 mm a year wide. It leaves out slow creep [8] and more than one clay layer, and no planner or resident has tried it yet. Records from one measuring well should not be carried over to a neighbouring area [6].

## Attribution and AI tools

The method grew out of my earlier TerraGauge Houston subsidence project; the code here is new for this event. The first version of the model, tests and text was built with Muse. GPT gave concept input on the earth-block picture. Claude Code built the current interface, the scenario layer, the added tests including the memory test and its written setup, the source lookup and this text. The voiceover in the video was generated with ElevenLabs.

## Source code

https://github.com/aquatichan/compactionlab

To rerun the real Houston test: `node scripts/houston.mjs` (see "Real Houston test" in the README).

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
10. Adams, A.C., and Ramage, J.K., 2024, Cumulative compaction (from site activation through 2023) of subsurface sediments in the Chicot and Evangeline aquifers in the greater Houston Area, Texas (ver. 6.0): USGS data release. https://doi.org/10.5066/P9YGUE2V
11. U.S. Geological Survey, Water Data for the Nation, field water-level measurements. https://api.waterdata.usgs.gov/
