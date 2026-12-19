import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
const dir = process.env.OUTPUT || tmpdir();
const local = !process.env.STUDIO_URL;
const base = process.env.STUDIO_URL || 'http://127.0.0.1:4600';
const server = local
    ? spawn(process.execPath, ['server/dist/server/src/index.js'], {
          env: { ...process.env, PORT: '4600', NODE_ENV: 'production', APP_ORIGIN: base },
      })
    : null;
const records = [];
server?.stdout.on('data', (v) => records.push(v.toString()));
server?.stderr.on('data', (v) => console.error(v.toString().slice(0, 390)));
const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
});
try {
    if (local)
        for (let i = 0; i < 70; i++) {
            if (
                await fetch(base + '/healthz')
                    .then((r) => r.ok)
                    .catch(() => false)
            )
                break;
            await new Promise((resolve) => setTimeout(resolve, 150));
        }
    const page = await browser.newPage({ viewport: { width: 1440, height: 1070 }, acceptDownloads: true });
    page.setDefaultTimeout(10000);
    const failures = [],
        relay = [];
    page.on('pageerror', (e) => {
        failures.push(e.message);
        console.log('pageerror', e.message.slice(0, 200));
    });
    page.on('console', (m) => {
        if (m.type() === 'error') console.log('console', m.text().slice(0, 200));
    });
    page.on('response', (r) => {
        if (r.url().endsWith('/_wiz')) relay.push(r.status());
        if (r.status() >= 400) console.log('HTTP', r.status(), new URL(r.url()).pathname);
    });
    await page.goto(base, { waitUntil: 'networkidle' });
    const action = (n) => page.locator('[data-wiz-name="' + n + '"]');
    const ready = async () => {
        await page.waitForTimeout(350);
        await page.waitForSelector('.loading', { state: 'hidden' });
        await page.waitForTimeout(180);
        const e = await page.locator('.preview-message,.error').allTextContents();
        assert.deepEqual(e, []);
    };
    const shoot = async (n) => page.screenshot({ path: join(dir, 'dessicus-' + n + '.png'), fullPage: true });
    const verifyReset = async () => {
        const canvas = page.locator('.viewport canvas');
        const pixels = () => canvas.evaluate((c) => c.toDataURL());
        const initial = await pixels();
        const bounds = await canvas.boundingBox();
        const x = bounds.x + bounds.width / 2,
            y = bounds.y + bounds.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 50, y + 45, { steps: 3 });
        await page.mouse.up();
        await action('zoom_in').click();
        assert.ok((await pixels()) !== initial, 'drag and zoom must change the view');
        await action('reset_view').click();
        assert.ok((await pixels()) === initial, 'reset must restore the original top view and zoom');
        await action('zoom_out').click();
        await canvas.dblclick();
        assert.ok((await pixels()) === initial, 'double-click must also restore the top view');
    };
    await ready();
    const name = 'Dessicus Maximus Plate Studio';
    assert.equal(await page.evaluate(() => document.title), name);
    assert.equal(await page.locator('h1').textContent(), name);
    assert.equal(await page.locator('.queue [data-wiz-name="download"]').count(), 1);
    assert.ok(await action('add_box').isVisible());
    await shoot('main');
    await verifyReset();
    assert.equal(await action('nozzle').inputValue(), '0.4');
    assert.equal(await action('letter_nozzle').inputValue(), '0.4');
    assert.equal(await action('layer').inputValue(), '0.2');
    assert.ok(await action('letter_nozzle').isDisabled());
    await action('printer').selectOption('H2C');
    await action('nozzle').selectOption('0.2');
    assert.equal(await action('letter_nozzle').inputValue(), '0.2');
    assert.equal(await action('layer').inputValue(), '0.1');
    assert.deepEqual(
        await action('layer')
            .locator('option')
            .evaluateAll((nodes) => nodes.map((n) => n.value)),
        ['0.08', '0.1', '0.12'],
    );
    await action('nozzle').selectOption('0.6');
    assert.equal(await action('layer').inputValue(), '0.3');
    assert.ok(await action('letter_nozzle').isDisabled());
    await action('nozzle').selectOption('0.4');
    await action('printer').selectOption('H3C');
    await action('nozzle').selectOption('0.6');
    await action('letter_nozzle').selectOption('0.2');
    assert.equal(await action('layer').inputValue(), '0.2');
    await action('letter_nozzle').selectOption('0.6');
    assert.equal(await action('layer').inputValue(), '0.3');
    await action('nozzle').selectOption('0.4');
    await action('printer').selectOption('H2D');
    await action('letter_nozzle').selectOption('0.2');
    await action('layer').selectOption('0.16');
    await ready();
    await shoot('mixed');
    await action('single').click();
    assert.ok(await action('letter_nozzle').isDisabled());
    assert.equal(await action('letter_nozzle').inputValue(), '0.4');
    await ready();
    await shoot('single');
    await action('dual').click();
    await action('letter_nozzle').selectOption('0.2');
    await ready();
    assert.equal(await action('border').inputValue(), 'contrast');
    await action('letters_recessed').click();
    assert.equal(await action('border').inputValue(), 'recessed');
    await ready();
    await action('border').selectOption('none');
    await action('letters_inlay').click();
    assert.equal(await action('border').inputValue(), 'none');
    await action('border').selectOption('inlay');
    await action('letters_raised').click();
    assert.equal(await action('border').inputValue(), 'contrast');
    await action('add_plaque').click();
    await action('catalog_search').fill('10604');
    await page.locator('.results button').first().click();
    await ready();
    await action('letters_inlay').click();
    assert.equal(await action('border').inputValue(), 'inlay');
    await action('face_down').click();
    assert.equal(await action('border').inputValue(), 'inlay');
    await action('fuzzy').click();
    await action('font').click();
    const previews = await page.evaluate(async () => {
        await document.fonts.ready;
        return Array.from(document.querySelectorAll('#font-options [role="option"] .sample'), (node) => {
            const family = getComputedStyle(node).fontFamily.split(',')[0].trim();
            return { family, loaded: [...document.fonts].some((f) => f.family === family && f.status === 'loaded') };
        });
    });
    assert.equal(previews.length, 8);
    assert.equal(new Set(previews.map((p) => p.family)).size, 8);
    assert.ok(
        previews.every((p) => p.loaded),
        'Every typeface in the list should be loaded',
    );
    await shoot('fonts');
    await action('font_lobster').click();
    await ready();
    assert.equal((await action('font').textContent()).trim(), 'Lobster');
    await shoot('script');
    await action('font').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal((await action('font').textContent()).trim(), 'IBM Plex Mono');
    console.log('Verified eight live font samples, mouse selection and keyboard navigation');
    await action('layout').selectOption('centered');
    await action('add_box').click();
    assert.equal(await page.locator('.styles').count(), 0);
    assert.equal(await action('font').count(), 0);
    assert.equal(await action('letter_nozzle').count(), 0);
    assert.equal(await action('nozzle').inputValue(), '0.4');
    assert.equal(await action('fuzzy').count(), 0);
    await action('box_thickness').selectOption('3.32');
    await action('design_plaques').click();
    assert.equal(await action('thickness').inputValue(), '3.32');
    assert.equal(await action('color_name').inputValue(), 'Cobalt Blue');
    await action('thickness').selectOption('3.175');
    await action('add_box').click();
    assert.equal(await action('box_thickness').inputValue(), '3.175');
    assert.equal(await action('select_box').count(), 1);
    await action('slots').fill('14');
    await action('slots').press('Enter');
    await action('slots').blur();
    await ready();
    assert.equal(await action('slots').inputValue(), '14');
    await shoot('box');
    await verifyReset();
    console.log('Verified drag, zoom, reset and double-click on both models');
    await page.reload({ waitUntil: 'networkidle' });
    await ready();
    assert.equal(await action('slots').inputValue(), '14');
    assert.equal(await page.locator('.styles').count(), 0);
    await action('design_plaques').click();
    assert.equal((await action('font').textContent()).trim(), 'IBM Plex Mono');
    assert.equal(await action('printer').inputValue(), 'H2D');
    assert.equal(await action('letter_nozzle').inputValue(), '0.2');
    assert.equal(await action('layer').inputValue(), '0.16');
    assert.equal(await action('color_name').inputValue(), 'Cobalt Blue');
    await action('select_box').click();
    await action('select_plaque').last().click();
    console.log('Verified separate box controls, shared thickness and persisted selection');
    await action('font').click();
    await action('font_fredoka').click();
    if (local) {
        await action('color_name').fill('private-draft-canary');
    }
    await action('color_name').fill('Ink & Sky');
    await action('item').fill('A-15');
    await ready();
    // Exercise real tab creation without sending test traffic to external sites.
    const repository = 'https://github.com/KrakerXyz/dessicus';
    const issue = repository + '/issues/new';
    const outbound = { feedback: issue, github: repository, coffee: 'https://buymeacoffee.com/9light', issues: issue };
    const editorUrl = page.url();
    const ctx = page.context();
    for (const dest of new Set(Object.values(outbound))) {
        await ctx.route(dest, (route) =>
            route.fulfill({ contentType: 'text/html', body: '<title>Destination</title>' }),
        );
    }
    for (const [control, dest] of Object.entries(outbound)) {
        const link = action(control);
        assert.equal(await link.getAttribute('href'), dest);
        assert.equal(await link.getAttribute('target'), '_blank');
        const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), link.click()]);
        await tab.waitForLoadState('domcontentloaded');
        assert.equal(tab.url(), dest);
        assert.ok(await tab.evaluate(() => window.opener === null && document.referrer === ''));
        await tab.close();
        assert.equal(page.url(), editorUrl);
        assert.equal(await action('color_name').inputValue(), 'Ink & Sky');
        assert.equal(await action('item').inputValue(), 'A-15');
    }
    console.log('All four outbound links opened isolated tabs and preserved the active plaque');
    await page.evaluate(() => window.scrollTo(0, 0));
    const dl = page.waitForEvent('download');
    await action('download').click();
    const file = await dl;
    await file.saveAs(join(dir, 'dessicus-web.3mf'));
    const archive = unzipSync(readFileSync(join(dir, 'dessicus-web.3mf')));
    const settings = strFromU8(archive['Metadata/model_settings.config']);
    assert.equal(settings.match(/<plate>/g)?.length, 3);
    assert.equal(settings.match(/modifier_part/g)?.length, 2);
    assert.ok(settings.includes('14-slot storage box'));
    const print = JSON.parse(strFromU8(archive['Metadata/project_settings.config']));
    assert.equal(print.multi_nozzle_diameter_mode, '1');
    assert.equal(print.layer_height, '0.16');
    assert.equal(print.print_settings_id, '0.16mm Standard @BBL H2D');
    assert.deepEqual(print.nozzle_diameter, ['0.4', '0.2']);
    assert.deepEqual(print.filament_diameter_map, ['0.4', '0.2', '0.4', '0.2', '0.4']);
    console.log('Verified nozzle and layer presets, storage restore and exported 3MF assignments');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shoot('mobile');
    await action('font').click();
    const fits = await page.locator('#font-options').evaluate((node) => {
        const r = node.getBoundingClientRect();
        return r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight;
    });
    assert.ok(fits, 'Font list must fit on mobile');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 320, height: 750 });
    await action('font').click();
    await action('font_grotesk').click();
    assert.ok(await page.locator('.picker-trigger .sample').evaluate((n) => n.clientWidth >= n.scrollWidth));
    await page.setViewportSize({ width: 390, height: 844 });
    await action('add_box').click();
    await ready();
    await shoot('mobile-box');
    assert.equal(await page.locator('.styles').count(), 0);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (local) {
        await action('delete_plaque').last().click();
        await action('delete_plaque').click();
        await action('printer').selectOption('H2C');
        await action('nozzle').selectOption('0.2');
        await action('layer').selectOption('0.12');
        await action('slots').fill('3');
        await action('slots').blur();
        await ready();
        await page.reload({ waitUntil: 'networkidle' });
        await ready();
        assert.equal(await action('letter_nozzle').count(), 0);
        assert.equal(await action('layer').inputValue(), '0.12');
        const boxDownload = page.waitForEvent('download');
        await action('download').click();
        const boxPath = join(dir, 'dessicus-only-box.3mf');
        await (await boxDownload).saveAs(boxPath);
        const boxFiles = unzipSync(readFileSync(boxPath));
        const boxProfile = JSON.parse(strFromU8(boxFiles['Metadata/project_settings.config']));
        assert.equal(boxProfile.printer_settings_id, 'Bambu Lab H2C 0.2 nozzle');
        assert.equal(boxProfile.print_settings_id, '0.12mm Balanced Quality @BBL H2C 0.2 nozzle');
        assert.equal(boxProfile.multi_nozzle_diameter_mode, '0');
        assert.deepEqual(boxProfile.filament_diameter_map, ['0.2']);
        assert.deepEqual(boxProfile.flush_volumes_matrix, ['0', '0']);
        console.log('Verified H2C box-only download with a custom layer height');
    }
    await page.waitForTimeout(2300);
    assert.ok(relay.includes(204));
    assert.ok(relay.every((n) => n === 204));
    assert.deepEqual(failures, []);
    if (local) {
        const logs = records.join('');
        assert.ok(
            !logs.includes('private-draft-canary') &&
                logs.includes('Ink & Sky') &&
                logs.includes('A-15') &&
                logs.includes('project.generated'),
        );
    }
    console.log(
        'Browser journey complete. Relay status codes',
        relay,
        'download bytes',
        readFileSync(join(dir, 'dessicus-web.3mf')).length,
    );
} finally {
    await browser.close();
    if (server && server.exitCode === null) {
        server.kill('SIGTERM');
        await once(server, 'exit');
    }
}
