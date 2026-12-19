import Module from 'manifold-3d';
import opentype from 'opentype.js';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaults, fromStock, normalize } from '../core/src/model';
import { archive, type Plate } from '../server/client/src/export3mf';
import { build } from '../server/client/src/geometry';
import { boxModel } from '../server/client/src/box';
const M = await Module();
M.setup();
const f = fs.readFileSync('node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff');
const font = opentype.parse(f.buffer.slice(f.byteOffset, f.byteOffset + f.length));
const tests: Plate[] = [];
for (const [index, code] of ['10301', '10604', '10100', '11601'].entries()) {
    const p = fromStock(code);
    const s = normalize(
        [
            defaults,
            { dual: false, letters: 'recessed', border: 'none', fuzzy: true },
            { letters: 'inlay', border: 'inlay', down: true, thickness: 2.6 },
            { letters: 'recessed', border: 'contrast' },
        ][index] as typeof defaults,
    );
    const model = build(M, font, p, s);
    console.log(
        p.name,
        model.parts.map((pt) => pt.indices.length / 3),
    );
    tests.push({ model, name: p.name, down: s.down });
}
tests.push({ model: boxModel(M, 8, 3.175, '#336699'), name: 'Box', box: true, down: false });
fs.writeFileSync(join(process.env.OUTPUT || tmpdir(), 'dessicus-check.3mf'), archive(tests));
