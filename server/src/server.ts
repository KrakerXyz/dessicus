import Fastify from 'fastify';
import limiter from '@fastify/rate-limit';
import files from '@fastify/static';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import wiz from './api/wiz.js';
import { log, context, prod } from './log.js';
import { identifier } from '../../core/src/events.js';
export async function server(assets = prod) {
    const app = Fastify({
        genReqId: () => randomUUID(),
        requestIdHeader: false,
        bodyLimit: 65536,
        trustProxy: prod ? (_ip: string, hop: number) => hop === 0 : false,
    });
    const links = new WeakMap<object, Record<string, string>>();
    app.addHook('onRequest', (req, res, next) => {
        const values: Record<string, string> = { wiz_request_id: req.id };
        for (const [field, key] of Object.entries({
            'x-client-session-id': 'wiz_session_id',
            'x-wiz-view-id': 'wiz_view_id',
            'x-wiz-operation-id': 'wiz_operation_id',
            'x-wiz-flow-id': 'wiz_flow_id',
        })) {
            const parsed = identifier.safeParse(req.headers[field]);
            if (parsed.success) values[key] = parsed.data;
        }
        links.set(req, values);
        res.header('X-Request-Id', req.id)
            .header('X-Content-Type-Options', 'nosniff')
            .header('Referrer-Policy', 'no-referrer')
            .header(
                'Content-Security-Policy',
                "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
            );
        context.run(values, next);
    });
    app.addHook('preValidation', (req, _reply, next) => context.run(links.get(req)!, next));
    app.addHook('onResponse', async (req, res) => {
        const status = res.statusCode;
        if (status < 400 && ['/healthz', '/api/health', '/_wiz', '/*', '/'].includes(req.routeOptions.url || ''))
            return;
        const path = req.routeOptions.url || 'unknown';
        log.info(
            {
                ...links.get(req),
                wiz_event_id: randomUUID(),
                wiz_event: 'request.completed',
                wiz_status_code: status,
                wiz_duration_ms: Math.round(res.elapsedTime),
                wiz_outcome: status >= 400 ? 'failure' : 'success',
                wiz_page_path: path,
                method: req.method,
            },
            req.method + ' ' + path + ' HTTP ' + status,
        );
    });
    app.setErrorHandler((e, req, res) => {
        const code = typeof e === 'object' && e && 'statusCode' in e ? Number(e.statusCode) : 500;
        if (!(code < 500))
            log.error(
                { wiz_event: 'server.error', wiz_error_code: 'backend', wiz_request_id: req.id },
                'Request failed',
            );
        return res.code(code >= 400 && code < 500 ? code : 500).send({ error: 'Request rejected' });
    });
    await app.register(limiter, { global: false });
    app.route(wiz);
    for (const url of ['/api/health', '/healthz']) app.get(url, async () => ({ ok: true }));
    if (assets)
        await app.register(files, {
            root: fileURLToPath(new URL('../../../client/dist/', import.meta.url)),
            setHeaders: (res, path) => {
                res.header(
                    'Cache-Control',
                    path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
                );
            },
        });
    return app;
}
