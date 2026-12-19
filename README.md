# Dessicus Maximus Plate Studio

[Open the plaque studio](https://dessicus.kraker.xyz) · [Report an issue or suggest a feature](https://github.com/KrakerXyz/dessicus/issues/new) · [Buy me a coffee](https://buymeacoffee.com/9light)

Design filament plaques and matching storage boxes for Dessicus Maximus. The preview opens directly overhead. Drag to rotate, then double-click or select Reset to return to the top view. The browser builds the geometry and exports one Bambu Studio 3MF project. Each plaque and the optional box get their own build plate. Choose **Add storage box** beside the title to create a matching box. Switch between **Plaques** and **Storage box** to edit them without losing your place. To make just a box, add one and remove the starting plaque from **Build plates**.

## Printing

1. Pick a filament from the library or enter your own title, material, item number and color. Add or duplicate plaques for a batch of up to 12. All plaques share a font, layout, lettering style, border, border position and color mode.
2. Preview each typeface in the font menu. The editor and print generator use the same local fonts, including Bungee, Black Ops One, Lobster, Fredoka and Bree Serif. Choose one color or two. Dual-color lettering uses black or white based on the plaque color. You can override the choice per plaque. Raised lettering prints its top 0.44 mm in the contrast color. Recessed text has a lower colored floor in dual mode. Inlay sits flush. The border follows the lettering depth and style. **Inset** leaves a margin around the line. **Perimeter** runs along the rounded outer edge of the plaque and follows the bevel on raised designs. You can turn it off or choose a base-color or contrast border for raised text.
3. Choose a box color and 1–41 slots. All boxes accept any mix of raised, recessed and inlaid plaques. Each 3.72 mm slot allows 0.35 mm per side for the tallest design. The maximum box length is 231.54 mm.
4. Choose **Download 3MF** under **Build plates** and open the file **as a project** in Bambu Studio. Confirm your actual printer, build plate, filament profiles and AMS assignments, then slice and check the preview. The file uses a 340 × 320 mm Bambu Lab H2S layout for 1.75 mm filament with a 0.4 mm nozzle and a textured PEI plate.

### Filament matching

Selecting a library entry assigns its Bambu Studio factory preset and color to the plaque body. Each material and color combination gets a separate project filament, even when two materials have the same color. PLA plaques share black or white PLA Basic lettering. For other materials the contrast color uses the body's preset. Confirm the physical spools in Bambu Studio when switching printers or syncing your AMS.

Custom entries and storage boxes use PLA Basic as a placeholder. The three material-only presets let you choose a name and color without a catalog item number. Editing a title or swatch preserves the selected material. Changing the material or item number to a different product switches to a custom entry.

The 64 × 22 mm plaque and its post shafts are both 2.42 mm thick. Raised features add 0.60 mm for a total of 3.02 mm. The posts are 25 mm apart, center to center, and reach 6 mm into the existing cap. Their 45° tips let both shafts start on the bed even when the lettering faces down. The storage box has a 19.05 mm base, 6.35 mm dividers and 3.175 mm plaque overhang on each side. Print one fit sample with your filament before committing to a batch.

The catalog is a snapshot of Bambu Studio's bundled BBL filament color codes with 332 colors across 47 material families and three additional presets with no catalog swatches. Search for **nylon** or **multicolor** to find specialty materials. The preview uses the first color for multicolor swatches. The 3MF keeps the full factory swatch and opacity until you edit the color. New releases and regional variants may need manual entry. To refresh the preset data from Bambu Studio's factory profiles, run `node scripts/filament-presets.mjs /path/to/BambuStudio/system > core/src/filamentPresets.json` and run the tests against the updated catalog. Dessicus is an independent project.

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
