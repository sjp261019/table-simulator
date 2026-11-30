# Table Simulator

A 3D preview of a glass-top table with a model train running inside it. Built with Three.js (WebGL) and Vite.

```bash
npm install
npm run dev
```

`npm test` runs the geometry and fit tests. `npm run build` writes a static site to `dist/`.

## Adding a real table and train

- **Dimensions**: the table's outside size and base are locked; inside depth, border and glass are in the Table tab. Defaults, including the fixed train and track sizes, are in `DEFAULTS` in `src/config.js` (all mm).
- **Table**: modelled on CO2786 (36 × 36 × 18 in). Leg, slat, rail and shelf sizes were measured from the product photo.
- **Photos and models**: use the Files tab.
  - Finish and ground photos become textures.
  - GLB models are stretched to the entered dimensions. Draco-compressed files are not supported; plain and Meshopt files are.
  - Reference photos can be laid over the 3D view to compare.
- Files and settings stay in the browser. "Save project" writes everything into one JSON file that "Open" restores.

## The train

KATO N-scale E5 "Hayabusa", six cars: the basic set (two noses and the pantograph car) plus add-on set A 10-1970 (three middle cars). It is fixed; oval or circle is the only choice on the page. Body sizes are the full-size train at 1:160. R315 is KATO's stated minimum curve. Wheel, bogie, coupling-gap, shield and rail heights are estimates. The oval is R315 curves with one 124 mm straight a side; the circle is R315.

## Fit check

Live checks for headroom under the glass, side clearance (including overhang on curves), tightest curve, train length, and whether the layout stays hidden behind the apron.

## Code map

| Path | Role |
| --- | --- |
| `src/config.js` | Defaults, scales, units |
| `src/path.js`, `src/fit.js` | Track geometry and clearances (pure, tested) |
| `src/scene/` | Table, glass, track, train, scenery, lighting, cameras |
| `src/assets.js` | Uploaded files (IndexedDB) |
| `src/ui/` | Settings panel |
