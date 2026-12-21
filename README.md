# CTAO 3D rendering

Browser 3D models of CTAO telescopes and of the CTAO-North (La Palma) and CTAO-South (Paranal, Chile) arrays, built with three.js. No build step: open the HTML files directly, or use the GitHub Pages site.

## Pages

- `ctao-north.html`: the CTAO-North Alpha configuration (4 LSTs + 9 MSTs) at their prod6 positions, plus MAGIC-I/II, on illustrative terrain.
- `ctao-south.html`: the CTAO-South Alpha configuration (14 MSTs + 37 SSTs), with the 4 LSTs planned for a later phase as an optional layer and the VLT and ELT as approximate landmarks.
- `lst.html`, `mst.html`, `sst.html`: standalone telescope models.
- `index.html`: the home page, with the three telescopes drawn to scale.
- `about.html`: how the 3D models are built and the physical model of the showers (a readable version of `SHOWER_MODEL.md`).

On both array pages all telescopes point together. Showers are simulated, projected into every camera, and shown in an event display.

## Code layout

- `js/common.js`: geometry helpers, noise, materials, night sky, the 1855-pixel camera face and pixel colours.
- `js/parts.js`: modelling kit shared by the telescope builders: struts, ball nodes, ropes, box beams, gratings, handrails, stairs, people, and `bake()`, which merges meshes to keep the draw-call count low.
- `js/lstcam.js`: LSTCam pixel positions from the prod6 camera description, used for the LST and MST cameras.
- `js/lst.js`, `js/mst.js`, `js/sst.js`, `js/magic.js`: one builder per telescope type.
- `js/viewer.js`: the scene shared by the three telescope pages (ground, sky, day/dusk/night light, people for scale, controls, picking).
- `js/array.js`: the array scene (terrain, roads, pointing, showers, event display, picking), configured per site by `ctao-north.html` and `ctao-south.html`.
- `css/base.css`: font, colours and top bar, on every page. `css/scene.css`: the 3D pages. `css/site.css`: the home page and `about.html`.
- `js/film.js`: the simulated camera image on the home page.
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

## License

- The code (HTML, CSS and JavaScript, including the 3D models they build) is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). See `LICENSE` and `NOTICE`.
- The documentation (`*.md`) and the images in `img/` are licensed under the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) license (CC BY 4.0). See `LICENSE-CC-BY-4.0`.

You can share, adapt and reuse the work, including commercially, as long as you credit it: cite this repository and its author, and keep the license notices.
