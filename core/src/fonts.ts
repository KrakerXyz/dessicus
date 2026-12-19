export const fontIds = ['grotesk', 'mono', 'condensed', 'bungee', 'lobster', 'fredoka', 'bree', 'stencil'] as const;
export type FontId = (typeof fontIds)[number];
export const fonts: Record<FontId, { name: string, family: string, weight: number }> = {
    grotesk: { name: 'Space Grotesk', family: 'space-grotesk', weight: 700 },
    mono: { name: 'IBM Plex Mono', family: 'ibm-plex-mono', weight: 600 },
    condensed: { name: 'Barlow Condensed', family: 'barlow-condensed', weight: 700 },
    bungee: { name: 'Bungee', family: 'bungee', weight: 400 },
    lobster: { name: 'Lobster', family: 'lobster', weight: 400 },
    fredoka: { name: 'Fredoka', family: 'fredoka', weight: 700 },
    bree: { name: 'Bree Serif', family: 'bree-serif', weight: 400 },
    stencil: { name: 'Black Ops One', family: 'black-ops-one', weight: 400 },
};
