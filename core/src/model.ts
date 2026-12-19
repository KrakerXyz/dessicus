import { fontIds, type FontId } from './fonts';
import stock from './filaments.json';
import factory from './filamentPresets.json';
export const catalog = stock.toSorted((a, b) => a.material.localeCompare(b.material) || a.name.localeCompare(b.name));
// A few legacy factory presets have no color-code entry. Present them
// as material choices and leave their printed item number empty.
const listed = new Set(catalog.map((row) => row.material));
export const libraryChoices = [
    ...catalog,
    ...factory.presets
        .filter((row) => !listed.has(row.material))
        .map((row) => ({
            code: row.id,
            material: row.material,
            name: '',
            colors: [] as string[],
        })),
];
const choices = new Map(libraryChoices.map((row) => [row.code, row]));

export interface Plaque {
    name: string,
    material: string,
    code: string,
    color: string,
    ink: 'auto' | 'white' | 'black',
    /** Original catalog selection. Null marks a custom plaque, older saved rows have no value. */
    libraryCode?: string | null,
}
export interface Settings {
    dual: boolean,
    letters: 'raised' | 'recessed' | 'inlay',
    border: 'none' | 'raised' | 'contrast' | 'inlay' | 'recessed',
    borderPosition: 'inset' | 'perimeter',
    down: boolean,
    font: FontId,
    layout: 'classic' | 'centered' | 'stacked',
}
export const defaults: Settings = {
    dual: true,
    letters: 'raised',
    border: 'contrast',
    borderPosition: 'inset',
    down: false,
    font: 'grotesk',
    layout: 'classic',
};
export const maxPlates = 12;
export function fromStock(code: string): Plaque {
    const row = choices.get(code);
    if (!row) {
        throw new Error('Unknown library item');
    }
    return {
        name: row.name,
        material: row.material,
        color: row.colors[0] ?? '#000000',
        code: row.colors.length ? row.code : '',
        ink: 'auto',
        libraryCode: row.code,
    };
}
export function libraryItem(p: Plaque) {
    if (p.libraryCode === null) {
        return;
    }
    const selected = p.libraryCode ? choices.get(p.libraryCode) : undefined;
    if (selected && !selected.colors.length) {
        return selected.material === p.material.trim() ? selected : undefined;
    }
    const code = p.code.trim() || p.libraryCode;
    const row = code ? choices.get(code) : undefined;
    if (!row || row.material !== p.material.trim()) {
        return;
    }
    // Only infer a link for legacy designs that still match the catalog.
    if (p.libraryCode === undefined) {
        return row.colors.length && (row.name === p.name.trim() || row.colors[0] === p.color.toUpperCase())
            ? row
            : undefined;
    }
    return p.libraryCode === code ? row : undefined;
}
export function contrast(hex: string) {
    const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#FFFFFF';
}
export function inkColor(p: Plaque) {
    return p.ink === 'auto' ? contrast(p.color) : p.ink === 'white' ? '#FFFFFF' : '#000000';
}
export function normalize(raw: Partial<Settings>): Settings {
    const result = { ...defaults };
    for (const k of ['dual', 'down'] as const) if (typeof raw[k] === 'boolean') result[k] = raw[k];
    if (raw.font && fontIds.includes(raw.font)) result.font = raw.font;
    if (raw.layout && ['classic', 'centered', 'stacked'].includes(raw.layout)) result.layout = raw.layout;
    if (raw.letters && ['raised', 'recessed', 'inlay'].includes(raw.letters)) result.letters = raw.letters;
    if (raw.border && ['none', 'raised', 'contrast', 'inlay', 'recessed'].includes(raw.border))
        result.border = raw.border;
    if (raw.borderPosition === 'perimeter') {
        result.borderPosition = 'perimeter';
    }
    if (!result.dual && result.letters === 'inlay') result.letters = 'raised';
    if (result.letters !== 'inlay') result.down = false;
    // The lettering controls relief for the entire face, including restored projects.
    if (result.border !== 'none') {
        if (result.letters !== 'raised') result.border = result.letters;
        else if (!result.dual || result.border === 'raised') result.border = 'raised';
        else result.border = 'contrast';
    }
    return result;
}
// The post shafts and plaque share the two planes that can touch the bed.
export const plaqueThickness = 2.42;
export const raisedThickness = plaqueThickness + 0.6;
export const postDepth = 6;
export function finishedThickness(s: Settings) {
    return s.letters === 'raised' ? raisedThickness : plaqueThickness;
}
export type Part = { role: 'body' | 'detail', verts: Float32Array, indices: Uint32Array };
export type Model = { parts: Part[], colors: string[], library?: Pick<Plaque, 'code' | 'material'> };
