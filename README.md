# Elevate — independent spatial experience study

A research-backed, early Three.js/Vite starter, NOT an official or dimensionally accurate model. It uses procedural tower massing with documented floor ranges and counts. Tower positions are schematic and floor selectors represent recorded levels, not actual apartment availability. No builder logo, copyrighted reference imagery, live prices or booking are bundled.

## Run
Node 22.12+ recommended. `npm install`, then `npm run dev`. Open the local address printed by Vite. `npm test` checks data reconciliation. `npm run build` builds for deployment. Runtime and visual QA must be done after dependency installation.

## Implemented
- Five individually selectable schematic towers, camera orbit, level selector and raycast picking.
- Scroll-driven and manually controlled reversible floor separation.
- Historical typical layout slots for A/B/C and brochure area data; D/E mapping intentionally unavailable.
- Responsive panel and reduced-motion / WebGL fallback.

## Next
Read `docs/ANTIGRAVITY.md` for the implementation brief and `docs/ASSETS.md` for source acquisition and Higgsfield sequence production. `src/project.json` is the initial source ledger. All supplied numbers are historical or officially recorded, not live inventory.
