import Module from 'manifold-3d';
import wasm from 'manifold-3d/manifold.wasm?url';
import opentype from 'opentype.js';
import grotesk from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url';
import mono from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff?url';
import condensed from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff?url';
import { build } from './geometry';
import { boxModel } from './box';
import { archive, type Plate } from './export3mf';
import { normalize, type Plaque, type Settings } from '../../../core/src/model';
const wasmReady = Module({ locateFile: () => wasm }).then((m) => {
    m.setup();
    return m;
});
const fonts = new Map<string, Promise<opentype.Font>>();
function fontFor(font: Settings['font']) {
    if (!fonts.has(font))
        fonts.set(
            font,
            fetch({ grotesk, mono, condensed }[font]).then(async (r) => opentype.parse(await r.arrayBuffer())),
        );
    return fonts.get(font)!;
}
export type Job = {
    id: number,
    kind: 'preview' | 'download',
    settings: Settings,
    plaques: Plaque[],
    slots: number,
    boxColor: string,
};
self.onmessage = async ({ data: job }: MessageEvent<Job>) => {
    const { id, kind, plaques, slots } = job;
    let index = 0;
    try {
        const M = await wasmReady;
        const s = normalize(job.settings);
        const plates: Plate[] = [];
        for (const p of plaques) {
            const model = build(M, await fontFor(s.font), p, s);
            plates.push({ name: [p.name, p.material, p.code].filter(Boolean).join(' - '), model, down: s.down });
            index++;
        }
        if (slots)
            plates.push({
                name: slots + '-slot storage box',
                down: false,
                box: true,
                model: boxModel(M, slots, s.thickness, job.boxColor),
            });
        if (kind === 'preview') self.postMessage({ id, kind, model: plates[0].model });
        else {
            const bytes = archive(plates);
            self.postMessage({ id, kind, bytes }, { transfer: [bytes.buffer] });
        }
    } catch (e) {
        self.postMessage({ id, kind, index, error: e instanceof Error ? e.message : 'mesh' });
    }
};
