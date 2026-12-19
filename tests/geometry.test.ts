import { printers, nozzles, layerPresets } from '../core/src/printers';
import { printProfile } from '../server/client/src/printProfile';
import { describe, it, beforeAll, expect } from 'vitest';
import { fonts, fontIds } from '../core/src/fonts';
import fs from 'node:fs';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import opentype from 'opentype.js';
import { unzipSync, strFromU8 } from 'fflate';
import { defaults, catalog, normalize, fromStock, contrast, type Part } from '../core/src/model';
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
        expect(normalize({ thickness: 2.6 }).thickness).toBe(3.175);
        expect(contrast('#0000AA')).toBe('#FFFFFF');
        expect(contrast('#FFEE88')).toBe('#111111');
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
    for (const letters of ['inlay', 'raised', 'recessed'] as const)
        it('generates solid and separate color volumes for ' + letters, () => {
            const opts = normalize({ letters, border: 'inlay', fuzzy: true });
            const model = build(M, font, plaque, opts);
            const [body, detail, modifier] = model.parts.map(solid);
            const overlap = body.intersect(detail);
            // Sample the vertical border band away from every text glyph.
            const strip = M.Manifold.cube([0.3, 1, 5]);
            const gauge = strip.translate(30, -0.5, 0);
            const rim = detail.intersect(gauge);
            const landing = body.intersect(gauge);
            const drop = letters === 'recessed' ? 0.4 : 0;
            expect(rim.boundingBox().max[2]).toBeCloseTo(opts.thickness - drop, 3);
            expect(rim.boundingBox().min[2]).toBeCloseTo(landing.boundingBox().max[2], 3);
            for (const piece of [landing, rim, gauge, strip]) piece.delete();
            expect(Math.abs(overlap.volume())).toBeLessThan(0.01);
            expect(body.boundingBox().min[1]).toBeCloseTo(-17.55);
            expect(modifier.boundingBox().min[1]).toBeGreaterThan(-11);
            expect(Math.max(body.boundingBox().max[2], detail.boundingBox().max[2])).toBeCloseTo(opts.thickness);
            for (const x of [overlap, modifier, detail, body]) x.delete();
            const plain = build(M, font, plaque, normalize({ dual: false, letters, border: 'none' }));
            expect(plain.parts.length).toBe(1);
        });
    it('keeps defaults for old projects and removes incompatible mixed sizes', () => {
        expect(normalize({})).toMatchObject({ printer: 'P1S', nozzle: 0.4, letterNozzle: 0.4, layer: 0.2 });
        expect(normalize({ printer: 'H2C', nozzle: 0.2, letterNozzle: 0.4, layer: 0.2 })).toMatchObject({
            nozzle: 0.2,
            letterNozzle: 0.2,
            layer: 0.1,
        });
        expect(normalize({ printer: 'H2D', nozzle: 0.6, letterNozzle: 0.2, dual: false })).toMatchObject({
            nozzle: 0.6,
            letterNozzle: 0.6,
            layer: 0.3,
        });
        expect(normalize({ printer: 'P1S', nozzle: 0.4, letterNozzle: 0.2, layer: 0.12 })).toMatchObject({
            letterNozzle: 0.4,
            layer: 0.12,
        });
    });
    it('uses the native process, nozzle and first layer for every layer choice', () => {
        for (const printer of printers) {
            for (const nozzle of nozzles) {
                const presets = layerPresets(printer, nozzle);
                expect(presets.find((p) => p.height === nozzle / 2)?.name).toBe('Standard');
                for (const { height, name } of presets) {
                    const opts = normalize({ printer, nozzle, layer: height });
                    const { config } = printProfile(opts, [nozzle]);
                    expect(config.print_settings_id).toContain(height.toFixed(2) + 'mm ' + name + ' @BBL ');
                    expect(config.printer_settings_id).toBe('Bambu Lab ' + printer + ' ' + nozzle + ' nozzle');
                    expect(Number(config.layer_height)).toBe(height);
                    expect(Number(config.initial_layer_print_height)).toBe(nozzle / 2);
                    expect(config.filament_diameter_map).toEqual([String(nozzle)]);
                    expect(config.multi_nozzle_diameter_mode).toBe('0');
                }
            }
        }
    });
    it('assigns full raised lettering and matching borders to the detail nozzle and keeps black box plastic on the primary nozzle', () => {
        const options = normalize({ printer: 'H2D', nozzle: 0.4, letterNozzle: 0.2, layer: 0.16 });
        const model = build(M, font, { ...plaque, ink: 'black' }, options);
        const [base, detail] = model.parts.map(solid);
        expect(base.boundingBox().max[2]).toBeCloseTo(2.6, 4);
        expect(detail.boundingBox().min[2]).toBeCloseTo(2.6, 4);
        base.delete();
        detail.delete();
        const box = { model: boxModel(M, 4, options.thickness, '#111111'), box: true, down: false, name: 'Black box' };
        const files = unzipSync(archive([{ model, down: false, name: 'Orange' }, box], options));
        const project = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
        expect(project.multi_nozzle_diameter_mode).toEqual('1');
        expect(project.flush_volumes_matrix).toHaveLength(2 * 3 * 3);
        expect(project.filament_colour).toEqual([plaque.color.toUpperCase(), '#111111', '#111111']);
        expect(project.filament_diameter_map).toEqual(['0.4', '0.2', '0.4']);
        expect(project.filament_map).toEqual(['1', '2', '1']);
        expect(project.filament_nozzle_map).toEqual(['0', '1', '0']);
        expect(project.filament_settings_id[1]).toBe('Bambu PLA Basic @BBL H2D 0.2 nozzle');
        expect(project.print_settings_id).toBe('0.16mm Standard @BBL H2D');
        expect(strFromU8(files['Metadata/model_settings.config'])).toContain('key="filament_maps" value="1 2 1"');
        expect(strFromU8(files['3D/3dmodel.model'])).toContain('595 160 0" printable="1"');
        const boxOnly = JSON.parse(strFromU8(unzipSync(archive([box], options))['Metadata/project_settings.config']));
        expect(boxOnly.multi_nozzle_diameter_mode).toBe('0');
        expect(boxOnly.filament_diameter_map).toEqual(['0.4']);
        expect(boxOnly.flush_volumes_matrix).toEqual(['0', '0']);
        expect(boxOnly.flush_multiplier).toEqual(['1', '1']);
    });
    it('maps H3C lettering to a second hotend on the same extruder', () => {
        const opts = normalize({ printer: 'H3C', nozzle: 0.6, letterNozzle: 0.2 });
        const { config } = printProfile(opts, [0.6, 0.2]);
        expect(config.filament_map).toEqual(['1', '1']);
        expect(config.filament_nozzle_map).toEqual(['0', '1']);
        expect(config.extruder_nozzle_diameter).toEqual(['0.6', '0.2']);
        expect(config.extruder_nozzle_count).toEqual(['2']);
        expect(config.printer_settings_id).toBe('Bambu Lab H3C 0.4 nozzle');
        expect(config.print_settings_id).toBe('0.20mm Standard @BBL H3C');
        expect(config.initial_layer_line_width).toBe('0.42');
        expect(config.initial_layer_infill_line_width).toBe('0.42');
        expect(config.multi_nozzle_diameter_mode).toBe('1');
    });
    it('assigns plates, names, supports, texture modifiers and tower locations in the 3MF', () => {
        const down = build(M, font, plaque, normalize({ letters: 'inlay', down: true, fuzzy: true }));
        const box = boxModel(M, 8, defaults.thickness, '#11100A');
        const files = unzipSync(
            archive([
                { model: down, name: 'Ink & Sky <Blue>', down: true },
                { model: box, name: 'Box', down: false, box: true },
            ]),
        );
        const cfg = strFromU8(files['Metadata/model_settings.config']);
        expect(cfg.match(/<plate>/g)).toHaveLength(2);
        expect(cfg.match(/enable_support/g)).toHaveLength(1);
        expect(cfg.match(/modifier_part/g)).toHaveLength(1);
        expect(cfg).toContain('Ink &amp; Sky &lt;Blue&gt;');
        const project = JSON.parse(strFromU8(files['Metadata/project_settings.config']));
        expect(project.wipe_tower_y).toEqual(['170', '170']);
        expect(project.filament_colour).toHaveLength(3);
        for (const [key, values] of Object.entries(project)) {
            if (key.startsWith('filament_') || key.startsWith('nozzle_temperature'))
                expect(values, key).toHaveLength(3);
        }
        expect(project.flush_volumes_matrix).toHaveLength(9);
        expect(files['3D/Objects/object_2.model']).toBeDefined();
    });
});
describe('box fit', () => {
    for (const depth of [2.6, 3.175, 3.32] as const) {
        it(
            'fits the plaque posts, shoulders and lettering at ' + depth + ' mm',
            () => {
                const opts = normalize({
                    letters: depth === 2.6 ? 'inlay' : 'raised',
                    border: depth === 2.6 ? 'inlay' : 'contrast',
                    thickness: depth,
                });
                const parts = build(M, font, plaque, opts).parts.map(solid);
                const sample = M.Manifold.union(parts);
                const upright = sample.rotate([90, 0, 0]);
                for (const count of [1, 8, 12, 16, maxSlots(depth)]) {
                    const fixture = solid(boxModel(M, count, depth, plaque.color).parts[0]);
                    const bounds = fixture.boundingBox();
                    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(width, 1);
                    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(length(depth, count), 1);
                    expect(bounds.max[2]).toBeCloseTo(seat + wall);
                    expect(length(depth, count)).toBeLessThanOrEqual(235);
                    for (const i of new Set([0, Math.floor(count / 2), count - 1])) {
                        const y = (i - (count - 1) / 2) * pitch(depth) + 1.21;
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
                expect(() => boxModel(M, maxSlots(depth) + 1, depth, '#FFFFFF')).toThrow('box');
            },
            60000,
        );
    }
});
