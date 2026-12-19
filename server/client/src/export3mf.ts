import { projectFilaments } from './filaments';
import { uuid } from '../../../core/src/uuid';
import { strToU8, zipSync } from 'fflate';
import { postDepth, type Model, type Part } from '../../../core/src/model';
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
// H2S uses a rectangular bed. Studio spaces plate origins by 120% of
// the corresponding axis, including rows below the origin.
const bed = { width: 340, depth: 320, height: 340 };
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
export function archive(plates: Plate[]): Uint8Array {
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
    const { slots, tools } = projectFilaments(plates.map((p) => p.model));
    const colors = slots.map((slot) => slot.color);
    const profiles = slots.map((slot) => slot.profile);
    const perColor = (value: string) => slots.map(() => value);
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
            for (let j = 2; j < part.verts.length; j += 3) height = Math.max(height, part.verts[j]);
        const tool = (k: number) => tools[i][k];
        for (const part of model.parts) {
            const id = next++,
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
            parts +=
                '<part id="' +
                id +
                '" subtype="normal_part" uuid="' +
                uid() +
                '">' +
                meta(
                    'name',
                    part.role === 'detail' ? 'Contrast details' : item.box ? 'Storage box' : 'Plaque and posts',
                ) +
                meta('matrix', '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1') +
                meta('extruder', tool(part.role === 'detail' ? 1 : 0)) +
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
        const x = bed.width / 2 + (i % cols) * bed.width * 1.2,
            y =
                bed.depth / 2 -
                Math.floor(i / cols) * bed.depth * 1.2 +
                (item.box ? 0 : (down ? -postDepth : postDepth) / 2);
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
            meta('filament_maps', perColor('1').join(' ')) +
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
            printer_model: 'Bambu Lab H2S',
            printer_settings_id: 'Bambu Lab H2S 0.4 nozzle',
            printer_variant: '0.4',
            print_settings_id: '0.20mm Standard @BBL H2S',
            // Studio can fall back to a Cool Plate, which excludes several engineering filaments.
            curr_bed_type: 'Textured PEI Plate',
            nozzle_diameter: ['0.4'],
            printable_area: ['0x0', bed.width + 'x0', bed.width + 'x' + bed.depth, '0x' + bed.depth],
            printable_height: String(bed.height),
            filament_colour: colors,
            filament_colour_type: slots.map((slot) => slot.type),
            // With one standard nozzle variant per filament, each slot owns its own
            // temperature and flow row. Otherwise Studio can use slot 1 for every tool.
            filament_self_index: slots.map((_, i) => String(i + 1)),
            filament_extruder_variant: perColor('Direct Drive Standard'),
            filament_diameter_map: perColor('0.4'),
            required_nozzle_HRC: profiles.map((p) => p.hardness),
            filament_density: profiles.map((p) => p.density),
            filament_flow_ratio: profiles.map((p) => p.flow),
            filament_max_volumetric_speed: profiles.map((p) => p.maxFlow),
            filament_soluble: profiles.map((p) => p.soluble),
            filament_adhesiveness_category: profiles.map((p) => p.adhesion),
            filament_cost: profiles.map((p) => p.cost),
            filament_extruder_compatibility: perColor('0'),
            filament_minimal_purge_on_wipe_tower: perColor('15'),
            filament_prime_volume: profiles.map((p) => p.prime),
            filament_shrink: perColor('100%'),
            filament_retract_length_toolchange: perColor('nil'),
            filament_retract_restart_extra_toolchange: perColor('nil'),
            filament_vendor: perColor('Bambu Lab'),
            nozzle_temperature: profiles.map((p) => p.nozzle),
            nozzle_temperature_initial_layer: profiles.map((p) => p.initial),
            nozzle_temperature_range_high: profiles.map((p) => p.max),
            nozzle_temperature_range_low: profiles.map((p) => p.min),
            cool_plate_temp: profiles.map((p) => p.cool),
            cool_plate_temp_initial_layer: profiles.map((p) => p.coolFirst),
            hot_plate_temp: profiles.map((p) => p.hot),
            hot_plate_temp_initial_layer: profiles.map((p) => p.hotFirst),
            textured_plate_temp: profiles.map((p) => p.textured),
            textured_plate_temp_initial_layer: profiles.map((p) => p.texturedFirst),
            eng_plate_temp: profiles.map((p) => p.engineering),
            eng_plate_temp_initial_layer: profiles.map((p) => p.engineeringFirst),
            supertack_plate_temp: profiles.map((p) => p.supertack),
            supertack_plate_temp_initial_layer: profiles.map((p) => p.supertackFirst),
            skirt_loops: '0',
            filament_start_gcode: perColor(' '),
            filament_end_gcode: perColor(' '),
            filament_multi_colour: slots.map((slot) => slot.colors),
            filament_map: perColor('1'),
            filament_volume_map: perColor('0'),
            filament_is_support: profiles.map((p) => p.support),
            filament_diameter: perColor('1.75'),
            flush_volumes_matrix: colors.flatMap((_, i) =>
                colors.map((color, j) =>
                    i === j ? '0' : color === '#FFFFFF' ? '800' : color === '#000000' ? '320' : '600',
                ),
            ),
            flush_volumes_vector: colors.flatMap(() => ['140', '140']),
            different_settings_to_system: Array(colors.length + 2).fill(''),
            filament_type: profiles.map((p) => p.type),
            filament_settings_id: profiles.map((p) => p.name),
            filament_ids: profiles.map((p) => p.id),
            layer_height: '0.2',
            initial_layer_print_height: '0.2',
            brim_type: 'no_brim',
            enable_support: '0',
            enable_prime_tower: '1',
            // Large purges into white can run past the back edge at Studio's default position.
            wipe_tower_x: plates.map(() => String(bed.width / 2 - 73)),
            wipe_tower_y: plates.map(() => String(bed.depth / 2 + 42)),
        }),
    );
    return zipSync(files, { level: 5 });
}
