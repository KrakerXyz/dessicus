import { fontIds } from './fonts.js';
import { z } from 'zod';
export const identifier = z.string().regex(/^[\w-]{8,64}$/);
const short = z.string().regex(/^[a-z0-9_-]{1,48}$/);
const hex = z.string().regex(/^#[a-f\d]{6}$/i);
const printable = (n: number) =>
    z
        .string()
        .max(n)
        .regex(/^[^\p{Cc}\p{Cf}]*$/u);
const count = z.number().int().min(0).max(50);
const finite = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const common = z.object({
    id: identifier,
    sessionId: identifier,
    viewId: identifier,
    operationId: identifier.optional(),
    timeMs: finite,
    sequence: finite,
    level: z.literal('info'),
});
// Allow generation events from tabs opened before the fixed P1S export.
const legacyNozzle = z.union([z.literal(0.2), z.literal(0.4), z.literal(0.6)]);
const generated = z
    .object({
        number: count,
        plates: count,
        kind: z.enum(['plaque', 'storage']),
        slots: count,
        name: printable(40),
        material: printable(28),
        code: printable(16),
        color: hex,
        letterColor: hex.optional(),
        dual: z.boolean(),
        down: z.boolean(),
        letters: z.enum(['inlay', 'recessed', 'raised']),
        border: z.enum(['none', 'raised', 'inlay', 'contrast', 'recessed']),
        borderPosition: z.enum(['inset', 'perimeter']).optional(),
        font: z.enum(fontIds),
        layout: z.enum(['classic', 'centered', 'stacked']),
        thickness: z.number().min(2.42).max(3.32),
        // Older browser tabs may still submit the retired texture flag.
        fuzzy: z.boolean().optional(),
        printer: z.enum(['P1S', 'H2C', 'H2D', 'H3C']).optional(),
        nozzle: legacyNozzle.optional(),
        letterNozzle: legacyNozzle.optional(),
        layer: z.number().min(0.06).max(0.42).optional(),
    })
    .strict();
export const eventSchema = z.discriminatedUnion('name', [
    common.extend({ name: z.literal('page.view') }).strict(),
    common
        .extend({
            name: z.literal('page.leave'),
            visibleMs: finite,
            reason: z.enum(['hidden', 'pagehide']),
            scroll: z.number().int().min(0).max(100),
        })
        .strict(),
    common.extend({ name: z.literal('ui.click'), action: short }).strict(),
    common.extend({ name: z.literal('ui.change'), action: short, filled: z.boolean() }).strict(),
    common.extend({ name: z.literal('project.generated'), attributes: generated }).strict(),
    common.extend({ name: z.literal('project.failed'), errorCode: short }).strict(),
    common.extend({ name: z.literal('client.error'), errorCode: short }).strict(),
    common.extend({ name: z.literal('telemetry.dropped'), total: finite }).strict(),
]);
export const batch = z
    .object({
        version: z.literal(1),
        surface: z.literal('web'),
        clientVersion: z.literal('1'),
        instanceId: identifier,
        sentAtMs: finite,
        events: z.array(eventSchema).min(1).max(50),
    })
    .strict();
export type WizEvent = z.infer<typeof eventSchema>;
export type Generated = z.infer<typeof generated>;
