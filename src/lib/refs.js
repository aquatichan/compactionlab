// References as verified for this project on Dec 25. URLs and DOIs verbatim.
export const REFS = [
  { n: 1, text: 'Hoffmann, J., Leake, S.A., Galloway, D., and Wilson, A.M., 2003, MODFLOW-2000 ground-water model: user guide to the Subsidence and Aquifer-System Compaction (SUB) Package. USGS Open-File Report 2003-233, 44 p.', urls: ['https://doi.org/10.3133/ofr03233', 'https://pubs.usgs.gov/publication/ofr03233'] },
  { n: 2, text: 'Leake, S.A., and Prudic, D.E., 1991, Documentation of a computer program to simulate aquifer-system compaction using the modular finite-difference ground-water flow model. USGS Techniques of Water-Resources Investigations 06-A2, 68 p.', urls: ['https://doi.org/10.3133/twri06A2', 'https://pubs.usgs.gov/publication/twri06A2'] },
  { n: 3, text: 'Hughes, J.D., Leake, S.A., Galloway, D.L., and White, J.T., 2022, Documentation for the Skeletal Storage, Compaction, and Subsidence (CSUB) Package of MODFLOW 6. USGS Techniques and Methods, book 6, chap. A62, 57 p.', urls: ['https://doi.org/10.3133/tm6A62'] },
  { n: 4, text: 'Galloway, D.L., and Burbey, T.J., 2011, Review: Regional land subsidence accompanying groundwater extraction. Hydrogeology Journal, v. 19, no. 8, p. 1459–1486.', urls: ['https://doi.org/10.1007/s10040-011-0775-5'] },
  { n: 5, text: 'Stork, S.V., and Sneed, M., 2002, Houston-Galveston Bay area, Texas, from space: a new tool for mapping land subsidence. USGS Fact Sheet 110-02.', urls: ['https://pubs.usgs.gov/fs/fs-110-02/Fact%20Sheet%20110-02.htm'] },
  { n: 6, text: 'Kasmarek, M.C., Ramage, J.K., and Johnson, M.R., 2016, Water-level altitudes 2016 and water-level changes in the Chicot, Evangeline, and Jasper aquifers and compaction 1973–2015 in the Chicot and Evangeline aquifers, Houston-Galveston region, Texas. USGS Scientific Investigations Map 3365.', urls: ['https://doi.org/10.3133/sim3365', 'https://pubs.usgs.gov/publication/sim3365'] },
  { n: 7, text: 'Shepard, D., 1968, A two-dimensional interpolation function for irregularly-spaced data. Proceedings of the 1968 ACM National Conference, p. 517–524.', urls: ['https://doi.org/10.1145/800186.810616'] },
  { n: 8, text: 'Liu, Y., Li, J., Fang, Z.N., Rashvand, M., and Griffin, T., 2020, The secondary consolidation (creep) due to geohistorical overburden pressure in the Houston-Galveston region, Texas. Proceedings of IAHS, v. 382, p. 315–320.', urls: ['https://piahs.copernicus.org/articles/382/315/2020/'] },
  { n: 9, text: 'Harris-Galveston Subsidence District, What is subsidence? (read Dec 25, 2026).', urls: ['https://hgsubsidence.org/science-research/what-is-subsidence/'] },
];

export const LIMITS = [
  'One dimension, straight down. No sideways flow of water or soil.',
  'A single compacting clay layer with one delay time τ: an exponential catch-up, not full diffusion through the clay.',
  'The water level is an input you set. It is not solved from wells or coupled flow.',
  'Storage values stay constant through a scenario.',
  'No faulting, uneven settling or poroelastic coupling.',
  'No creep: real clay can keep settling slowly under the weight above it, even after water levels recover.',
  'The uncertainty band covers parameter values only, not errors in the model itself.',
  'Validation is on simulated stations, not real ones.',
];

export const cite = n => `<a class="cite" href="#/method" data-ref="${n}">[${n}]</a>`;
