import type { ManifoldToplevel, Manifold, Vec3 } from 'manifold-3d';
import { plaqueThickness, raisedThickness, type Model } from '../../../core/src/model';
import { rounded } from './geometry';

export const seat = 19.05;
export const wall = 6.35;
export const width = 57.65;
export const sideClearance = 0.35;
// Use one guide size for a mixed collection, including raised lettering.
export const slotWidth = Math.round((raisedThickness + 2 * sideClearance) * 100) / 100;
export const pitch = Math.round((raisedThickness + 2.38) * 100) / 100;
export const length = (n: number) => pitch * (n - 1) + 15.54;
export const maxSlots = Math.floor((235 - 15.54) / pitch) + 1;
// Keep the original, deeper sockets so earlier posts can still seat fully.
const socket = [
    [-6.9, 6.25, 1.04],
    [-6.55, 6.25, 1.04],
    [-5.66, 8.25, 1.49],
    [-4.52, 8.25, plaqueThickness],
    [-0.78, 8.25, plaqueThickness],
    [0, 9.35, 2.52],
    [0.25, 9.47, 2.56],
];
// Height, per-side change in width and depth, fillet radius.
const profile = [
    [0, -2.41, 0.11, 5.12],
    [0.76, -1.94, 0.61, 5.61],
    [1.8, -1.72, 0.84, 5.84],
    [3.6, -1.8, 0.75, 5.8],
    [7.4, -2.04, 0.47, 5.56],
    [11.6, -1.78, 0.68, 5.64],
    [15.6, -1.06, 1.37, 5.66],
    [18.76, 0, 1.9, 5.37],
    [seat, 0, 1.96, 5.36],
    [21.8, -0.03, 2.41, 5.82],
    [23.72, -0.07, 2.57, 6.38],
    [24.59, -0.17, 2.52, 6.32],
    [25.4, -0.46, 2.22, 5.98],
];
function sample() {
    const rows: number[][] = [];
    for (let i = 0; i < profile.length - 1; i++) {
        const a = profile[i],
            b = profile[i + 1],
            step = b[0] - a[0];
        const slope = (j: number, k: number) =>
            (profile[j + 1][k] - profile[j][k]) / (profile[j + 1][0] - profile[j][0]);
        function tangent(j: number, k: number) {
            if (j === 0 || j === profile.length - 1) return slope(j === 0 ? 0 : j - 1, k);
            const m = slope(j - 1, k),
                n = slope(j, k);
            return m * n <= 0 ? 0 : (2 * m * n) / (m + n);
        }
        const count = Math.ceil(step / 0.54);
        for (let n = 0; n < count; n++) {
            const t = n / count,
                u = 1 - t;
            rows.push(
                a.map((v, k) =>
                    k === 0
                        ? v + t * step
                        : v * u * u * (1 + 2 * t) +
                          b[k] * t * t * (1 + 2 * u) +
                          step * (u * u * t * tangent(i, k) - t * t * u * tangent(i + 1, k)),
                ),
            );
        }
    }
    return [...rows, profile.at(-1)!];
}
export function boxModel(M: ManifoldToplevel, n: number, color: string): Model {
    if (!Number.isInteger(n) || n < 1 || n > maxSlots) throw Error('box');
    const objects: Manifold[] = [];
    function use(v: Manifold) {
        objects.push(v);
        return v;
    }
    function loft(rings: Vec3[][]) {
        const step = rings[0].length,
            tri: number[] = [],
            top = step * (rings.length - 1);
        for (let i = 0; i < rings.length - 1; i++)
            for (let j = 0; j < step; j++) {
                const a = i * step + j,
                    b = i * step + ((j + 1) % step);
                tri.push(a, b, b + step, a, b + step, a + step);
            }
        const points = rings.flat();
        for (const [start, flip] of [
            [0, 1],
            [top, 0],
        ]) {
            const center = points.length;
            points.push([0, 0, points[start][2]]);
            for (let j = 0; j < step; j++)
                tri.push(center, start + ((j + flip) % step), start + ((j + 1 - flip) % step));
        }
        return use(
            new M.Manifold(
                new M.Mesh({
                    numProp: 3,
                    vertProperties: new Float32Array(points.flat()),
                    triVerts: new Uint32Array(tri),
                }),
            ),
        );
    }
    try {
        const last = ((n - 1) * pitch) / 2;
        const ring = (w: number, h: number, r: number, z: number) => rounded(w, h, r).map(([x, y]): Vec3 => [x, y, z]);
        const shell = loft(sample().map(([z, dx, dy, r]) => ring(width + 2 * dx, 2 * (last + 5.2 + dy), r, z)));
        const cavity = loft(
            [
                [seat, 26.17, 4.89, 3.94],
                [19.42, 26.28, 5, 4.03],
                [20.35, 26.32, 5.03, 4.08],
                [24.74, 26.32, 5.06, 4.12],
                [25.6, 26.37, 5.18, 4.18],
            ].map(([z, w, d, r]) => ring(2 * w, 2 * (last + d), r, z)),
        );
        const cuts: Manifold[] = [cavity];
        for (let i = 0; i < n; i++) {
            const back = i * pitch - last + plaqueThickness / 2;
            const left = back - raisedThickness - sideClearance,
                right = back + sideClearance;
            const slit: Vec3[] = [];
            for (const [z, lead] of [
                [seat, 0],
                [24.53, 0],
                [25.16, 0.08],
                [25.55, 0.16],
            ])
                for (const x of [-31, 31]) for (const y of [left - lead, right + lead]) slit.push([x, y, z]);
            // Two guide openings with a gentle lead-in. Full web above the seat between slots.
            cuts.push(use(M.Manifold.hull(slit)));
            for (const x of [-12.5, 12.5]) {
                const rings = socket.map(([d, w, t]) => {
                    const lead = 0.33 * Math.max(0, 1 + d / 0.78);
                    return rounded(w + 0.76 + lead * 2, t + 0.76 + lead, 0.67 + lead).map(([a, b]): Vec3 => [
                        x + a,
                        back - t / 2 + lead / 2 + b,
                        seat + d,
                    ]);
                });
                for (let j = 1; j < rings.length; j++) cuts.push(use(M.Manifold.hull([...rings[j - 1], ...rings[j]])));
            }
        }
        const result = use(use(shell.subtract(use(M.Manifold.union(cuts)))).simplify(0.002));
        if (result.status() !== 'NoError' || result.volume() < 1) throw Error('box');
        const mesh = result.getMesh();
        return {
            parts: [
                { role: 'body', verts: new Float32Array(mesh.vertProperties), indices: new Uint32Array(mesh.triVerts) },
            ],
            colors: [color],
        };
    } finally {
        objects.reverse().forEach((a) => a.delete());
    }
}
