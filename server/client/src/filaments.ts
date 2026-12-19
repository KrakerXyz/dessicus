import data from '../../../core/src/filamentPresets.json';
import type { Model } from '../../../core/src/model';

const byMaterial = new Map(data.presets.map((profile) => [profile.material, profile]));

const byCode = new Map(data.swatches.map((s) => [s.code, s]));

function swatch(hex: string, code?: string) {
    const rgb = hex.toUpperCase();
    const stock = code && byCode.get(code);
    if (stock && stock.colors[0].slice(0, 7) === rgb) {
        return { color: stock.colors[0], type: stock.type, colors: stock.colors.join(' ') };
    }
    return { color: rgb, type: '2', colors: rgb };
}

export function profileFor(material?: string) {
    return material ? byMaterial.get(material) : undefined;
}

export function projectFilaments(models: Model[]) {
    const basic = byMaterial.get('PLA Basic');
    if (!basic) {
        throw new Error('Missing default PLA Basic preset');
    }
    type Slot = ReturnType<typeof swatch> & { profile: (typeof data.presets)[number] };
    const slots: Slot[] = [];
    const tools: number[][] = [];
    for (const model of models) {
        const body = profileFor(model.library?.material) ?? basic;
        // Share black/white PLA Basic across PLA designs. Other plastics keep
        // their body preset for the contrast color to avoid adding PLA to them.
        const contrast = body.id.startsWith('GFA') ? basic : body;
        const indices: number[] = [];
        for (const [part, hex] of model.colors.entries()) {
            const paint = swatch(hex, part === 0 ? model.library?.code : undefined);
            const profile = part === 0 ? body : contrast;
            const match = slots.findIndex(
                (slot) => slot.profile.id === profile.id && slot.colors === paint.colors && slot.type === paint.type,
            );
            indices.push(match === -1 ? slots.push({ ...paint, profile }) : match + 1);
        }
        tools.push(indices);
    }
    if (slots.length > 16) {
        throw Error('colors');
    }
    return { slots, tools };
}
