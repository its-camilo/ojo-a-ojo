[Español](README.es.md)

# Ojo a Ojo

**Academic visual-screening prototype** using **3D** optical illusions on a phone in a basic cardboard **Google Cardboard** viewer.

- **Course:** Computación Visual (Visual Computing), UNAL Bogotá 2026-2, Project 3
- **Professor:** Jean Pierre Charalambos
- **Stack:** JavaScript (ES modules), Vite, Three.js, GLSL `#version 300 es`, modular CSS (no TypeScript or UI frameworks). Playwright for end-to-end tests.

> **Ethical notice:** This software is an **exploratory first filter**, not a clinical diagnostic or treatment tool. Any finding must be referred to an optometric or ophthalmological evaluation.

## Run

```bash
npm install
npm run dev      # development
npm run build    # production → dist/
npm run preview  # serve the build
npm run test:e2e # Playwright (Chromium) against the build
```

`npm run test:e2e:install` installs the Playwright Chromium browser.

### Deploy on Vercel

`vercel.json` is included. The original README says: framework Vite, `buildCommand` `npm run build`, output `dist/`; add `manifest.webmanifest` and landscape orientation for PWA-like use on iPhone (works around the lack of `requestFullscreen` in Safari). `public/manifest.webmanifest` exists in the repo.

## Structure

```
index.html
src/
├── main.js                 # Entry point
├── app/                    # bootstrap, router, state
├── domain/                 # arcsec, moduleRegistry, moduleResults, psychophysics, sessionState, summaryScreening
├── modules/                # 4 illusions: Module1Balance, Module2HollowMask, Module3Ames, Module4RDS (+ helpers)
├── rendering/              # StereoRenderer, GazeDwell, ViewerSession, gazeButton, textures, render quality
├── services/               # calibration layout, desktop controls, device orientation, screen detection, storage
├── shaders/                # GLSL files (+ includes/color_ops.glsl)
└── styles/                 # calibration, global, screens, viewer CSS
tests/                      # Playwright specs
docs/literatura.md          # literature dossier
Informe.pdf, Presentacion.pdf
```

`README.es.md` is the original Spanish README. Its architecture diagram lists directories (`src/ui/screens`, `src/viewer`, `src/utils`) that are not in the repository; the tree above reflects the actual files.

## Stereo pipeline (render-to-texture)

Inspired by the *Stereo* and *Render to texture* chapters of the [vcnotebook](https://vcnotebook.gitlab.io/docs/):

1. Two cameras separated by ±IPD/2 (`ipd = 0` in monocular rounds).
2. Each eye renders to a `WebGLRenderTarget`.
3. A composition pass with Brown-Conrady **barrel pre-distortion** (Google Cardboard SDK):

   `p' = p (1 + k1 r² + k2 r⁴)` with the official defaults `k1 = 0.33582564`, `k2 = 0.55348791` (adjustable in calibration).

Files: `src/shaders/stereo-compose.*.glsl`, `src/rendering/StereoRenderer.js`.

### Linear-light color (`shading/color_ops`)

Module 1's dichoptic contrasts use `srgb2lin` / `lin2srgb` from the notebook in `src/shaders/includes/color_ops.glsl`, inserted into fragment shaders.

### 3D modules (v1)

| # | Approach | Implementation |
|---|---------|----------------|
| 1 | Interocular balance / suppression | 3D objects on camera layers + 1-up/1-down staircase (Martín et al., 2020) |
| 2 | Hollow-Mask | Procedural concave face; mono vs. stereo round (Hill & Bruce, 1993) |
| 3 | Ames room | Trapezoidal room; scale judgment (Gehringer & Engel, 1986) |
| 4 | Coarse RDS | `InstancedMesh` + particle shader; disparity in px and arcsec (Julesz, 1960; Bonfanti et al., 2015) |

Interaction in the viewer: central **gaze dwell** (~1.5 s) with a reticle and raycast; click/tap/Enter as a fallback.

## How to test

### Desktop / demo

1. Start → **Desktop mode**.
2. Calibration (PPI with an ISO 7810 card, IPD, Nonius, k1/k2) → Save.
3. Choose a view mode: SBS+barrel, flat SBS or monocular.
4. Open each module; drag the mouse or use arrow keys to aim the gaze; confirm with dwell, click or Enter.
5. **Summary** → export JSON.

### Android

- Calibration in full screen; modules can use `requestFullscreen` and the gyroscope.

### iPhone (Safari)

- Add to the home screen (manifest `display: standalone`).
- In calibration, tap **Activar giroscopio** (`DeviceOrientationEvent.requestPermission`) inside a user gesture.
- Use landscape and `100dvh` / `viewport-fit=cover` (already configured).
- 3 s countdown before inserting the phone into the cardboard viewer.

The on-screen UI text is in Spanish.

## Verified references (summary)

Only sources from the project dossier; see `docs/literatura.md` (copy of the verified dossier):

- Ding & Sperling (2006); Martín et al. (2020): binocular balance / 1-up/1-down staircase.
- Hill & Bruce (1993); Gregory (1970): hollow mask.
- Gehringer & Engel (1986); Ittelson (1952): Ames room.
- Julesz (1960); Bonfanti et al. (2015): RDS and the arcsec limit on mobile.
- Li et al. (2020): PPI calibration with a card.
- Google Cardboard Manufacturer Help: k1, k2, viewer geometry.
- vcnotebook chapters: [Stereo](https://vcnotebook.gitlab.io/docs/immersive/stereo/), [Color Ops](https://vcnotebook.gitlab.io/docs/shading/color_ops/), [Render to texture](https://vcnotebook.gitlab.io/docs/archetypes/render-to-texture/), [Picking](https://vcnotebook.gitlab.io/docs/visibility/picking/), [Particles](https://vcnotebook.gitlab.io/docs/geometry/particles/), [Projection](https://vcnotebook.gitlab.io/docs/foundations/projection/).

## GLSL `#version 300 es`

Each shader in `src/shaders/**/*.glsl` declares `#version 300 es` in its source (a course requirement). At runtime, Three.js also emits the directive via `glslVersion: THREE.GLSL3`; `prepareGlslForThree()` removes the duplicate when compiling.

## License

Academic prototype, UNAL, for educational use. No LICENSE file in the repository.
