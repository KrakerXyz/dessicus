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
    await shoot('main');
    await ready();
    await action('add_plaque').click();
    await action('catalog_search').fill('10604');
    await page.locator('.results button').first().click();
    await ready();
    await action('letters_inlay').click();
    await action('face_down').click();
    await action('fuzzy').click();
    await action('font').selectOption('mono');
    await action('layout').selectOption('centered');
    await action('add_box').click();
    await action('slots').fill('14');
    await action('slots').press('Enter');
    await action('slots').blur();
    await ready();
    assert.equal(await action('slots').inputValue(), '14');
    await shoot('box');
    await page.reload({ waitUntil: 'networkidle' });
    await ready();
    assert.equal(await action('slots').inputValue(), '14');
    assert.equal(await action('font').inputValue(), 'mono');
    await action('select_plaque').last().click();
    if (local) {
        await action('color_name').fill('private-draft-canary');
    }
    await action('color_name').fill('Ink & Sky');
    await action('item').fill('A-15');
    await ready();
    const dl = page.waitForEvent('download');
    await action('download').click();
    const file = await dl;
    await file.saveAs(join(dir, 'dessicus-web.3mf'));
    const archive = unzipSync(readFileSync(join(dir, 'dessicus-web.3mf')));
    const settings = strFromU8(archive['Metadata/model_settings.config']);
    assert.equal(settings.match(/<plate>/g)?.length, 3);
    assert.equal(settings.match(/modifier_part/g)?.length, 2);
    assert.ok(settings.includes('14-slot storage box'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);
    await shoot('mobile');
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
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
