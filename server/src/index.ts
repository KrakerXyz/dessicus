import { server } from './server.js';
import { log } from './log.js';
const app = await server();
await app.listen({ port: Number(process.env.PORT || 4600), host: '0.0.0.0' });
log.info({ wiz_event: 'server.started' }, 'Dessicus listening');
process.once('SIGTERM', () => void app.close());
