// Rebuild from Bambu Studio's system/BBL.json and bundled presets. Read only
// the data needed by a 0.4 mm P1S project; never include G-code or user presets.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const system = process.argv[2];
if (!system) throw new Error('Pass the path to the Bambu Studio system directory');
const index = read(join(system, 'BBL.json'));
const root = join(system, 'BBL');
const library = read(join(root, 'filament', 'filaments_color_codes.json')).data;
const files = new Map(index.filament_list.map(({ name, sub_path }) => [name, sub_path]));
const cache = new Map();
function resolve(name) {
    if (cache.has(name)) return cache.get(name);
    const row = read(join(root, files.get(name)));
    const profile = row.inherits ? { ...resolve(row.inherits) } : {};
    for (const template of row.include || []) Object.assign(profile, resolve(template));
    Object.assign(profile, row);
    cache.set(name, profile);
    return profile;
}
const byId = new Map();
for (const name of files.keys()) {
    if (!name.startsWith('Bambu ')) continue;
    const p = resolve(name);
    if (p.instantiation !== 'true' || !p.compatible_printers?.includes('Bambu Lab P1S 0.4 nozzle')) continue;
    if (!p.filament_id || byId.has(p.filament_id)) throw new Error('Missing or ambiguous preset for ' + name);
    byId.set(p.filament_id, p);
}
const materials = new Map();
for (const { fila_type: material, fila_id: id } of library) {
    if (materials.has(material) && materials.get(material) !== id) throw new Error('Ambiguous material ' + material);
    materials.set(material, id);
}
const presets = [];
const manual = [];
for (const [material, id] of [...materials].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    const p = byId.get(id);
    if (!p) {
        manual.push({ material, id });
        continue;
    }
    // The first variant is the standard nozzle. No high-flow tool is selected.
    const value = (key, fallback) => {
        const v = p[key]?.[0] ?? fallback;
        if (typeof v !== 'string' || !v) throw new Error('Missing ' + key + ' in ' + p.name);
        return v;
    };
    if (value('filament_diameter') !== '1.75' || p.filament_extruder_variant?.[0] !== 'Direct Drive Standard') {
        throw new Error('Unexpected hardware for ' + p.name);
    }
    presets.push({
        material,
        id,
        name: p.name,
        type: value('filament_type'),
        density: value('filament_density'),
        flow: value('filament_flow_ratio'),
        maxFlow: value('filament_max_volumetric_speed'),
        soluble: value('filament_soluble'),
        support: value('filament_is_support'),
        adhesion: value('filament_adhesiveness_category', '0'),
        hardness: value('required_nozzle_HRC'),
        cost: value('filament_cost'),
        prime: value('filament_prime_volume'),
        nozzle: value('nozzle_temperature'),
        initial: value('nozzle_temperature_initial_layer'),
        min: value('nozzle_temperature_range_low'),
        max: value('nozzle_temperature_range_high'),
        cool: value('cool_plate_temp'),
        coolFirst: value('cool_plate_temp_initial_layer'),
        hot: value('hot_plate_temp'),
        hotFirst: value('hot_plate_temp_initial_layer'),
        textured: value('textured_plate_temp'),
        texturedFirst: value('textured_plate_temp_initial_layer'),
        engineering: value('eng_plate_temp'),
        engineeringFirst: value('eng_plate_temp_initial_layer'),
        supertack: value('supertack_plate_temp'),
        supertackFirst: value('supertack_plate_temp_initial_layer'),
    });
}
// RGB in the editor is sufficient for opaque solids. Keep Studio's opacity
// and the full swatch for the other products so AMS can distinguish them.
const swatches = [];
for (const { fila_color_code: code, fila_color, fila_color_type } of library) {
    const colors = fila_color.map((raw) => {
        const c = raw.toUpperCase();
        return c.length === 9 && c.endsWith('FF') ? c.slice(0, 7) : c;
    });
    if (colors.length === 1 && colors[0].length === 7) continue;
    const type = { 单色: '2', 渐变色: '0', 多拼色: '1' }[fila_color_type];
    if (!type) throw new Error('Unknown swatch type for ' + code);
    swatches.push({ code, type, colors });
}
console.log(JSON.stringify({ version: index.version, presets, manual, swatches }, null, 4));
