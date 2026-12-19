import type { RouteOptions } from 'fastify';
import { batch, type WizEvent } from '../../../core/src/events.js';
import { context, log } from '../log.js';
const messages: Record<WizEvent['name'], string> = {
    'page.view': 'Opened plaque studio',
    'page.leave': 'Left plaque studio',
    'ui.click': 'Used studio control',
    'ui.change': 'Changed studio field',
    'project.generated': 'Generated 3MF plate',
    'project.failed': 'Could not generate project',
    'client.error': 'Studio encountered an error',
    'telemetry.dropped': 'Skipped buffered events',
};
export default {
    method: 'POST',
    url: '/_wiz',
    bodyLimit: 65536,
    config: { rateLimit: { max: 20, timeWindow: 60000 } },
    handler: async (req, res) => {
        if (req.headers.origin !== (process.env.APP_ORIGIN || 'http://localhost:4600')) return res.code(403).send();
        if (req.headers.authorization || req.headers.cookie) return res.code(401).send();
        const result = batch.safeParse(req.body);
        if (!result.success) return res.code(400).send();
        const data = result.data;
        context.exit(() => {
            for (const e of data.events) {
                const fail = 'errorCode' in e;
                log.info(
                    {
                        source: 'web',
                        wiz_origin: 'client',
                        wiz_surface: 'web',
                        wiz_event: e.name,
                        wiz_event_id: e.id,
                        wiz_session_id: e.sessionId,
                        wiz_view_id: e.viewId,
                        wiz_operation_id: e.operationId,
                        wiz_outcome: fail ? 'failure' : 'success',
                        wiz_client_instance_id: data.instanceId,
                        wiz_client_sequence: e.sequence,
                        wiz_client_time_ms: e.timeMs,
                        wiz_client_version: data.clientVersion,
                        wiz_client_ip: req.ip,
                        wiz_user_agent: req.headers['user-agent']?.slice(0, 180),
                        wiz_received_at_ms: Date.now(),
                        wiz_page_path: '/',
                        wiz_action: 'action' in e ? e.action : undefined,
                        wiz_error_code: fail ? e.errorCode : undefined,
                        ...(e.name === 'ui.change'
                            ? { wiz_field: e.action, wiz_field_changed: true, wiz_field_filled: e.filled }
                            : {}),
                        ...(e.name === 'page.leave'
                            ? {
                                wiz_visible_ms: e.visibleMs,
                                wiz_leave_reason: e.reason,
                                wiz_scroll_depth_pct: e.scroll,
                            }
                            : {}),
                        attrs:
                            e.name === 'project.generated'
                                ? e.attributes
                                : e.name === 'telemetry.dropped'
                                    ? { count: e.total }
                                    : undefined,
                    },
                    messages[e.name],
                );
            }
        });
        return res.code(204).send();
    },
} satisfies RouteOptions;
