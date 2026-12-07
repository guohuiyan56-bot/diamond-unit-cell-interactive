# Crystal Structure Interactive Library — English version

English version of the crystal unit-cell interactive model library (13 models).
Translated from the Chinese original (the sibling folder in the same parent
directory). Model data, coordinates, colors, and all numbers are unchanged —
only user-visible text was translated into American English.

## Contents
- `index.html` — gallery (13 models, search + tag filters)
- `models.js` — single data source for all models; to add a model, edit this file only
- `viewer.html` + `viewer.js` — per-model interactive viewer (`viewer.html?id=<model-id>`)
- `app.js`, `preview.js` — gallery/preview helpers
- `vendor/three/` — local Three.js, works offline

## Run
Double-click `index.html`, or more reliably serve over HTTP:

```
python3 -m http.server 8099
```

then open `http://127.0.0.1:8099/`.

## Models (13)
Diamond, Calcium fluoride, Copper, Hexagonal close packing, Sodium chloride,
Dry ice (solid carbon dioxide), Buckminsterfullerene (C60), Magnetite,
Sphalerite (zinc blende), Hematite, Graphite, Cesium chloride, Silicon dioxide.

## Conventions (inherited from the original)
- Colors: the `PALETTE` at the top of `models.js` is the only color source;
  never hard-code a color value in a new model.
- Sectioning: the full unit cell loads by default; use the "Diagonal section"
  button to cut it (solid caps + fog board).
- `geometry.setIndex()` must receive a plain array — a TypedArray silently
  breaks rendering in this slim three.min.js build.
