import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { batch } from '../core/src/events';
import { defaults, finishedThickness } from '../core/src/model';
import { server } from '../server/src/server';
import { log } from '../server/src/log';
const listener = vi.spyOn(log, 'info').mockImplementation(() => {});
const base = {
    id: randomUUID(),
    level: 'info',
    sessionId: randomUUID(),
    viewId: randomUUID(),
    sequence: 2,
    timeMs: Date.now(),
};
const data = { version: 1, surface: 'web', clientVersion: '1', instanceId: randomUUID(), sentAtMs: Date.now() };
const e = {
    ...base,
    name: 'project.generated',
    attributes: {
        ...defaults,
        thickness: finishedThickness(defaults),
        number: 1,
        plates: 1,
        kind: 'plaque',
        slots: 0,
        name: 'Blue & lime',
        material: 'My PETG',
        code: 'abc-48',
        color: '#A0C0ff',
    },
};
const payload = { ...data, events: [e] };
const app = await server(false);
let url: string;
beforeAll(async () => {
    url = await app.listen({ port: 0, host: '127.0.0.1' });
});
afterAll(async () => {
    await app.close();
    listener.mockRestore();
});
it('accepts generated free-form data only in the generation schema', () => {
    expect(batch.safeParse(payload).success).toBe(true);
    expect(
        batch.safeParse({ ...data, events: [{ ...e, attributes: { ...e.attributes, borderPosition: 'custom' } }] })
            .success,
    ).toBe(false);
    for (const attrs of [
        { thickness: 2.42, letters: 'inlay', down: true, border: 'inlay', borderPosition: 'perimeter' },
        { borderPosition: undefined, fuzzy: true },
        { thickness: 3.175, printer: 'H2D', nozzle: 0.4, letterNozzle: 0.2, layer: 0.1 },
    ]) {
        expect(
            batch.safeParse({ ...data, events: [{ ...e, attributes: { ...e.attributes, ...attrs } }] }).success,
        ).toBe(true);
    }
    expect(
        batch.safeParse({ ...data, events: [{ ...e, attributes: { ...e.attributes, name: 'bad\nname' } }] }).success,
    ).toBe(false);
    expect(
        batch.safeParse({
            ...data,
            events: [{ ...base, name: 'ui.change', action: 'item', filled: true, text: 'draft' }],
        }).success,
    ).toBe(false);
    expect(batch.safeParse({ ...data, events: Array(51).fill(e) }).success).toBe(false);
});
it('keeps the public event relay bounded and anonymous', async () => {
    const post = (origin: string, headers: Record<string, string> = {}, body: unknown = payload) =>
        fetch(url + '/_wiz', {
            method: 'POST',
            headers: { origin, 'content-type': 'application/json', ...headers },
            body: JSON.stringify(body),
        });
    const origin = process.env.APP_ORIGIN || 'http://localhost:4600';
    expect((await post('https://other.example')).status).toBe(403);
    expect((await post(origin, { cookie: 'a=b' })).status).toBe(401);
    expect((await post(origin, { authorization: 'Bearer example' })).status).toBe(401);
    expect((await post(origin, {}, {})).status).toBe(400);
    expect((await post(origin, {}, 'x'.repeat(70000))).status).toBe(413);
    const rs = await Promise.all(Array.from({ length: 4 }, () => post(origin, { 'x-request-id': 'provided-id' })));
    expect(rs.map((r) => r.status)).toEqual([204, 204, 204, 204]);
    const ids = rs.map((r) => r.headers.get('x-request-id'));
    expect(new Set(ids).size).toBe(4);
    expect(ids).not.toContain('provided-id');
    const logged = listener.mock.calls.filter(([r]) => r.wiz_event === 'project.generated');
    expect(logged).toHaveLength(4);
    expect(logged[0][0].attrs).toEqual(e.attributes);
    expect((await fetch(url + '/healthz')).ok).toBe(true);
    for (let i = 0; i < 11; i++) await post(origin);
    expect((await post(origin)).status).toBe(429);
});
it('assigns stable telemetry actions to editor controls', () => {
    for (const file of ['App', 'Catalog', 'Preview', 'FontPicker']) {
        const code = readFileSync('server/client/src/' + file + '.vue', 'utf8');
        for (const m of code.matchAll(/<(button|input|select|a)\b[^>]*>/gs)) expect(m[0]).toContain('data-wiz-name');
    }
});
