import { describe, it, beforeAll, expect } from 'vitest';
import { fonts, fontIds } from '../core/src/fonts';
import fs from 'node:fs';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import opentype from 'opentype.js';
import { unzipSync, strFromU8 } from 'fflate';
import {
    defaults,
    catalog,
    finishedThickness,
    plaqueThickness,
    normalize,
    fromStock,
    libraryItem,
    libraryChoices,
    contrast,
    type Part,
} from '../core/src/model';
import presets from '../core/src/filamentPresets.json';
import { projectFilaments, profileFor } from '../server/client/src/filaments';
import { archive } from '../server/client/src/export3mf';
import { build, outlines } from '../server/client/src/geometry';
import { boxModel, length, maxSlots, seat, pitch, wall, width } from '../server/client/src/box';

let M: ManifoldToplevel;
beforeAll(async () => {
    M = await Module();
    M.setup();
});
function load(name: string, weight: number) {
    const raw = fs.readFileSync(
        'node_modules/@fontsource/' + name + '/files/' + name + '-latin-' + weight + '-normal.woff',
    );
    return opentype.parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
}
const font = load('space-grotesk', 700);
const plaque = fromStock('10301');
function solid(p: Part) {
    const value = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: p.verts, triVerts: p.indices }));
    expect(value.status()).toBe('NoError');
    expect(value.volume()).toBeGreaterThan(0);
    return value;
}
describe('plaque editor', () => {
    it('keeps inlay and down-facing prints valid', () => {
        expect(normalize({ dual: false, border: 'inlay', letters: 'inlay', down: true })).toMatchObject({
            down: false,
            letters: 'raised',
            border: 'raised',
        });
        expect(normalize({ letters: 'inlay', down: true })).toMatchObject({ down: true, border: 'inlay' });
        const old = {
            letters: defaults.letters,
            fuzzy: true,
            thickness: 3.32,
            printer: 'H2D',
            nozzle: 0.6,
            letterNozzle: 0.2,
            layer: 0.1,
        };
        expect(normalize(old)).toEqual(defaults);
        expect(normalize(old).borderPosition).toBe('inset');
        expect(normalize({ ...old, borderPosition: 'perimeter' }).borderPosition).toBe('perimeter');
        expect(finishedThickness(defaults)).toBe(3.02);
        expect(contrast('#0000AA')).toBe('#FFFFFF');
        expect(contrast('#FFEE88')).toBe('#000000');
    });
    it('keeps the border aligned to the lettering after changing styles or restoring an old project', () => {
        for (const letters of ['inlay', 'recessed', 'raised'] as const) {
            expect(normalize({ letters, border: 'none' }).border).toBe('none');
            for (const border of ['raised', 'contrast', 'recessed', 'inlay'] as const) {
                const s = normalize({ letters, border });
                expect(s.border).toBe(letters === 'raised' ? (border === 'raised' ? 'raised' : 'contrast') : letters);
                expect(normalize(s)).toEqual(s);
            }
        }
        expect(normalize({ letters: 'recessed', dual: false, border: 'raised' }).border).toBe('recessed');
    });
    it('fits all catalogue labels in every layout and font', () => {
        expect(catalog.length).toBeGreaterThan(300);
        expect(new Set(catalog.map((v) => v.code)).size).toBe(catalog.length);
        for (const id of fontIds) {
            const f = load(fonts[id].family, fonts[id].weight);
            const seen = new Set<string>();
            for (const p of catalog) {
                for (const [v, w] of [
                    [p.name, 1],
                    [p.material, 0.6],
                    [p.code, 0.378],
                    [p.material + '   /   ' + p.code, 1],
                ] as const) {
                    if (seen.has(v + w)) continue;
                    seen.add(v + w);
                    expect(outlines(f, v, 0, 0, 55.8 * w, 3.05, 'center').length).toBeGreaterThan(0);
                }
            }
        }
    }, 30000);
    for (const id of fontIds) {
        it('builds closed meshes with ' + fonts[id].name, () => {
            const f = load(fonts[id].family, fonts[id].weight);
            for (const letters of ['inlay', 'raised', 'recessed'] as const) {
                const s = normalize({ font: id, letters });
                expect(s.font).toBe(id);
                const result = build(M, f, { ...plaque, name: 'Velvet Blue', material: 'PETG Translucent' }, s);
                for (const item of result.parts) {
                    solid(item).delete();
                }
            }
        });
    }
    it('rejects invalid titles and missing glyphs', () => {
        for (const [name, reason] of [
            [' ', 'empty'],
            ['🎨', 'unsupported'],
            ['W'.repeat(40), 'long'],
        ])
            expect(() => build(M, font, { ...plaque, name }, defaults)).toThrow(reason);
    });
    for (const borderPosition of ['inset', 'perimeter'] as const) {
        for (const letters of ['inlay', 'raised', 'recessed'] as const) {
            it('generates separate color volumes for ' + borderPosition + ' ' + letters, () => {
                const opts = normalize({ letters, border: 'inlay', borderPosition });
                const model = build(M, font, plaque, opts);
                expect(model.parts.map((p) => p.role)).toEqual(['body', 'detail']);
                const [body, detail] = model.parts.map(solid);
                const edge = borderPosition === 'inset' ? 30.6 : letters === 'raised' ? 31.84 : 32;
                expect(detail.boundingBox().max[0]).toBeCloseTo(edge, 3);
                expect(detail.boundingBox().min[1]).toBeCloseTo(21 - edge, 3);
                const overlap = body.intersect(detail);
                // Sample the vertical border band away from every text glyph.
                const strip = M.Manifold.cube([0.3, 1, 5]);
                const gauge = strip.translate(
                    borderPosition === 'inset' ? 30 : letters === 'raised' ? 31 : 31.4,
                    -0.5,
                    0,
                );
                const rim = detail.intersect(gauge);
                const landing = body.intersect(gauge);
                const drop = letters === 'recessed' ? 0.4 : 0;
                expect(rim.boundingBox().max[2]).toBeCloseTo(finishedThickness(opts) - drop, 3);
                expect(rim.boundingBox().min[2]).toBeCloseTo(landing.boundingBox().max[2], 3);
                for (const piece of [landing, rim, gauge, strip]) piece.delete();
                expect(Math.abs(overlap.volume())).toBeLessThan(0.01);
                expect(body.boundingBox().min[1]).toBeCloseTo(-17);
                expect(Math.max(body.boundingBox().max[2], detail.boundingBox().max[2])).toBeCloseTo(
                    finishedThickness(opts),
                );
                for (const x of [overlap, detail, body]) x.delete();
                const plain = build(M, font, plaque, normalize({ dual: false, letters, border: 'none' }));
                expect(plain.parts.length).toBe(1);
            });
        }
        it('keeps both post shafts connected on every ' + borderPosition + ' inlay layer in both orientations', () => {
            const parts = build(M, font, plaque, normalize({ letters: 'inlay', borderPosition })).parts.map(solid);
            const solidPlaque = M.Manifold.union(parts);
            expect(solidPlaque.boundingBox().max[2]).toBeCloseTo(2.42);
            for (const down of [false, true]) {
                let last = [0, 0];
                for (let layer = 0; layer < 12; layer++) {
                    const z = 0.1 + layer * 0.2;
                    const slice = solidPlaque.slice(down ? plaqueThickness - z : z);
                    const contours = slice.toPolygons();
                    expect(contours).toHaveLength(1);
                    const lengths = [-12.5, 12.5].map((center) =>
                        Math.max(...contours[0].filter(([x]) => Math.abs(x - center) < 4.7).map(([, y]) => -y - 11)),
                    );
                    for (const [i, extension] of lengths.entries()) {
                        expect(extension).toBeGreaterThan(4.4);
                        if (layer) expect(extension - last[i]).toBeLessThan(0.201);
                    }
                    last = lengths;
                    slice.delete();
                }
            }
            for (const obj of [...parts, solidPlaque]) obj.delete();
        });
    }
    it('keeps raised perimeter borders in the base color when selected', () => {
        for (const dual of [true, false]) {
            const opts = normalize({ border: 'raised', borderPosition: 'perimeter', dual });
            const parts = build(M, font, plaque, opts).parts.map(solid);
            const probe = M.Manifold.cube([0.2, 1, 4]);
            const gauge = probe.translate(31, -0.5, 0);
            const edge = parts[0].intersect(gauge);
            expect(edge.boundingBox().max[2]).toBeCloseTo(3.02, 3);
            expect(parts).toHaveLength(dual ? 2 : 1);
            if (dual) {
                expect(parts[1].boundingBox().max[0]).toBeLessThan(30);
            }
            for (const obj of [edge, gauge, probe, ...parts]) obj.delete();
        }
    });
    it('ignores the saved position when the border is off', () => {
        const inset = build(M, font, plaque, normalize({ border: 'none' }));
        const outside = build(M, font, plaque, normalize({ border: 'none', borderPosition: 'perimeter' }));
        expect(outside).toEqual(inset);
    });
    it('assigns H2S defaults and tower locations without supports or texture modifiers', () => {
        const down = build(M, font, plaque, normalize({ letters: 'inlay', down: true, borderPosition: 'perimeter' }));
        const box = boxModel(M, 8, '#11100A');
        const files = unzipSync(
            archive([
                { model: down, name: 'Ink & Sky <Blue>', down: true },
                { model: box, name: 'Box', down: false, box: true },
            ]),
        );
        const cfg = strFromU8(files['Metadata/model_settings.config']);
        expect(cfg.match(/<plate>/g)).toHaveLength(2);
        expect(cfg).not.toContain('enable_support');
        expect(cfg).not.toMatch(/modifier_part|fuzzy_skin/);
        expect(cfg).toContain('Ink &amp; Sky &lt;Blue&gt;');
        const project = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
        expect(project).toMatchObject({
            printer_settings_id: 'Bambu Lab H2S 0.4 nozzle',
            print_settings_id: '0.20mm Standard @BBL H2S',
            curr_bed_type: 'Textured PEI Plate',
            printable_area: ['0x0', '340x0', '340x320', '0x320'],
            printable_height: '340',
            nozzle_diameter: ['0.4'],
            layer_height: '0.2',
            enable_support: '0',
        });
        expect(project.wipe_tower_y).toEqual(['202', '202']);
        expect(project.filament_colour).toHaveLength(3);
        for (const [key, values] of Object.entries(project)) {
            if (key.startsWith('filament_') || key.startsWith('nozzle_temperature'))
                expect(values, key).toHaveLength(3);
        }
        expect(project.flush_volumes_matrix).toHaveLength(9);
        expect(files['3D/Objects/object_2.model']).toBeDefined();
    });
});
describe('Bambu library presets', () => {
    it('keeps the correct body, ink and sliced profile for each plate', () => {
        const plates = ['11200', '10502', '13405'].map((code) => {
            const p = fromStock(code);
            return { model: build(M, font, p, defaults), name: p.name, down: false };
        });
        const files = unzipSync(archive(plates));
        const config = strFromU8(files['Metadata/model_settings.config']);
        const assignments = [...config.matchAll(/<metadata key="extruder" value="(\d+)"/g)].map((m) => Number(m[1]));
        expect(assignments).toEqual([1, 1, 2, 3, 3, 2, 4, 4, 2]);
        const profile = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
        expect(profile).toMatchObject({
            filament_ids: ['GFA01', 'GFA00', 'GFA00', 'GFA06'],
            filament_self_index: ['1', '2', '3', '4'],
            filament_extruder_variant: Array(4).fill('Direct Drive Standard'),
            filament_diameter_map: Array(4).fill('0.4'),
            filament_settings_id: ['Matte', 'Basic', 'Basic', 'Silk+'].map((s) => 'Bambu PLA ' + s + ' @BBL H2S'),
            filament_type: ['PLA', 'PLA', 'PLA', 'PLA'],
            filament_colour: ['#DE4343', '#000000', '#3F8E43', '#F4A925'],
            nozzle_temperature: ['220', '220', '220', '230'],
            filament_max_volumetric_speed: ['25', '25', '25', '12'],
        });
    });
    it('deduplicates by material and color and pairs non-PLA with the same material', () => {
        const model = (material?: string) => ({
            library: material ? { code: '', material } : undefined,
            colors: ['#de4343', '#000000'],
            parts: [],
        });
        const { slots, tools } = projectFilaments([
            model('PLA Matte'),
            model('PLA Basic'),
            model('PLA Matte'),
            model('PETG HF'),
            model(),
        ]);
        expect(tools).toEqual([
            [1, 2],
            [3, 2],
            [1, 2],
            [4, 5],
            [3, 2],
        ]);
        expect(slots.map((s) => s.profile.id)).toEqual(['GFA01', 'GFA00', 'GFA00', 'GFG02', 'GFG02']);
        expect(() =>
            projectFilaments(
                Array.from({ length: 9 }, (_, i) => ({ ...model('PETG HF'), colors: ['#11111' + i, '#22222' + i] })),
            ),
        ).toThrow('colors');
    });
    it('keeps alpha and all swatch colors for unedited library items', () => {
        const plate = (code: string, color?: string) => {
            const p = fromStock(code);
            return { library: libraryItem(p), colors: [color ?? p.color], parts: [] };
        };
        for (const { code, type, colors } of presets.swatches) {
            const { slots } = projectFilaments([plate(code)]);
            expect(slots[0], code).toMatchObject({ color: colors[0], type, colors: colors.join(' ') });
        }
        const { slots } = projectFilaments([
            plate('10900'),
            plate('13901'),
            plate('13301'),
            plate('13301', '#FF00FF'),
            plate('32101'),
        ]);
        expect(slots.map((s) => [s.type, s.colors])).toEqual([
            ['0', '#9CDBD9 #FFFFFF'],
            ['1', '#FF9425 #C16784'],
            ['2', '#F74E0280'],
            ['2', '#FF00FF'],
            ['2', '#00000000'],
        ]);
    });
    it('recognizes saved library rows while leaving custom labels alone', () => {
        const p = fromStock('13405');
        expect(libraryItem({ ...p, libraryCode: undefined })?.material).toBe('PLA Silk+');
        expect(libraryItem({ ...p, libraryCode: null })).toBeUndefined();
        expect(libraryItem({ ...p, code: '' })?.material).toBe('PLA Silk+');
        expect(libraryItem({ ...p, material: 'PLA' })).toBeUndefined();
        expect(libraryItem({ ...p, code: '10502' })).toBeUndefined();
        expect(libraryItem({ ...p, name: 'My custom title', color: '#123456' })?.material).toBe('PLA Silk+');
    });
    it('maps the whole 1.75 mm library, including every H2S preset with no item number', () => {
        expect(catalog).toHaveLength(332);
        expect(presets.presets).toHaveLength(50);
        expect(new Set(catalog.map((x) => x.material)).size).toBe(47);
        expect(libraryChoices).toHaveLength(335);
        expect(libraryChoices.some((x) => x.material.includes('2.85'))).toBe(false);
        expect(() => fromStock('56100')).toThrow('Unknown library item');
        const found = new Set<string>();
        for (const choice of libraryChoices) {
            const item = fromStock(choice.code);
            const selected = libraryItem(item);
            expect(selected?.material).toBe(choice.material);
            const profile = profileFor(selected?.material);
            expect(profile?.name).toContain('@BBL H2S');
            expect(Number(profile?.textured)).toBeGreaterThan(0);
            expect(Number(profile?.texturedFirst)).toBeGreaterThan(0);
            const { slots } = projectFilaments([{ parts: [], colors: [item.color], library: selected }]);
            expect(slots[0].profile.id).toBe(profile?.id);
            found.add(slots[0].profile.id);
            if (!choice.name) expect(item.code).toBe('');
        }
        expect(found.size).toBe(50);
    });
    it('maps engineering, silk, gradient and nylon filaments to their factory IDs', () => {
        for (const [code, id] of [
            ['76100', 'GFT02'],
            ['51305', 'GFU04'],
            ['13504', 'GFA15'],
            ['13901', 'GFA05'],
            ['10900', 'GFA00'],
            ['GFN03', 'GFN03'],
        ]) {
            const item = fromStock(code);
            expect(profileFor(libraryItem(item)?.material)?.id).toBe(id);
        }
    });
});
describe('box fit', () => {
    for (const letters of ['raised', 'recessed', 'inlay'] as const) {
        it(
            'fits the posts, shoulders and ' + letters + ' lettering in the same slots',
            () => {
                const opts = normalize({ letters, borderPosition: 'perimeter' });
                const parts = build(M, font, plaque, opts).parts.map(solid);
                const sample = M.Manifold.union(parts);
                const upright = sample.rotate([90, 0, 0]);
                for (const count of [1, 8, 12, 16, maxSlots]) {
                    const fixture = solid(boxModel(M, count, plaque.color).parts[0]);
                    const bounds = fixture.boundingBox();
                    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(width, 1);
                    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(length(count), 1);
                    expect(bounds.max[2]).toBeCloseTo(seat + wall);
                    expect(length(count)).toBeLessThanOrEqual(235);
                    for (const i of new Set([0, Math.floor(count / 2), count - 1])) {
                        const y = (i - (count - 1) / 2) * pitch + plaqueThickness / 2;
                        for (const [dx, dy, dz] of [
                            [0, 0, 0],
                            [-0.18, 0.18, 0],
                            [0.18, -0.18, 0],
                            [0, 0, 2.8],
                        ]) {
                            const fitted = upright.translate(dx, y + dy, seat + 11 + dz);
                            const overlap = fixture.intersect(fitted);
                            expect(
                                Math.abs(overlap.volume()),
                                'slot ' + i + ' of ' + count + ', offset ' + [dx, dy, dz],
                            ).toBeLessThan(0.01);
                            overlap.delete();
                            fitted.delete();
                        }
                    }
                    fixture.delete();
                }
                for (const obj of [...parts, sample, upright]) obj.delete();
                expect(() => boxModel(M, maxSlots + 1, '#FFFFFF')).toThrow('box');
            },
            60000,
        );
    }
});
