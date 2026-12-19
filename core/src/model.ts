import { initialSetup, printSetup, type PrintSetup } from './printers';
import { fontIds, type FontId } from './fonts';
import stock from './filaments.json';
export const catalog = stock.toSorted((a, b) => a.material.localeCompare(b.material) || a.name.localeCompare(b.name));
export interface Plaque {
    name: string,
    material: string,
    code: string,
    color: string,
    ink: 'auto' | 'white' | 'black',
}
export interface Settings extends PrintSetup {
    dual: boolean,
    letters: 'raised' | 'recessed' | 'inlay',
    border: 'none' | 'raised' | 'contrast' | 'inlay' | 'recessed',
    down: boolean,
    font: FontId,
    layout: 'classic' | 'centered' | 'stacked',
    thickness: 2.6 | 3.175 | 3.32,
    fuzzy: boolean,
}
export const defaults: Settings = {
    ...initialSetup,
    dual: true,
    letters: 'raised',
    border: 'contrast',
    down: false,
    font: 'grotesk',
    layout: 'classic',
    thickness: 3.175,
    fuzzy: false,
};
export const maxPlates = 12;
export function fromStock(code: string): Plaque {
    const row = catalog.find((v) => v.code === code) ?? catalog[0];
    return { name: row.name, material: row.material, color: row.colors[0], code: row.code, ink: 'auto' };
}
export function contrast(hex: string) {
    const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#111111' : '#FFFFFF';
}
export function inkColor(p: Plaque) {
    return p.ink === 'auto' ? contrast(p.color) : p.ink === 'white' ? '#FFFFFF' : '#111111';
}
export function normalize(raw: Partial<Settings>): Settings {
    const result = { ...defaults };
    for (const k of ['dual', 'fuzzy', 'down'] as const) if (typeof raw[k] === 'boolean') result[k] = raw[k];
    if (raw.font && fontIds.includes(raw.font)) result.font = raw.font;
    if (raw.layout && ['classic', 'centered', 'stacked'].includes(raw.layout)) result.layout = raw.layout;
    if (raw.letters && ['raised', 'recessed', 'inlay'].includes(raw.letters)) result.letters = raw.letters;
    if (raw.border && ['none', 'raised', 'contrast', 'inlay', 'recessed'].includes(raw.border))
        result.border = raw.border;
    if (raw.thickness && [2.6, 3.175, 3.32].includes(raw.thickness)) result.thickness = raw.thickness;
    if (!result.dual && result.letters === 'inlay') result.letters = 'raised';
    if (result.letters !== 'inlay') result.down = false;
    // The lettering controls relief for the entire face, including restored projects.
    if (result.border !== 'none') {
        if (result.letters !== 'raised') result.border = result.letters;
        else if (!result.dual || result.border === 'raised') result.border = 'raised';
        else result.border = 'contrast';
    }
    if (raised(result) && result.thickness === 2.6) result.thickness = 3.175;
    return { ...result, ...printSetup(raw, result.dual) };
}
export function raised(s: Settings) {
    return s.letters === 'raised';
}
export function dimensions(s: Settings) {
    const face = raised(s) ? 2.6 : s.thickness;
    return { face, top: s.thickness, relief: s.thickness - face };
}
export type Part = { role: 'body' | 'detail' | 'modifier', verts: Float32Array, indices: Uint32Array };
export type Model = { parts: Part[], colors: string[] };
