// One factory process per nominal layer height from Bambu Studio 2.9.2 (BBL).
export const printers = ['P1S', 'H2C', 'H2D', 'H3C'] as const;
export const nozzles = [0.2, 0.4, 0.6] as const;
export type Printer = (typeof printers)[number];
export type Nozzle = (typeof nozzles)[number];
export interface PrintSetup {
    printer: Printer,
    nozzle: Nozzle,
    letterNozzle: Nozzle,
    layer: number,
}
export const initialSetup: PrintSetup = { printer: 'P1S', nozzle: 0.4, letterNozzle: 0.4, layer: 0.2 };
export function supportsMixing(printer: Printer) {
    return printer === 'H2D' || printer === 'H3C';
}
// Studio anchors mixed projects to the 0.4 system process. Physical sizes live
// in the hotend inventory and per-filament map, even with a 0.6 / 0.2 pair.
export function processNozzle({ nozzle, letterNozzle }: Pick<PrintSetup, 'nozzle' | 'letterNozzle'>) {
    return nozzle === letterNozzle ? nozzle : 0.4;
}
export function standardLayer(nozzle: Nozzle) {
    return nozzle / 2;
}
type Process = [number, string];
const standard = (heights: number[]): Process[] => heights.map((height) => [height, 'Standard']);
const p1s: Record<Nozzle, Process[]> = {
    0.2: standard([0.06, 0.08, 0.1, 0.12, 0.14]),
    0.4: [
        [0.08, 'Extra Fine'],
        [0.12, 'Fine'],
        [0.16, 'Optimal'],
        [0.2, 'Standard'],
        [0.24, 'Draft'],
        [0.28, 'Extra Draft'],
    ],
    0.6: standard([0.18, 0.24, 0.3, 0.36, 0.42]),
};
const h2c: Record<Nozzle, Process[]> = {
    0.2: [
        [0.08, 'High Quality'],
        [0.1, 'Standard'],
        [0.12, 'Balanced Quality'],
    ],
    0.4: [[0.08, 'High Quality'], [0.12, 'High Quality'], ...standard([0.16, 0.2, 0.24])],
    0.6: [
        [0.18, 'Balanced Quality'],
        [0.24, 'Balanced Quality'],
        [0.3, 'Standard'],
    ],
};
const h2d: Record<Nozzle, Process[]> = {
    0.2: [
        [0.08, 'Extra Fine'],
        [0.1, 'Standard'],
        [0.12, 'Balanced Quality'],
    ],
    0.4: [[0.08, 'Extra Fine'], [0.12, 'Fine'], ...standard([0.16, 0.2, 0.24])],
    0.6: [
        [0.18, 'Balanced Quality'],
        [0.24, 'Balanced Strength'],
        [0.3, 'Standard'],
    ],
};
export function layerPresets(printer: Printer, nozzle: Nozzle) {
    const profiles = printer === 'P1S' ? p1s : printer === 'H2D' ? h2d : h2c;
    return profiles[nozzle].map(([height, name]) => ({ height, name }));
}
export function printSetup(raw: Partial<PrintSetup>, dual: boolean): PrintSetup {
    const printer = raw.printer && printers.includes(raw.printer) ? raw.printer : initialSetup.printer;
    const nozzle = raw.nozzle && nozzles.includes(raw.nozzle) ? raw.nozzle : initialSetup.nozzle;
    const letterNozzle =
        dual && supportsMixing(printer) && raw.letterNozzle && nozzles.includes(raw.letterNozzle)
            ? raw.letterNozzle
            : nozzle;
    const variant = processNozzle({ nozzle, letterNozzle });
    const layer = layerPresets(printer, variant).find((p) => p.height === raw.layer)?.height ?? standardLayer(variant);
    return { printer, nozzle, letterNozzle, layer };
}
