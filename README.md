# Gothic Vault & Masonry Thrust-Line Studio

Architectural graphic-statics and masonry arch equilibrium workbench with funicular thrust lines, middle-third kern, flying buttresses, factor of safety and hinge-collapse detection.

**Browser app:** https://clayfolks.github.io/gothic-vault-thrust-studio/

**Pro:** $4.99 one-time, lifetime license.

## Languages and tech stack

| Component | Languages & Technologies |
| --- | --- |
| Browser studio (PWA) | TypeScript, HTML5 Canvas, SVG export, CSS3, JavaScript |
| Equilibrium solver CLI / library | Rust (rust/, standard library only) |
| Data interchange | JSON, SVG |

## Features

- Pointed Gothic, Roman semicircular and catenary arches drawn as a dimensioned blueprint elevation with voussoir stereotomy.
- Live funicular thrust line and middle-third kern boundaries, joint-eccentricity chart and graphic-statics force polygon.
- Flying-buttress counterweight slider and application level, extrados surcharge, voussoir count, span, rise, thickness, depth and density.
- Geometric factor of safety (Heyman), admissible crown-thrust range, stability state and hinge-collapse detection.

### Pro

- Catenary arch geometry.
- Minimum-thickness study, hinge report and buttress sensitivity sweep.
- SVG blueprint and JSON export.

## Activation

Click **Unlock Pro**, paste your CF-GVT-... license key or a ClayFolks All-Access Pass key, and click **Activate**.

## Running locally and testing

```bash
python3 -m http.server 8000 --directory web

# Rust solver
cd rust && cargo build --release
./target/release/gothic-vault-thrust --arch gothic --span 8 --thickness 0.55 --rise 0.87 --voussoirs 21

# Rebuild the browser app from TypeScript
npm run build

# Tests
npm test
```

Publish the contents of the web/ directory to GitHub Pages. Do not commit the local license key files in store/.

## License

MIT - Copyright (c) 2026 ClayFolks.
