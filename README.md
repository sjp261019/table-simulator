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
- **Ground photo**: the AR & files tab takes one image to stretch over the layout.
- Files and settings stay in the browser. "Save project" writes everything into one JSON file that "Open" restores.

## The train

KATO N-scale E5 "Hayabusa", six cars: the basic set (two noses and the pantograph car) plus add-on set A 10-1970 (three middle cars). It is fixed; oval or circle is the only choice on the page. Body sizes are the full-size train at 1:160. R315 is KATO's stated minimum curve. Wheel, bogie, coupling-gap, shield and rail heights are estimates. The oval is R315 curves with one 124 mm straight a side; the circle is R315.

## iPhone AR

In Safari on an iPhone, "AR" (or "View in your room" in the AR & files tab) opens the camera with the table at real size and the train running, using Apple's AR Quick Look. Elsewhere the same section downloads `table.usdz` to AirDrop to an iPhone. Falling particles and lighting effects are not included.

To reach a local copy from an iPhone on the same Wi-Fi, run `npm run phone` and open the Network address it prints. That makes the page visible to other devices on the network while it runs.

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
