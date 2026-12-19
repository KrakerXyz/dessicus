import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pino } from 'pino';
export const context = new AsyncLocalStorage<Record<string, string>>();
export const prod = process.env.NODE_ENV === 'production';
const folder = resolve(process.env.INIT_CWD || '..', '.tempfiles/server-logs');
if (!prod) mkdirSync(folder, { recursive: true });
export const log = pino(
    {
        base: {
            source: 'server',
            wiz_app: 'dessicus',
            wiz_env: prod ? 'production' : 'development',
            wiz_origin: 'server',
            wiz_surface: 'backend',
            wiz_schema_version: 1,
        },
        formatters: { level: (severity, level) => ({ severity, level }) },
        mixin: () => ({ ...context.getStore() }),
    },
    prod
        ? pino.destination(1)
        : pino.transport({
            targets: [
                { target: 'pino-pretty', options: { colorize: true } },
                { target: 'pino/file', options: { destination: resolve(folder, 'server.log') } },
            ],
        }),
);
