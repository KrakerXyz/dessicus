# Dessicus Maximus Plate Studio

[Open the plaque studio](https://dessicus.kraker.xyz) · [Report an issue or suggest a feature](https://github.com/KrakerXyz/dessicus/issues/new) · [Buy me a coffee](https://buymeacoffee.com/9light)

Design filament plaques and matching storage boxes for Dessicus Maximus. The preview opens directly overhead. Drag to rotate, then double-click or select Reset to return to the top view. The browser builds the geometry and exports one Bambu Studio 3MF project. Each plaque and the optional box get their own build plate. Choose **Add storage box** beside the title to create a matching box. Switch between **Plaques** and **Storage box** to edit them without losing your place. To make just a box, add one and remove the starting plaque from **Build plates**.

## Printing

1. Pick a filament from the library or enter your own title, material, item number and color. Add or duplicate plaques for a batch of up to 12. All plaques share a font, layout, lettering style, border, thickness, color mode and edge texture.
2. Preview each typeface in the font menu. The editor and print generator use the same local fonts, including Bungee, Black Ops One, Lobster, Fredoka and Bree Serif. Choose one color or two. Dual-color lettering uses black or white based on the plaque color. You can override the choice per plaque. Raised lettering prints its top 0.44 mm in the contrast color. Recessed text has a lower colored floor in dual mode. Inlay sits flush. The border follows the lettering depth and style. You can turn it off or choose a base-color or contrast border for raised text.
3. In the box editor, choose a slot count, color and plaque thickness. Thickness is shared across the project. When making only a box you can choose any of the three sizes. Each slot follows the finished plaque thickness with 0.35 mm clearance per side. The default box accepts 1–40 plaques. The limit changes with the thickness to keep the length under 235 mm.
4. Choose **Download 3MF** under **Build plates** and open the file **as a project** in Bambu Studio. Select your actual printer, build plate and filament profiles, assign the colors, slice and check the preview before printing. The file uses a 256 mm P1S layout, a 0.4 mm nozzle and PLA placeholders. Material names on labels have no effect on printer temperatures. The preview shows design colors, not physical spool assignments.
5. Face-up plaques and boxes are designed for support-free printing. Face-down inlay enables support under the tapered posts and uses a flat border. Fuzzy skin uses a modifier over the plaque edges above the posts. Check fine strokes in the slicer, especially with long names.

The plaque face is 64 × 22 mm. Post centers are 25 mm apart with 6.55 mm insertion depth. Finished thicknesses are 3.175 mm (⅛ inch) and 3.32 mm, plus 2.60 mm with flush or recessed features. A ¼-inch face would interfere with the container. The storage box has a 19.05 mm base, 6.35 mm dividers and 3.175 mm plaque overhang on each side. Print one fit sample with your filament before committing to a batch.

The catalog is a snapshot of Bambu Studio's bundled BBL filament color codes with 342 entries across 48 material labels. Multicolor swatches use the first listed color for the printed body. New releases and regional variants may need manual entry. Dessicus is an independent project.

## Privacy

The last project and settings are saved in this browser's local storage. Clearing this site's storage removes that copy. When a download is generated, the site logs **the exact text you entered**, including custom names, materials and item numbers, along with colors, settings, slot counts and plate numbers. Keep private information out of labels.

Visits, named interactions, diagnostics, session identifiers, browser information and IP addresses are also logged. Draft text, search terms and the 3MF file stay in the browser. The hosted service retains operational logs for up to 180 days.

## Development

Use Node.js 24 or later and npm. Development uses Vite on port 4600 with a Fastify API on 4601.

```sh
npm ci
npm start
```

Open http://localhost:4600. To check TypeScript, linting, mesh fit and telemetry, then run the browser test against a production build, use the following commands.

```sh
npm run validate
npm run build
npx playwright install chromium
node tests/smoke.mjs
```

For an installed Chromium browser set `CHROME_PATH`. The smoke test writes screenshots and a sample project to the temporary directory or `OUTPUT`. Run `node --import tsx tests/samples.ts` to generate a mixed five-plate project for slicer tests.

Vue and Three.js provide the editor and preview. A web worker uses Manifold WASM, OpenType.js and fflate to build the same meshes for display and export. The production server serves the assets, health checks at `/healthz` and `/api/health`, and a bounded same-origin event endpoint at `POST /_wiz`. Set `NODE_ENV=production` and `APP_ORIGIN` to the site's exact origin. The container listens on port 4600 by default. Bundled client license notices are available at [notices.txt](https://dessicus.kraker.xyz/notices.txt).
