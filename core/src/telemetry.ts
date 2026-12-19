import { uuid } from './uuid';
import type { WizEvent, Generated } from './events';
type Details<T> = T extends WizEvent ? Omit<T, 'sequence' | 'sessionId' | 'id' | 'viewId' | 'timeMs' | 'level'> : never;
let session = uuid(),
    view = uuid(),
    last = Date.now(),
    sequence = 0,
    start = last,
    maxScroll = 0;
const queue: WizEvent[] = [];
const instanceId = uuid();
let pending = false,
    wait = 0,
    retries = 0,
    dropped = 0;
function record(payload: Details<WizEvent>) {
    if (Date.now() - last > 1800000) session = uuid();
    last = Date.now();
    if (queue.length >= 300) {
        const i = queue.findIndex((v) => v.name !== 'project.generated' && !('errorCode' in v));
        queue.splice(Math.max(0, i), 1);
        dropped++;
    }
    queue.push({
        ...payload,
        id: uuid(),
        sessionId: session,
        viewId: view,
        sequence: ++sequence,
        timeMs: last,
        level: 'info',
    });
}
async function send() {
    if (!queue.length || pending || Date.now() < wait) return;
    pending = true;
    const events = queue.splice(0, 50);
    const pack = () =>
        JSON.stringify({ version: 1, surface: 'web', clientVersion: '1', instanceId, sentAtMs: Date.now(), events });
    while (pack().length * 3 > 60000 && events.length > 1) queue.unshift(events.pop()!);
    let retry = 0;
    try {
        const r = await fetch('/_wiz', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'omit',
            body: pack(),
            keepalive: true,
        });
        if (r.status === 429 || r.status >= 500) {
            retry = Number(r.headers.get('retry-after') || 0) * 1000;
            throw Error('retry');
        }
        if (!r.ok) dropped += events.length;
        retries = 0;
        if (dropped && r.ok) {
            record({ name: 'telemetry.dropped', total: dropped });
            dropped = 0;
        }
    } catch {
        queue.unshift(...events);
        wait = Date.now() + Math.max(retry, Math.min(60000, 2000 * 2 ** retries++ * (1 + Math.random())));
    } finally {
        pending = false;
    }
}
export function generated(plates: Generated[]) {
    const operationId = uuid();
    for (const attributes of plates) record({ name: 'project.generated', attributes, operationId });
    void send();
}
export function failed(errorCode: string) {
    record({ name: 'project.failed', errorCode });
    void send();
}
export function clientError(errorCode: string) {
    record({ name: 'client.error', errorCode });
}
export function track() {
    let left = false;
    function enter() {
        left = false;
        start = Date.now();
        maxScroll = 0;
        view = uuid();
        record({ name: 'page.view' });
    }
    function leave(reason: 'hidden' | 'pagehide') {
        if (!left) {
            record({ name: 'page.leave', reason, visibleMs: Math.max(0, Date.now() - start), scroll: maxScroll });
            left = true;
        }
        void send();
    }
    enter();
    addEventListener('pagehide', () => leave('pagehide'));
    addEventListener('pageshow', (e) => {
        if (e.persisted && left) enter();
    });
    addEventListener(
        'scroll',
        () => {
            maxScroll = Math.max(
                maxScroll,
                Math.min(100, Math.round(((scrollY + innerHeight) * 100) / document.documentElement.scrollHeight)),
            );
        },
        { passive: true },
    );
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) leave('hidden');
        else if (left) enter();
    });
    document.addEventListener(
        'click',
        (e) => {
            const action = (e.target as Element).closest<HTMLElement>('[data-wiz-name]')?.dataset.wizName;
            if (action) record({ name: 'ui.click', action });
        },
        true,
    );
    document.addEventListener(
        'change',
        (e) => {
            const input = e.target as HTMLInputElement;
            const action = input.dataset.wizName;
            if (action) record({ name: 'ui.change', action, filled: !!input.value });
        },
        true,
    );
    addEventListener('error', () => clientError('javascript'));
    addEventListener('unhandledrejection', () => clientError('unhandled'));
    setInterval(() => void send(), 2200);
}
