# CTAO 3D rendering

Browser 3D models of CTAO telescopes and of the CTAO-North (La Palma) and CTAO-South (Paranal, Chile) arrays, built with three.js. No build step: open the HTML files directly, or use the GitHub Pages site.

## Pages

- `tour.html`: a two-minute guided tour that follows one gamma ray from its galaxy to the sky map, with camera images from the CTAO simulations. `tour.html?kiosk` starts by itself and loops, for exhibitions.
- `quiz.html`: "Gamma ray or cosmic ray?", 120 simulated showers to look at and to sort.
- `ctao-north.html`: the CTAO-North Alpha configuration (4 LSTs + 9 MSTs) at their prod6 positions, plus MAGIC-I/II, on illustrative terrain.
- `ctao-south.html`: the CTAO-South Alpha configuration (14 MSTs + 37 SSTs), with the 4 LSTs planned for a later phase as an optional layer and the VLT and ELT as approximate landmarks.
- `lst.html`, `mst.html`, `sst.html`: standalone telescope models.
- `index.html`: the home page, with the three telescopes drawn to scale.
- `about.html`: how the 3D models are built and the physical model of the showers (a readable version of `SHOWER_MODEL.md`).

On both array pages you choose a target or chase a gamma-ray burst, and all telescopes point together. Showers are simulated, projected into every camera, and shown in an event display.

## Code layout

- `js/common.js`: geometry helpers, noise, materials, scene light, the 1855-pixel camera face and pixel colours.
- `js/parts.js`: modelling kit shared by the telescope builders: struts, ball nodes, ropes, box beams, gratings, handrails, stairs, people, and `bake()`, which merges meshes to keep the draw-call count low.
- `js/lstcam.js`: LSTCam pixel positions from the prod6 camera description, used for the LST and MST cameras.
- `js/lst.js`, `js/mst.js`, `js/sst.js`, `js/magic.js`: one builder per telescope type.
- `js/viewer.js`: the scene shared by the three telescope pages (ground, sky, day/dusk/night light, people for scale, controls, picking).
- `js/array-scene.js`: the array scene (terrain, telescopes, roads, landmarks), shared by the array pages and the tour. `js/north.js` holds the northern site; the southern one is in `ctao-south.html`.
- `js/array.js`: the array pages (targets, bursts, showers, event display, picking).
- `js/sky.js`: the night sky for a latitude and a sidereal time, with the real stars and Milky Way.
- `js/shower.js`: the drawn cascade (a small Monte Carlo), its Cherenkov photons and the light on the ground.
- `js/tour.js`: the tour. Everything on screen is a function of the time, so any moment can be replayed.
- `js/earth.js`: the Earth from high up, with its atmosphere, for the descent in the tour.
- `js/event.js`: reads the camera images in `data/`, rebuilds 40 ns recordings from them (shower light plus night-sky noise) and draws them. `js/quiz.js`: the game.
- `data/`: camera images and directions from the CTAO simulations, the star catalogue, the Milky Way and the satellite pictures, as scripts so that the pages work without a server. Made by `tools/make_events.py`, `tools/make_stars.py`, `tools/make_milkyway.py` and `tools/make_earth.py`.
- `css/base.css`: font, colours and top bar, on every page. `css/scene.css`: the 3D pages. `css/site.css`: the home page and `about.html`. `css/tour.css`, `css/quiz.css`: the tour and the game.
- `js/film.js`: the camera image on the home page.
- `tools/cutouts.html`: draws the telescopes on a transparent background at one scale. The home page line-up (`img/cutout-*.webp`) comes from it.
- `fonts/archivo.woff2`: the Archivo typeface, under the SIL Open Font License (`fonts/OFL.txt`).

The telescope pages and the array pages use the same builders. The telescope pages call `makeMaterials({ hi: true })`, which adds small parts (bolts, stairs, facet brackets); the array pages leave them out. Add `?light=dusk` or `?light=night` to a telescope page to open it in that light.

## Sources and accuracy

Each model mixes published values with estimates from photos. The summaries list which is which, with links:

- `LST_summary.md`, `MST_summary.md`, `SST_summary.md`
- `CTAO_North_summary.md`: telescope positions, the mapping from prod6 IDs to LSTN/MSTN names, and how ground heights were derived.
- `CTAO_South_summary.md`: MST positions from the prod5 Paranal simulation, SST positions read off the prod6 layout figure (about ±5 m), and the terrain derivation.

- `SHOWER_MODEL.md`: the air-shower physics used on the array pages (shower maximum, light pool, photoelectrons, trigger, timing), with sources.

The terrain, roads, vegetation and landmarks are illustrative. The shower model follows published scaling laws but is a simplified, closed-form model, not a full simulation.

## Data

- The images and event lists in `data/events.js`, `data/quiz.js` and `data/skymap.js` come from *CTAO Monte Carlo Simulations - Eventlists on DL2 data level - prod5* by the CTA Observatory, the CTA Consortium, M. Linhoff, L. Arrabito, A. Faure, K. Kosack, G. Maier and T. Vuillaume (2022), [doi:10.5281/zenodo.7298569](https://doi.org/10.5281/zenodo.7298569), under CC BY 4.0. Changes: a selection of events, pixel values rounded, pixels renumbered; in the sky map the gamma rays are moved onto one source. The authors note that the data are preliminary and do not show the final performance of CTAO.
- The stars in `data/stars.js` come from the [Bright Star Catalogue, 5th edition](http://tdc-www.harvard.edu/catalogs/bsc5.html) (Hoffleit & Warren 1991).
- The Milky Way in `data/milkyway.js` comes from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), NASA/Goddard Space Flight Center Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC. Changes: cropped to galactic latitudes −50° to +40°, single stars removed.
- `data/earth.js` holds the sea and clouds of 2 August 2023 (VIIRS on Suomi NPP) and the city lights of 2016 (Black Marble), from [NASA EOSDIS GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api); the land colours of [Sentinel-2 cloudless 2017](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2017), CC BY 4.0, reprojected and shaded; and heights from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), produced using Copernicus data and information funded by the European Union (EU-DEM layers).

## License

- The files `data/events.js`, `data/quiz.js` and `data/skymap.js` are under CC BY 4.0, like the data they come from. So are the land colours in `data/earth.js`.
- The code (HTML, CSS and JavaScript, including the 3D models they build) is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). See `LICENSE` and `NOTICE`.
- The documentation (`*.md`) and the images in `img/` are licensed under the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) license (CC BY 4.0). See `LICENSE-CC-BY-4.0`.

You can share, adapt and reuse the work, including commercially, as long as you credit it: cite this repository and its author, and keep the license notices.
