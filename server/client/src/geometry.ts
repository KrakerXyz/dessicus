import type { ManifoldToplevel, Manifold, CrossSection, Vec2, Vec3 } from 'manifold-3d';
import type { Font } from 'opentype.js';
import {
    finishedThickness,
    plaqueThickness,
    postDepth,
    inkColor,
    type Plaque,
    type Settings,
    type Model,
    type Part,
} from '../../../core/src/model';

// Distance from the shoulder, width and thickness in mm. The tapered ends
// grow at 45 degrees when printing face down. The roots reach through the bevel
// so the bed layer is connected in either orientation.
const feet = [
    [-postDepth, 6.25, plaqueThickness - (postDepth - 4.52)],
    [-5.11, 8.25, plaqueThickness - (5.11 - 4.52)],
    [-4.52, 8.25, plaqueThickness],
    [-0.78, 8.25, plaqueThickness],
    [0, 9.35, plaqueThickness],
    [0.7, 9.47, plaqueThickness],
];
export function rounded(w: number, h: number, r: number): Vec2[] {
    const pts: Vec2[] = [];
    for (let i = 0; i < 4; i++) {
        const x = (i === 1 || i === 2 ? -1 : 1) * (w / 2 - r),
            y = (i > 1 ? -1 : 1) * (h / 2 - r);
        for (let j = 0; j <= 9; j++) {
            const a = ((i + j / 9) * Math.PI) / 2;
            pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
        }
    }
    return pts;
}

export function outlines(
    font: Font,
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    align: 'left' | 'right' | 'center',
): Vec2[][] {
    if (!text) return [];
    for (const letter of text) if (!font.charToGlyphIndex(letter)) throw Error('unsupported');
    const path = font.getPath(text, 0, 0, 100);
    const b = path.getBoundingBox(),
        scale = Math.min(width / (b.x2 - b.x1), height / (b.y2 - b.y1));
    if (!Number.isFinite(scale) || scale <= 0) throw Error('invalid');
    // Wide display faces can need a slightly narrower aspect ratio for long material names.
    // Limit the adjustment to a 23% reduction in width at the minimum letter height.
    const vertical = Math.max(scale, 2.6 / (b.y2 - b.y1));
    if (!Number.isFinite(vertical) || scale < vertical * 0.77) {
        throw Error('long');
    }
    const off = x - (align === 'left' ? b.x1 : align === 'right' ? b.x2 : (b.x1 + b.x2) * 0.5) * scale;
    const baseline = y + (vertical * (b.y1 + b.y2)) / 2;
    const point = (cx: number, cy: number): Vec2 => [off + cx * scale, baseline - cy * vertical];
    let ring: Vec2[] = [];
    const rings: Vec2[][] = [];
    for (const c of path.commands) {
        if (c.type === 'M') {
            ring = [point(c.x, c.y)];
            rings.push(ring);
        } else if (c.type === 'L') ring.push(point(c.x, c.y));
        else if (c.type === 'Q' || c.type === 'C') {
            const a = ring[ring.length - 1],
                ctrl = point(c.x1, c.y1),
                end = point(c.x, c.y);
            const ctrl2 = c.type === 'C' ? point(c.x2, c.y2) : end;
            for (let k = 1; k <= 8; k++) {
                const t = k / 8,
                    u = 1 - t;
                const pos = (j: number) =>
                    c.type === 'Q'
                        ? a[j] * u * u + 2 * ctrl[j] * t * u + end[j] * t * t
                        : a[j] * u ** 3 + 3 * ctrl[j] * t * u * u + 3 * ctrl2[j] * t * t * u + end[j] * t ** 3;
                ring.push([pos(0), pos(1)]);
            }
        }
    }
    // Keep counters open. Different fonts can have different winding conventions.
    const area = rings.reduce(
        (a, r) => a + r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - p[1] * r[(i + 1) % r.length][0], 0),
        0,
    );
    if (area < 0) rings.forEach((r) => r.reverse());
    return rings;
}

export function build(M: ManifoldToplevel, font: Font, p: Plaque, s: Settings): Model {
    const resources: (CrossSection | Manifold)[] = [];
    function use<T extends CrossSection | Manifold>(obj: T) {
        resources.push(obj);
        return obj;
    }
    const hull = (v: Vec3[]) => use(M.Manifold.hull(v));
    const section = (v: Vec2[][]) => use(new M.CrossSection(v));
    const lift = (v: CrossSection, a: number, b: number) => use(use(v.extrude(b - a)).translate(0, 0, a));
    const paint: Manifold[] = [];
    try {
        const face = plaqueThickness,
            top = finishedThickness(s);
        const bevel = 0.52;
        const band = (inset: number, h: number) =>
            rounded(64 - inset * 2, 22 - inset * 2, 1.65).map(([x, y]): Vec3 => [x, y, h]);
        const parts = [hull([...band(0, 0), ...band(0, face - bevel), ...band(bevel, face)])];
        for (const center of [-12.5, 12.5]) {
            const rings = feet.map(([d, w, t]) =>
                rounded(w, t, 0.29).map(([x, z]): Vec3 => [center + x, d - 11, z + t / 2]),
            );
            for (let i = 1; i < rings.length; i++) parts.push(hull([...rings[i - 1], ...rings[i]]));
        }
        let body = use(M.Manifold.union(parts));
        function apply(shape: CrossSection, style: 'raised' | 'inlay' | 'recessed', dual: boolean) {
            if (shape.isEmpty()) throw Error('invalid');
            if (style === 'raised') {
                const split = dual ? Math.max(face, top - 0.44) : top;
                if (split > face) body = use(body.add(lift(shape, face - 0.025, split)));
                if (dual) paint.push(lift(shape, split, top));
            } else {
                const depth = style === 'inlay' ? 0.6 : dual ? 0.92 : 0.48;
                body = use(body.subtract(lift(shape, face - depth, face + 0.03)));
                if (dual) paint.push(lift(shape, face - depth, style === 'inlay' ? face : face - 0.4));
            }
        }
        const title = p.name.trim(),
            material = p.material.trim(),
            code = p.code.trim();
        if (!title) throw Error('empty');
        const w = s.border === 'none' ? 58 : 55.8;
        const label = (
            value: string,
            x: number,
            y: number,
            width: number,
            height: number,
            align: 'left' | 'right' | 'center' = 'center',
        ) => outlines(font, value, x, y, width, height, align);
        let letters: Vec2[][];
        if (!material && !code) letters = label(title, 0, 0, w, 10);
        else if (s.layout === 'stacked' && material && code)
            letters = [
                ...label(title, 0, 4.91, w, 4.6),
                ...label(material, 0, -0.8, w, 3.55),
                ...label(code, 0, -5.51, w, 3.05),
            ];
        else if (s.layout === 'centered')
            letters = [
                ...label(title, 0, 3.35, w, 6.2),
                ...label([material, code].filter(Boolean).join('   /   '), 0, -4.45, w, 3.64),
            ];
        else
            letters = [
                ...label(title, -w / 2, 3.22, w, 6.55, 'left'),
                ...label(material, -w / 2, -4.42, code ? w * 0.6 : w, 3.8, 'left'),
                ...label(code, w / 2, -4.42, material ? w * 0.378 : w, 3.8, 'right'),
            ];
        const text = use(section(letters).simplify(0.018));
        apply(text, s.letters, s.dual);
        if (s.border !== 'none') {
            const line = section([rounded(61.2, 19.2, 1.62), rounded(59.45, 17.45, 0.76).reverse()]);
            apply(line, s.letters, s.dual && s.border !== 'raised');
        }
        const output: Part[] = [];
        function emit(solid: Manifold, role: Part['role']) {
            const clean = use(solid.simplify(0.0007));
            if (clean.status() !== 'NoError' || clean.isEmpty() || clean.volume() <= 0) throw Error('mesh');
            const mesh = clean.getMesh();
            output.push({
                role,
                verts: new Float32Array(mesh.vertProperties),
                indices: new Uint32Array(mesh.triVerts),
            });
        }
        emit(body, 'body');
        if (paint.length) emit(use(M.Manifold.union(paint)), 'detail');
        if (s.fuzzy) {
            // The lower edge of the modifier stops at the shoulder. Never texture the posts.
            const mod = use(use(M.Manifold.cube([66, 22.96, face])).translate(-33, -10.96, 0));
            emit(mod, 'modifier');
        }
        return { parts: output, colors: paint.length ? [p.color, inkColor(p)] : [p.color] };
    } finally {
        resources.reverse().forEach((v) => v.delete());
    }
}
