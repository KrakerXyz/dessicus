import { initialSetup, printSetup, type PrintSetup } from '../../../core/src/printers';
import { printProfile } from './printProfile';
import { uuid } from '../../../core/src/uuid';
import { strToU8, zipSync } from 'fflate';
import type { Model, Part } from '../../../core/src/model';
export type Plate = { model: Model, name: string, down: boolean, box?: boolean };
const dec = (v: number) => String(Math.round(v * 1e6) / 1e6);
function safe(v: string) {
    return v
        .replace(/\p{Cc}/gu, ' ')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
}
const identity = '1 0 0 0 1 0 0 0 1 ';
const header = '<?xml version="1.0" encoding="UTF-8"?>';
const modelTag =
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">';
const meta = (k: string, v: number | string) => '<metadata key="' + k + '" value="' + safe(String(v)) + '"/>';
const bb = '<metadata name="BambuStudio:3mfVersion">1</metadata>';
const uid = () => uuid();
const rel = (n: number, path: string) =>
    '<Relationship Target="/' +
    path +
    '" Id="rel-' +
    n +
    '" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>';
const rels = (body: string) =>
    header +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    body +
    '</Relationships>';
function mesh(part: Part, id: number, down: boolean, height: number) {
    const rows = ['<object id="' + id + '" p:UUID="' + uid() + '" type="model"><mesh><vertices>'];
    const v = part.verts,
        t = part.indices;
    for (let i = 0; i < v.length; i += 3) {
        const x = v[i],
            y = down ? -v[i + 1] : v[i + 1],
            z = down ? height - v[i + 2] : v[i + 2];
        rows.push('<vertex x="' + dec(x) + '" y="' + dec(y) + '" z="' + dec(z) + '"/>');
    }
    rows.push('</vertices><triangles>');
    for (let i = 0; i < t.length; i += 3)
        rows.push('<triangle v1="' + t[i] + '" v2="' + t[i + 1] + '" v3="' + t[i + 2] + '"/>');
    rows.push('</triangles></mesh></object>');
    return rows.join('');
}
export function archive(plates: Plate[], options: PrintSetup = initialSetup): Uint8Array {
    if (!plates.length || plates.length > 16) throw Error('plates');
    const files: Record<string, Uint8Array> = {};
    const put = (name: string, source: string) => {
        files[name] = strToU8(source);
    };
    put(
        '[Content_Types].xml',
        header +
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    );
    put('_rels/.rels', rels(rel(1, '3D/3dmodel.model')));
    const setup = printSetup(
        options,
        plates.some((p) => !p.box && p.model.colors.length > 1),
    );
    // A black plaque and black lettering can require two different nozzle assignments.
    const diameter = (index: number) => (index === 1 ? setup.letterNozzle : setup.nozzle);
    const swatches = plates.flatMap((p) =>
        p.model.colors.map((color, i) => ({ color: color.toUpperCase(), nozzle: diameter(i) })),
    );
    const tools = [...new Map(swatches.map((t) => [t.color + ':' + t.nozzle, t])).values()];
    const colors = tools.map((t) => t.color);
    const {
        width,
        height: bedHeight,
        config: profile,
    } = printProfile(
        setup,
        tools.map((t) => t.nozzle),
    );
    if (colors.length > 16) throw Error('colors');
    // All per-filament settings need one value per project color. A singleton
    // default can lose the second color when Studio slices later plates.
    const perColor = (value: string) => colors.map(() => value);
    const cols = Math.ceil(Math.sqrt(plates.length));
    let objects = '',
        links = '',
        items = '',
        config = '',
        layouts = '',
        next = 1;
    for (const [i, item] of plates.entries()) {
        const { name, down, model } = item,
            n = i + 1;
        const path = '3D/Objects/object_' + n + '.model';
        let components = '',
            solids = '',
            parts = '',
            faces = 0,
            height = 0;
        for (const part of model.parts)
            if (part.role !== 'modifier')
                for (let j = 2; j < part.verts.length; j += 3) height = Math.max(height, part.verts[j]);
        const tool = (k: number) =>
            tools.findIndex((t) => t.color === model.colors[k].toUpperCase() && t.nozzle === diameter(k)) + 1;
        for (const part of model.parts) {
            const id = next++,
                modifier = part.role === 'modifier',
                count = part.indices.length / 3;
            faces += count;
            solids += mesh(part, id, down, height);
            components +=
                '<component p:path="/' +
                path +
                '" objectid="' +
                id +
                '" p:UUID="' +
                uid() +
                '" transform="' +
                identity +
                '0 0 0"/>';
            const info = modifier
                ? meta('fuzzy_skin', 'external') +
                  meta('fuzzy_skin_thickness', '0.12') +
                  meta('fuzzy_skin_point_distance', '0.6')
                : meta('extruder', tool(part.role === 'detail' ? 1 : 0));
            parts +=
                '<part id="' +
                id +
                '" subtype="' +
                (modifier ? 'modifier_part' : 'normal_part') +
                '" uuid="' +
                uid() +
                '">' +
                meta(
                    'name',
                    modifier
                        ? 'Fuzzy edges - plaque only'
                        : part.role === 'detail'
                            ? 'Contrast details'
                            : item.box
                                ? 'Storage box'
                                : 'Plaque and posts',
                ) +
                meta('matrix', '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1') +
                info +
                '<mesh_stat face_count="' +
                count +
                '" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/></part>';
        }
        const id = next++;
        put(path, header + modelTag + bb + '<resources>' + solids + '</resources></model>');
        links += rel(n, path);
        objects +=
            '<object id="' +
            id +
            '" p:UUID="' +
            uid() +
            '" type="model"><components>' +
            components +
            '</components></object>';
        const x = width * (0.5 + (i % cols) * 1.2),
            y = bedHeight * (0.5 - Math.floor(i / cols) * 1.2) + (item.box ? 0 : down ? -3.275 : 3.275);
        items +=
            '<item objectid="' +
            id +
            '" p:UUID="' +
            uid() +
            '" transform="' +
            identity +
            dec(x) +
            ' ' +
            dec(y) +
            ' 0" printable="1"/>';
        config +=
            '<object id="' +
            id +
            '">' +
            meta('name', name) +
            meta('extruder', tool(0)) +
            (down
                ? meta('enable_support', '1') +
                  meta('support_filament', tool(0)) +
                  meta('support_interface_filament', tool(0)) +
                  meta('support_type', 'normal(auto)') +
                  meta('support_on_build_plate_only', '1')
                : '') +
            '<metadata face_count="' +
            faces +
            '"/>' +
            parts +
            '</object>';
        layouts +=
            '<plate>' +
            meta('plater_id', n) +
            meta('plater_name', name) +
            meta('locked', 0) +
            meta('filament_map_mode', 'Auto For Flush') +
            meta('filament_maps', profile.filament_map.join(' ')) +
            meta('filament_volume_maps', perColor('0').join(' ')) +
            '<model_instance>' +
            meta('object_id', id) +
            meta('instance_id', 0) +
            meta('identify_id', n) +
            '</model_instance></plate>';
    }
    put('3D/_rels/3dmodel.model.rels', rels(links));
    put(
        '3D/3dmodel.model',
        header +
            modelTag +
            '<metadata name="Application">BambuStudio-02.00.00.00</metadata>' +
            bb +
            '<metadata name="Title">Dessicus Maximus</metadata><resources>' +
            objects +
            '</resources><build p:UUID="' +
            uid() +
            '">' +
            items +
            '</build></model>',
    );
    put('Metadata/model_settings.config', header + '<config>' + config + layouts + '</config>');
    put(
        'Metadata/project_settings.config',
        JSON.stringify({
            name: 'project_settings',
            version: '02.00.00.00',
            from: 'project',
            ...profile,
            filament_colour: colors,
            filament_colour_type: perColor('0'),
            filament_density: perColor('1.26'),
            filament_soluble: perColor('0'),
            filament_adhesiveness_category: perColor('100'),
            filament_cost: perColor('15.99'),
            filament_extruder_compatibility: perColor('0'),
            filament_minimal_purge_on_wipe_tower: perColor('15'),
            filament_prime_volume: perColor('30'),
            filament_shrink: perColor('100%'),
            filament_retract_length_toolchange: perColor('nil'),
            filament_retract_restart_extra_toolchange: perColor('nil'),
            filament_vendor: perColor('Bambu Lab'),
            nozzle_temperature: perColor('220'),
            nozzle_temperature_initial_layer: perColor('220'),
            nozzle_temperature_range_high: perColor('240'),
            nozzle_temperature_range_low: perColor('190'),
            cool_plate_temp: perColor('35'),
            cool_plate_temp_initial_layer: perColor('35'),
            hot_plate_temp: perColor('55'),
            hot_plate_temp_initial_layer: perColor('55'),
            textured_plate_temp: perColor('55'),
            textured_plate_temp_initial_layer: perColor('55'),
            skirt_loops: '0',
            filament_start_gcode: perColor(' '),
            filament_end_gcode: perColor(' '),
            filament_multi_colour: colors,
            filament_volume_map: perColor('0'),
            filament_is_support: perColor('0'),
            filament_diameter: perColor('1.75'),
            // Studio indexes a full color-to-color purge matrix per extruder, even with just one color.
            flush_multiplier: profile.nozzle_diameter.map(() => '1'),
            flush_multiplier_fast: profile.nozzle_diameter.map(() => '1.2'),
            flush_volumes_matrix: profile.nozzle_diameter.flatMap(() =>
                colors.flatMap((a) =>
                    colors.map((b) => (a === b ? '0' : b === '#FFFFFF' ? '800' : b === '#111111' ? '320' : '600')),
                ),
            ),
            flush_volumes_vector: colors.flatMap(() => ['140', '140']),
            different_settings_to_system: Array(colors.length + 2).fill(''),
            filament_type: perColor('PLA'),
            filament_ids: perColor('GFA00'),
            brim_type: 'no_brim',
            enable_prime_tower: '1',
            // Large purges into white can run past the back edge at Studio's default position.
            wipe_tower_x: plates.map(() => '55'),
            wipe_tower_y: plates.map(() => String(bedHeight / 2 + 42)),
        }),
    );
    return zipSync(files, { level: 5 });
}
