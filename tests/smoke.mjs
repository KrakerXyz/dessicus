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
    assert.match(await page.locator('.print-note').innerText(), /H2S 0\.4 mm/);
    assert.equal(
        await page.locator('[data-wiz-name*="nozzle"],[data-wiz-name="layer"],[data-wiz-name="printer"]').count(),
        0,
    );
    assert.equal(await action('fuzzy').count(), 0);
    assert.equal(await action('border_inset').getAttribute('aria-pressed'), 'true');
    await shoot('main');
    await verifyReset();
    const canvas = page.locator('.viewport canvas');
    const inset = await canvas.evaluate((c) => c.toDataURL());
    await action('border_perimeter').click();
    await ready();
    assert.notEqual(await canvas.evaluate((c) => c.toDataURL()), inset);
    await shoot('perimeter');
    await action('single').click();
    await ready();
    await shoot('single');
    await action('dual').click();
    await ready();
    assert.equal(await action('border').inputValue(), 'contrast');
    await action('letters_recessed').click();
    assert.equal(await action('border').inputValue(), 'recessed');
    await ready();
    await action('border').selectOption('none');
    assert.equal(await action('border_perimeter').count(), 0);
    await action('letters_inlay').click();
    assert.equal(await action('border').inputValue(), 'none');
    await action('border').selectOption('inlay');
    assert.equal(await action('border_perimeter').getAttribute('aria-pressed'), 'true');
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
    assert.equal(await action('border_perimeter').getAttribute('aria-pressed'), 'true');
    await action('border_inset').click();
    assert.equal(await action('border_inset').getAttribute('aria-pressed'), 'true');
    await action('border_perimeter').click();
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
    assert.equal(await action('fuzzy').count(), 0);
    assert.equal(await action('border_inset').count(), 0);
    assert.equal(await action('box_thickness').count(), 0);
    assert.match(await page.locator('.box-fit').innerText(), /3\.72 mm/);
    await action('design_plaques').click();
    assert.equal(await action('thickness').count(), 0);
    assert.equal(await action('color_name').inputValue(), 'Cobalt Blue');
    assert.equal(await action('face_down').getAttribute('aria-pressed'), 'true');
    await action('add_box').click();
    assert.equal(await action('select_box').count(), 1);
    await action('slots').fill('14');
    await action('slots').press('Enter');
    await action('slots').blur();
    await ready();
    assert.equal(await action('slots').inputValue(), '14');
    await shoot('box');
    await verifyReset();
    console.log('Verified drag, zoom, reset and double-click on both models');
    // A saved project from the old editor must not override the fixed geometry or print profile.
    await page.evaluate(() => {
        const key = 'dessicus:studio:v1';
        const previous = JSON.parse(localStorage.getItem(key));
        previous.boxThickness = 3.32;
        previous.options.fuzzy = true;
        Object.assign(previous.options, {
            thickness: 3.32,
            printer: 'H2D',
            nozzle: 0.6,
            letterNozzle: 0.2,
            layer: 0.1,
        });
        localStorage.setItem(key, JSON.stringify(previous));
    });
    await page.reload({ waitUntil: 'networkidle' });
    const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('dessicus:studio:v1')));
    assert.ok(!('boxThickness' in restored));
    assert.equal(restored.options.borderPosition, 'perimeter');
    for (const key of ['fuzzy', 'thickness', 'printer', 'nozzle', 'letterNozzle', 'layer'])
        assert.ok(!(key in restored.options));
    await ready();
    assert.equal(await action('slots').inputValue(), '14');
    assert.equal(await page.locator('.styles').count(), 0);
    await action('design_plaques').click();
    assert.equal((await action('font').textContent()).trim(), 'IBM Plex Mono');
    assert.equal(await action('color_name').inputValue(), 'Cobalt Blue');
    await action('select_box').click();
    await action('select_plaque').last().click();
    console.log('Verified fixed plaque and box dimensions and migration of saved designs');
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
    assert.doesNotMatch(settings, /modifier_part|fuzzy_skin/);
    assert.equal(settings.match(/subtype="normal_part"/g)?.length, 5);
    for (const n of [1, 2]) {
        const xml = strFromU8(archive['3D/Objects/object_' + n + '.model']);
        const detail = xml.split('<object id="')[2];
        assert.match(detail, /<vertex x="32" /);
    }
    assert.ok(settings.includes('14-slot storage box'));
    assert.ok(!settings.includes('enable_support'));
    const profile = JSON.parse(strFromU8(archive['Metadata/project_settings.config']));
    assert.equal(profile.printer_settings_id, 'Bambu Lab H2S 0.4 nozzle');
    assert.equal(profile.layer_height, '0.2');
    assert.equal(profile.curr_bed_type, 'Textured PEI Plate');
    assert.deepEqual(profile.nozzle_diameter, ['0.4']);
    assert.equal(profile.enable_support, '0');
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
    assert.equal(await action('border_perimeter').getAttribute('aria-pressed'), 'true');
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await action('font').click();
    await action('font_grotesk').click();
    assert.ok(await page.locator('.picker-trigger .sample').evaluate((n) => n.clientWidth >= n.scrollWidth));
    await page.setViewportSize({ width: 390, height: 844 });
    await action('add_box').click();
    await ready();
    await shoot('mobile-box');
    assert.equal(await page.locator('.styles').count(), 0);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 1440, height: 1070 });
    await page.evaluate(() => localStorage.removeItem('dessicus:studio:v1'));
    await page.reload({ waitUntil: 'networkidle' });
    await ready();
    const pickMaterial = async (button, code) => {
        await action(button).click();
        await action('catalog_search').fill(code);
        await page.locator('.results button').first().click();
        await ready();
    };
    await pickMaterial('browse', '11200');
    assert.match(await page.locator('.preset').innerText(), /Bambu PLA Matte/);
    await pickMaterial('add_plaque', '10502');
    await pickMaterial('add_plaque', '13405');
    await page.reload({ waitUntil: 'networkidle' });
    await ready();
    assert.ok((await page.locator('.preset').innerText()).includes('Bambu PLA Silk+'));
    const mappedFile = page.waitForEvent('download');
    await action('download').click();
    const path = join(dir, 'dessicus-filaments.3mf');
    await (await mappedFile).saveAs(path);
    const mapped = unzipSync(readFileSync(path));
    const project = JSON.parse(strFromU8(mapped['Metadata/project_settings.config']));
    assert.deepEqual(project.filament_self_index, ['1', '2', '3', '4']);
    assert.equal(project.curr_bed_type, 'Textured PEI Plate');
    assert.ok(project.textured_plate_temp.every((temp) => Number(temp) > 0));
    assert.ok(project.textured_plate_temp_initial_layer.every((temp) => Number(temp) > 0));
    assert.deepEqual(project.filament_ids, ['GFA01', 'GFA00', 'GFA00', 'GFA06']);
    assert.deepEqual(project.filament_colour, ['#DE4343', '#000000', '#3F8E43', '#F4A925']);
    await pickMaterial('browse', '76100');
    assert.match(await page.locator('.preset').innerText(), /PPS-CF/);
    await pickMaterial('browse', '51305');
    assert.match(await page.locator('.preset').innerText(), /TPU 85A/);
    await pickMaterial('browse', '13504');
    assert.match(await page.locator('.preset').innerText(), /Galaxy/);
    await action('browse').click();
    await action('catalog_search').fill('2.85');
    assert.equal(await page.locator('.results button').count(), 0);
    await action('catalog_search').fill('multi color');
    assert.equal(await page.locator('.results button').count(), 20);
    await action('catalog_search').fill('nylon');
    assert.ok((await page.locator('.results button').count()) >= 11);
    await action('catalog_filter').selectOption({ label: 'PA-CF' });
    await page.locator('.results button').first().click();
    await action('color_name').fill('Carbon');
    await ready();
    assert.equal(await action('item').inputValue(), '');
    assert.match(await page.locator('.preset').innerText(), /Bambu PA-CF/);
    await action('browse').click();
    await action('catalog_custom').click();
    assert.match(await page.locator('.preset').innerText(), /Custom entry/);
    assert.equal(await action('material').inputValue(), '');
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
