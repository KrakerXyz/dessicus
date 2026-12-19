import { processNozzle, layerPresets, standardLayer, type Nozzle, type PrintSetup } from '../../../core/src/printers';

const suffix = (size: Nozzle) => (size === 0.4 ? '' : ' ' + size + ' nozzle');
export function printProfile(setup: PrintSetup, diameters: Nozzle[]) {
    const { printer, nozzle, layer } = setup;
    const variant = processNozzle(setup);
    const p1s = printer === 'P1S';
    const width = p1s ? 256 : printer === 'H2D' ? 350 : 330;
    const height = p1s ? 256 : 320;
    const process = layerPresets(printer, variant).find((p) => p.height === layer);
    if (!process) {
        throw Error('layer');
    }
    const profile = layer.toFixed(2) + 'mm ' + process.name + ' @BBL ' + (p1s ? 'X1C' : printer) + suffix(variant);
    const model = 'Bambu Lab ' + printer;
    // H2D assigns the two tools to different extruders. H3C has one extruder with a hotend rack.
    const pair = printer === 'H2D' || printer === 'H2C';
    const rack = printer === 'H3C';
    const other = diameters.find((n) => n !== nozzle);
    const mixed = other !== undefined;
    const extruders = pair ? [nozzle, other ?? nozzle] : [nozzle];
    const slots = rack && other ? [nozzle, other] : extruders;
    const extruderMap = diameters.map((n) => (pair && n !== nozzle ? '2' : '1'));
    const line = (variant + 0.02).toFixed(2);
    const infill = variant === 0.4 ? '0.45' : line;
    const initialWidth = variant === 0.4 ? '0.5' : variant === 0.2 ? '0.25' : line;
    const config = {
        printer_model: model,
        printer_settings_id: model + ' ' + variant + ' nozzle',
        printer_variant: String(variant),
        print_settings_id: profile,
        printable_area: ['0x0', width + 'x0', width + 'x' + height, '0x' + height],
        printable_height: p1s ? '250' : '325',
        extruder_offset: extruders.map(() => (p1s ? '0x2' : '0x0')),
        extruder_type: extruders.map(() => 'Direct Drive'),
        extruder_colour: extruders.map(() => '#018001'),
        extruder_printable_area: pair
            ? ['0x0,325x0,325x320,0x320', '25x0,' + width + 'x0,' + width + 'x320,25x320']
            : [],
        extruder_printable_height: pair ? ['320', '325'] : [],
        physical_extruder_map: pair ? ['1', '0'] : ['0'],
        master_extruder_id: '1',
        multi_nozzle_diameter_mode: mixed ? '1' : '0',
        handle_hotend_as_extruder: rack ? '1' : '0',
        extruder_max_nozzle_count: pair ? ['1', printer === 'H2C' ? '6' : '1'] : [rack ? '9' : '1'],
        extruder_nozzle_count: pair ? ['1', '1'] : [String(slots.length)],
        extruder_nozzle_diameter: slots.map(String),
        extruder_nozzle_volume_type: slots.map(() => 'Standard'),
        extruder_nozzle_slot: slots.map((_, i) => String(i)),
        default_nozzle_volume_type: extruders.map(() => 'Standard'),
        nozzle_diameter: extruders.map(String),
        nozzle_volume_type: extruders.map(() => 'Standard'),
        nozzle_height: p1s ? '4.2' : '4',
        min_layer_height: extruders.map((n) => (n * 0.2).toFixed(2)),
        max_layer_height: extruders.map((n) => (n * 0.7).toFixed(2)),
        layer_height: String(layer),
        initial_layer_print_height: String(standardLayer(variant)),
        line_width: line,
        outer_wall_line_width: line,
        inner_wall_line_width: infill,
        initial_layer_line_width: rack && mixed ? line : initialWidth,
        initial_layer_infill_line_width: rack && mixed ? line : '0',
        top_surface_line_width: layer >= 0.24 ? infill : line,
        sparse_infill_line_width: infill,
        internal_solid_infill_line_width: line,
        support_line_width: line,
        filament_map: extruderMap,
        filament_diameter_map: diameters.map(String),
        filament_nozzle_map: diameters.map((n) => (n === nozzle ? '0' : '1')),
        filament_settings_id: diameters.map(
            (n) =>
                'Bambu PLA Basic @BBL ' +
                (p1s ? (n === 0.2 ? 'X1C 0.2 nozzle' : 'P1S ' + n + ' nozzle') : printer + suffix(n)),
        ),
        filament_max_volumetric_speed: diameters.map((n) => (n === 0.2 ? '2' : p1s ? '21' : n === 0.4 ? '25' : '30')),
        filament_flow_ratio: diameters.map((n) => (printer === 'H2C' && n !== 0.2 ? '0.99' : '0.98')),
    };
    return { width, height, config };
}
