import { standardLayer, processNozzle } from '../../../core/src/printers';
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import {
    catalog,
    defaults,
    fromStock,
    inkColor,
    maxPlates,
    normalize,
    type Model,
    type Plaque,
    type Settings,
} from '../../../core/src/model';
import { clientError, failed, generated, type Generated } from './wiz';
import { maxSlots } from './box';
const key = 'dessicus:studio:v1';
const messages: Record<string, string> = {
    long: 'This text would be too small to print. Shorten it or try Barlow Condensed.',
    unsupported: 'This font does not contain one of the characters. Try a different font or edit the label.',
    empty: 'Enter a color name or title to preview your plaque.',
    box: 'Check the number of slots in the storage box.',
    colors: 'Choose fewer colors for this project.',
    invalid: 'Check the lettering and try again.',
};
function restore() {
    try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (saved && typeof saved === 'object') {
            const s = normalize(saved.options || {});
            const plaques: Plaque[] = Array.isArray(saved.plaques)
                ? saved.plaques
                    .filter(
                        (p: Plaque) =>
                            p &&
                              typeof p.name === 'string' &&
                              p.name.length <= 40 &&
                              typeof p.material === 'string' &&
                              p.material.length <= 28 &&
                              typeof p.code === 'string' &&
                              p.code.length <= 16 &&
                              /^#[0-9a-f]{6}$/i.test(p.color) &&
                              ['auto', 'black', 'white'].includes(p.ink),
                    )
                    .slice(0, maxPlates)
                : [];
            const storage = !!saved.storage;
            const boxThickness: Settings['thickness'] =
                !plaques.length && [2.6, 3.175, 3.32].includes(saved.boxThickness) ? saved.boxThickness : s.thickness;
            if (plaques.length || storage) {
                const selected = Math.min(
                    Math.max(Number.isInteger(saved.selected) ? saved.selected : 0, 0),
                    plaques.length - (storage ? 0 : 1),
                );
                const lastPlaque =
                    selected < plaques.length
                        ? selected
                        : Math.min(
                            Math.max(Number.isInteger(saved.lastPlaque) ? saved.lastPlaque : 0, 0),
                            Math.max(0, plaques.length - 1),
                        );
                return {
                    options: plaques.length ? s : normalize({ ...s, letterNozzle: s.nozzle }),
                    plaques,
                    storage,
                    slots: Number.isInteger(saved.slots)
                        ? Math.max(1, Math.min(saved.slots, maxSlots(boxThickness)))
                        : 8,
                    boxColor: /^#[a-f0-9]{6}$/i.test(saved.boxColor) ? String(saved.boxColor) : '#7768E4',
                    selected,
                    boxThickness,
                    lastPlaque,
                };
            }
        }
    } catch {
        clientError('storage_read');
    }
    return {
        options: { ...defaults },
        plaques: [fromStock('10301')],
        storage: false,
        slots: 8,
        boxColor: '#7666E6',
        selected: 0,
        lastPlaque: 0,
        boxThickness: defaults.thickness,
    };
}
export function useStudio() {
    const state = ref(restore()),
        note = ref(''),
        error = ref(''),
        previewError = ref(''),
        busy = ref(false),
        saving = ref(false);
    const model = shallowRef<Model>();
    const settings = computed(() => state.value.options);
    const current = computed(() => state.value.plaques[state.value.selected] as Plaque | undefined);
    const isBox = computed(() => !current.value && state.value.storage);
    const total = computed(() => state.value.plaques.length + Number(state.value.storage));
    const boxThickness = computed(() =>
        state.value.plaques.length ? settings.value.thickness : state.value.boxThickness,
    );
    const max = computed(() => maxSlots(boxThickness.value));
    const worker = new Worker(new URL('./generator.worker.ts', import.meta.url), { type: 'module' });
    let revision = 0,
        timer = 0,
        toast = 0;
    let report: Generated[] = [];
    function saveLocal() {
        try {
            localStorage.setItem(key, JSON.stringify(state.value));
        } catch {
            clientError('storage_write');
            note.value = 'Your browser could not remember these settings.';
        }
    }
    function notify(text: string) {
        note.value = text;
        clearTimeout(toast);
        toast = window.setTimeout(() => {
            note.value = '';
        }, 4500);
    }
    function style(change: Partial<Settings>) {
        const next = { ...settings.value, ...change };
        if (change.nozzle && change.nozzle !== settings.value.nozzle) {
            if (settings.value.letterNozzle === settings.value.nozzle) next.letterNozzle = change.nozzle;
        }
        if (change.dual && !settings.value.dual && next.border === 'raised') next.border = 'contrast';
        const normalized = normalize(next);
        if (processNozzle(normalized) !== processNozzle(settings.value)) {
            normalized.layer = standardLayer(processNozzle(normalized));
        }
        state.value.options = normalized;
        clampBox();
    }
    function setBoxThickness(thickness: Settings['thickness']) {
        if (state.value.plaques.length) {
            style({ thickness });
            return;
        }
        state.value.boxThickness = thickness;
        clampBox();
    }
    function clampBox() {
        if (state.value.slots > max.value) {
            state.value.slots = max.value;
            notify('Slot count reduced to fit a 256 mm bed.');
        }
    }
    function choose(index: number) {
        if (index < state.value.plaques.length) {
            state.value.lastPlaque = index;
        }
        state.value.selected = index;
        error.value = '';
    }
    function setSlots(n: number) {
        state.value.slots = Math.max(1, Math.min(max.value, Math.round(n) || 1));
    }
    function addBox() {
        state.value.storage = true;
        choose(state.value.plaques.length);
    }
    function add(p: Plaque) {
        if (state.value.plaques.length >= maxPlates) return;
        if (!state.value.plaques.length) {
            style({ thickness: boxThickness.value });
            if (boxThickness.value !== settings.value.thickness) {
                notify('Raised lettering needs a 3.175 mm plaque. The box will match.');
            }
        }
        state.value.plaques.push({ ...p });
        clampBox();
        choose(state.value.plaques.length - 1);
    }
    function remove(index: number) {
        if (total.value <= 1) return;
        const project = state.value;
        if (index >= project.plaques.length) {
            project.storage = false;
            choose(project.lastPlaque);
            return;
        }
        const wasBox = isBox.value;
        project.boxThickness = boxThickness.value;
        project.plaques.splice(index, 1);
        if (!project.plaques.length) style({ letterNozzle: settings.value.nozzle });
        project.lastPlaque = Math.max(
            0,
            Math.min(project.lastPlaque - Number(index < project.lastPlaque), project.plaques.length - 1),
        );
        choose(wasBox || !project.plaques.length ? project.plaques.length : project.lastPlaque);
    }
    function changeColor(value: string) {
        if (current.value) current.value.color = value;
        else state.value.boxColor = value;
    }
    function setFilament(code: string) {
        if (current.value) Object.assign(current.value, fromStock(code), { ink: current.value.ink });
    }
    function clean(p: Plaque) {
        return { ...p, name: p.name.trim(), material: p.material.trim(), code: p.code.trim() };
    }
    function request(kind: 'preview' | 'download') {
        const s = { ...settings.value },
            down = kind === 'download';
        const entries = down ? state.value.plaques.map(clean) : current.value ? [clean(current.value)] : [];
        const slots = (down ? state.value.storage : isBox.value) ? state.value.slots : 0;
        const boxColor = state.value.boxColor;
        if (down) {
            report = entries.map((p, i) => ({
                ...s,
                ...{
                    number: i + 1,
                    plates: total.value,
                    kind: 'plaque' as const,
                    slots: 0,
                    name: p.name,
                    material: p.material,
                    code: p.code,
                    color: p.color,
                    letterColor: s.dual ? inkColor(p) : undefined,
                },
            }));
            if (slots)
                report.push({
                    ...s,
                    number: total.value,
                    plates: total.value,
                    kind: 'storage',
                    letterNozzle: s.nozzle,
                    thickness: boxThickness.value,
                    slots,
                    name: '',
                    material: '',
                    code: '',
                    color: boxColor,
                    dual: false,
                    down: false,
                    letters: 'recessed',
                    border: 'none',
                    fuzzy: false,
                });
        }
        worker.postMessage({
            kind,
            id: revision,
            settings: s,
            plaques: entries,
            slots,
            boxColor,
            boxThickness: boxThickness.value,
        });
    }
    function download() {
        if (saving.value) return;
        error.value = '';
        saving.value = true;
        request('download');
    }
    worker.onmessage = ({ data }) => {
        const exporting = data.kind === 'download';
        if (!exporting && data.id !== revision) return;
        if (exporting) saving.value = false;
        else busy.value = false;
        if (data.error) {
            const reason = Object.hasOwn(messages, data.error) ? data.error : 'mesh';
            const msg = messages[reason] || 'The model could not be built. Adjust the design and try again.';
            if (exporting) {
                choose(data.index);
                error.value = 'Plate ' + (data.index + 1) + ': ' + msg;
                failed(reason);
            } else {
                model.value = undefined;
                previewError.value = msg;
                clientError('preview_' + reason);
            }
            return;
        }
        if (!exporting) {
            model.value = data.model;
            previewError.value = '';
            return;
        }
        try {
            const link = document.createElement('a');
            const url = URL.createObjectURL(new Blob([data.bytes], { type: 'model/3mf' }));
            link.href = url;
            link.download = 'Dessicus-' + report.length + '-plate' + (report.length === 1 ? '' : 's') + '.3mf';
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 30000);
            generated(report);
            notify('3MF ready · ' + report.length + ' plate' + (report.length === 1 ? '' : 's'));
        } catch {
            error.value = 'Download failed. Check your browser permissions.';
            failed('download');
        }
    };
    worker.onerror = () => {
        error.value = 'Could not load the 3D engine. Reload to try again.';
        busy.value = false;
        saving.value = false;
        failed('worker');
    };
    watch(
        state,
        () => {
            saveLocal();
            revision++;
            busy.value = true;
            error.value = '';
            clearTimeout(timer);
            timer = window.setTimeout(() => request('preview'), 155);
        },
        { deep: true, immediate: true },
    );
    onUnmounted(() => {
        worker.terminate();
        clearTimeout(timer);
        clearTimeout(toast);
    });
    return {
        state,
        settings,
        current,
        total,
        isBox,
        boxThickness,
        setBoxThickness,
        model,
        error,
        note,
        previewError,
        busy,
        saving,
        max,
        style,
        choose,
        addBox,
        add,
        remove,
        setSlots,
        changeColor,
        setFilament,
        download,
        catalog,
    };
}
