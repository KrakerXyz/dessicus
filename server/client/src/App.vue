<template>
    <header class="nav">
        <div class="wrap nav-inner">
            <a href="/" class="brand" data-wiz-name="home">
                <img
                    src="/icon.svg"
                    alt=""
                    width="36"
                    height="36"
                />
                Dessicus
            </a>
            <nav>
                <a
                    :href="repo + '/issues/new'"
                    data-wiz-name="feedback"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Feedback (opens in a new tab)"
                    title="Report an issue or share a suggestion"
                >
                    <MessageSquare />
                    Feedback
                </a>
                <a
                    :href="repo"
                    data-wiz-name="github"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub repository (opens in a new tab)"
                >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <path
                            d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.79-.25.79-.56v-2.15c-3.24.7-3.93-1.36-3.93-1.36-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.78 2.72 1.27 3.39.97.1-.75.41-1.27.74-1.56-2.58-.29-5.31-1.3-5.31-5.75 0-1.27.46-2.31 1.2-3.13-.12-.3-.52-1.5.12-3.1 0 0 .98-.3 3.19 1.2A11 11 0 0 1 12 6.25c.99 0 1.98.13 2.92.4 2.22-1.5 3.19-1.2 3.19-1.2.64 1.6.24 2.8.12 3.1a4.5 4.5 0 0 1 1.2 3.13c0 4.46-2.73 5.45-5.32 5.74.42.36.79 1.07.79 2.16v3.16c0 .31.2.67.8.56A11.6 11.6 0 0 0 12 .7"
                        />
                    </svg>
                    <span>GitHub</span>
                </a>
                <a
                    class="coffee"
                    href="https://buymeacoffee.com/9light"
                    data-wiz-name="coffee"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Buy me a coffee (opens in a new tab)"
                >
                    <Coffee />
                    Buy me a coffee
                </a>
            </nav>
        </div>
    </header>
    <main class="wrap">
        <div class="intro">
            <div>
                <h1>Dessicus Maximus Plate Studio</h1>
                <p>Design filament plaques and matching storage boxes for 3D printing.</p>
            </div>
            <div class="design-modes" role="group" aria-label="Design">
                <button
                    type="button"
                    data-wiz-name="design_plaques"
                    :aria-pressed="!isBox"
                    @click="state.plaques.length ? choose(state.lastPlaque) : openCatalog(true)"
                >
                    <Palette />
                    {{ state.plaques.length ? 'Plaques' : 'Add plaque' }}
                </button>
                <button
                    type="button"
                    data-wiz-name="add_box"
                    :aria-pressed="isBox"
                    @click="addBox"
                >
                    <Box />
                    {{ state.storage ? 'Storage box' : 'Add storage box' }}
                </button>
            </div>
        </div>
        <div class="workspace">
            <div class="design">
                <Preview
                    :model="model"
                    :busy="busy"
                    :box="isBox"
                    :caption="caption"
                    :error="previewError"
                />
                <section class="card queue" aria-label="Build plates">
                    <div class="section-head">
                        <h2>
                            <Layers3 />
                            Build plates
                            <span class="count">{{ total }}</span>
                        </h2>
                        <div class="add-actions">
                            <button
                                class="purple"
                                data-wiz-name="add_plaque"
                                :disabled="state.plaques.length >= maxPlates"
                                @click="openCatalog(true)"
                            >
                                <Plus />
                                Add plaque
                            </button>
                        </div>
                    </div>
                    <div class="rows">
                        <div
                            v-for="(p, i) in state.plaques"
                            :key="i"
                            :class="['row', { selected: i === state.selected }]"
                        >
                            <button
                                class="pick"
                                data-wiz-name="select_plaque"
                                :aria-pressed="i === state.selected"
                                @click="choose(i)"
                            >
                                <span class="idx">{{ number(i) }}</span>
                                <span class="mini" :style="{ '--chip': p.color, color: inkColor(p) }">
                                    <span v-if="settings.dual">Aa</span>
                                </span>
                                <span class="row-name">
                                    <strong>{{ p.name || 'Untitled plaque' }}</strong>
                                    <small>{{ [p.material, p.code].filter(Boolean).join(' · ') || 'Custom' }}</small>
                                </span>
                            </button>
                            <button
                                class="icon"
                                data-wiz-name="duplicate"
                                title="Duplicate plaque"
                                :aria-label="'Duplicate plaque ' + (i + 1)"
                                :disabled="state.plaques.length >= maxPlates"
                                @click="add(p)"
                            >
                                <Copy />
                            </button>
                            <button
                                class="icon delete"
                                data-wiz-name="delete_plaque"
                                :aria-label="'Remove plaque ' + (i + 1)"
                                title="Remove plaque"
                                :disabled="total === 1"
                                @click="remove(i)"
                            >
                                <Trash2 />
                            </button>
                        </div>
                        <div v-if="state.storage" :class="['row', { selected: isBox }]">
                            <button
                                class="pick"
                                data-wiz-name="select_box"
                                :aria-pressed="isBox"
                                @click="choose(state.plaques.length)"
                            >
                                <span class="idx">{{ number(state.plaques.length) }}</span>
                                <span class="mini bin" :style="{ '--chip': state.boxColor }"><Box /></span>
                                <span class="row-name">
                                    <strong>Storage box</strong>
                                    <small>
                                        {{ state.slots }} {{ state.slots === 1 ? 'slot' : 'slots' }} ·
                                        {{ boxThickness }} mm plaques
                                    </small>
                                </span>
                            </button>
                            <button
                                class="icon delete"
                                data-wiz-name="delete_box"
                                title="Remove box"
                                aria-label="Remove box"
                                :disabled="total === 1"
                                @click="remove(state.plaques.length)"
                            >
                                <Trash2 />
                            </button>
                        </div>
                    </div>
                    <p class="subtle">
                        {{
                            state.plaques.length >= maxPlates
                                ? 'Plaque limit reached for this file.'
                                : 'Each item gets its own plate in a single 3MF.'
                        }}
                    </p>
                    <div v-if="error" class="error" role="alert">
                        {{ error }}
                    </div>
                    <div class="export">
                        <button
                            class="primary"
                            data-wiz-name="download"
                            :disabled="saving || !total"
                            @click="download"
                        >
                            <LoaderCircle v-if="saving" class="spin" />
                            <Download v-else />
                            {{ saving ? 'Building…' : 'Download 3MF' }}
                            <span>{{ total }} {{ total === 1 ? 'plate' : 'plates' }}</span>
                        </button>
                        <button class="disclosure" data-wiz-name="privacy" @click="privacy?.showModal()">
                            <Info />
                            {{
                                state.plaques.length
                                    ? 'Downloads log plaque text and print settings.'
                                    : 'Downloads log box dimensions and settings.'
                            }}
                        </button>
                    </div>
                </section>
                <PrinterSetup :settings="settings" :box="isBox" @change="style" />
                <div class="print-note">
                    <Info />
                    <div>
                        <strong>Before printing</strong>
                        <p>
                            Open the 3MF as a project in Bambu Studio. Check your printer, nozzles and build plate, then
                            replace the PLA presets with your actual filaments before slicing.
                        </p>
                        <p v-if="!isBox && settings.down">
                            Face-down printing uses support under the tapered posts.
                        </p>
                        <p v-if="!isBox && settings.fuzzy">
                            Fuzzy skin textures the outer edges of the plaque only. The posts and flat lettering stay
                            smooth.
                        </p>
                    </div>
                </div>
            </div>
            <aside>
                <section v-if="current" class="card edit">
                    <div class="section-head">
                        <h2>
                            <Palette />
                            Plaque {{ number(state.selected) }}
                        </h2>
                        <button class="library-button" data-wiz-name="browse" @click="openCatalog(false)">
                            <SwatchBook />
                            Filament library
                            <ChevronRight />
                        </button>
                    </div>
                    <div class="fields">
                        <label class="wide">
                            <span>Color name</span>
                            <input
                                ref="nameInput"
                                v-model="current.name"
                                data-wiz-name="color_name"
                                maxlength="40"
                                @blur="current.name = current.name.trim()"
                            />
                        </label>
                        <label class="color-control">
                            <span>Color</span>
                            <span class="color-wrap">
                                <input
                                    type="color"
                                    :value="current.color"
                                    data-wiz-name="color"
                                    aria-label="Plaque color"
                                    @input="changeColor(value($event))"
                                />
                                <ChevronDown />
                            </span>
                        </label>
                    </div>
                    <div class="fields equal">
                        <label>
                            <span>Material</span>
                            <input
                                v-model="current.material"
                                maxlength="28"
                                data-wiz-name="material"
                                @blur="current.material = current.material.trim()"
                            />
                        </label>
                        <label>
                            <span>
                                Item number
                                <small class="optional">(optional)</small>
                            </span>
                            <input
                                v-model="current.code"
                                maxlength="16"
                                data-wiz-name="item"
                                @blur="current.code = current.code.trim()"
                            />
                        </label>
                    </div>
                    <div class="control" v-if="settings.dual">
                        <div class="label">
                            Letter color
                            <span class="hint">{{ current.ink === 'auto' ? 'Auto contrast' : '' }}</span>
                        </div>
                        <div class="segments">
                            <button
                                v-for="option in inks"
                                :key="option"
                                :aria-pressed="current.ink === option"
                                :data-wiz-name="'ink_' + option"
                                @click="current.ink = option"
                            >
                                <span :class="'dot ' + option"></span>
                                {{ title(option) }}
                            </button>
                        </div>
                    </div>
                </section>
                <section v-else class="card edit">
                    <div class="section-head">
                        <h2>
                            <PackageOpen />
                            Storage box
                        </h2>
                        <span class="count">Plate {{ number(state.selected) }}</span>
                    </div>
                    <div class="fields">
                        <label class="wide">
                            <span>Number of slots</span>
                            <input
                                type="number"
                                min="1"
                                :max="max"
                                :value="state.slots"
                                data-wiz-name="slots"
                                @change="setSlots(Number(value($event)))"
                            />
                        </label>
                        <label class="color-control">
                            <span>Color</span>
                            <span class="color-wrap">
                                <input
                                    type="color"
                                    :value="state.boxColor"
                                    data-wiz-name="box_color"
                                    aria-label="Box color"
                                    @input="changeColor(value($event))"
                                />
                                <ChevronDown />
                            </span>
                        </label>
                    </div>
                    <div class="segments slot-choices">
                        <button
                            v-for="n in [8, 12, 16, 24]"
                            :key="n"
                            data-wiz-name="slot_preset"
                            :aria-pressed="state.slots === n"
                            @click="setSlots(n)"
                        >
                            {{ n }}
                        </button>
                    </div>
                    <p class="subtle">
                        Choose a preset or enter any number from 1 to {{ max }}.
                    </p>
                    <div class="fields">
                        <label class="wide">
                            <span>Plaque thickness</span>
                            <select
                                data-wiz-name="box_thickness"
                                :value="boxThickness"
                                @change="setBoxThickness(Number(value($event)) as Settings['thickness'])"
                            >
                                <option v-if="!state.plaques.length || !raised(settings)" :value="2.6">2.60 mm</option>
                                <option :value="3.175">3.175 mm · ⅛″</option>
                                <option :value="3.32">3.32 mm</option>
                            </select>
                        </label>
                    </div>
                    <p class="subtle">
                        {{
                            state.plaques.length
                                ? 'Changing this also updates every plaque in this file.'
                                : 'Match this to the finished thickness of your plaques.'
                        }}
                    </p>
                    <div class="box-fit">
                        <div>
                            <span>Slot width</span>
                            <strong>{{ slotWidth(boxThickness) }} mm</strong>
                        </div>
                        <div>
                            <span>Clearance per side</span>
                            <strong>{{ sideClearance }} mm</strong>
                        </div>
                        <div>
                            <span>Box length</span>
                            <strong>{{ boxLength(boxThickness, state.slots).toFixed(1) }} mm</strong>
                        </div>
                    </div>
                </section>
                <section v-if="!isBox" class="card styles">
                    <div class="section-head">
                        <h2>
                            <SlidersHorizontal />
                            Plaque print settings
                        </h2>
                        <span class="scope">All plaques</span>
                    </div>
                    <div class="control">
                        <div class="label">
                            Color mode
                        </div>
                        <div class="segments">
                            <button
                                :aria-pressed="!settings.dual"
                                data-wiz-name="single"
                                @click="style({ dual: false })"
                            >
                                <span class="single-mode"></span>
                                Single color
                            </button>
                            <button :aria-pressed="settings.dual" data-wiz-name="dual" @click="style({ dual: true })">
                                <span class="dual-mode"></span>
                                Dual color
                            </button>
                        </div>
                    </div>
                    <div class="control">
                        <div class="label">
                            Lettering
                        </div>
                        <div class="segments">
                            <button
                                v-for="k in styles"
                                :key="k"
                                :aria-pressed="settings.letters === k"
                                :data-wiz-name="'letters_' + k"
                                :disabled="k === 'inlay' && !settings.dual"
                                :title="k === 'inlay' && !settings.dual ? 'Inlay needs dual color' : undefined"
                                @click="style({ letters: k })"
                            >
                                <span :class="['profile', k]"></span>
                                {{ title(k) }}
                            </button>
                        </div>
                    </div>
                    <div v-if="settings.letters === 'inlay'" class="control">
                        <div class="label">
                            Print orientation
                        </div>
                        <div class="segments">
                            <button
                                data-wiz-name="face_up"
                                :aria-pressed="!settings.down"
                                @click="style({ down: false })"
                            >
                                Face up
                            </button>
                            <button
                                data-wiz-name="face_down"
                                :aria-pressed="settings.down"
                                @click="style({ down: true })"
                            >
                                Face down
                            </button>
                        </div>
                        <p v-if="settings.down" class="subtle">
                            Uses support under the posts.
                        </p>
                    </div>
                    <div class="fields equal">
                        <FontPicker :selected="settings.font" @change="style({ font: $event })" />
                        <label>
                            <span>Layout</span>
                            <select
                                data-wiz-name="layout"
                                :value="settings.layout"
                                @change="style({ layout: value($event) as Settings['layout'] })"
                            >
                                <option value="classic">Classic</option>
                                <option value="centered">Centered</option>
                                <option value="stacked">Stacked</option>
                            </select>
                        </label>
                    </div>
                    <div class="fields equal">
                        <label>
                            <span>Border</span>
                            <select
                                data-wiz-name="border"
                                :value="settings.border"
                                @change="style({ border: value($event) as Settings['border'] })"
                            >
                                <option value="none">None</option>
                                <template v-if="settings.letters === 'raised'">
                                    <option value="raised">Raised · base</option>
                                    <option v-if="settings.dual" value="contrast">Raised · contrast</option>
                                </template>
                                <option v-else-if="settings.letters === 'inlay'" value="inlay">Inlay · contrast</option>
                                <option v-else value="recessed">
                                    {{ settings.dual ? 'Recessed · contrast' : 'Recessed' }}
                                </option>
                            </select>
                        </label>
                        <label>
                            <span>Finished thickness</span>
                            <select
                                data-wiz-name="thickness"
                                :value="settings.thickness"
                                @change="style({ thickness: Number(value($event)) as Settings['thickness'] })"
                            >
                                <option v-if="!raised(settings)" :value="2.6">2.60 mm</option>
                                <option :value="3.175">3.175 mm · ⅛″</option>
                                <option :value="3.32">3.32 mm</option>
                            </select>
                        </label>
                    </div>
                    <div class="toggle-row">
                        <div>
                            <strong>Fuzzy skin</strong>
                            <small>Plaque edges only</small>
                        </div>
                        <button
                            class="switch"
                            role="switch"
                            aria-label="Fuzzy skin"
                            :aria-checked="settings.fuzzy"
                            data-wiz-name="fuzzy"
                            @click="style({ fuzzy: !settings.fuzzy })"
                        >
                            <span />
                        </button>
                    </div>
                </section>
            </aside>
        </div>
        <footer>
            <span>
                Have an idea or found an issue?
                <a
                    :href="repo + '/issues/new'"
                    data-wiz-name="issues"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open a GitHub issue (opens in a new tab)"
                >
                    Open a GitHub issue
                    <ArrowUpRight />
                </a>
            </span>
            <button data-wiz-name="privacy_footer" @click="privacy?.showModal()">
                Privacy
            </button>
        </footer>
    </main>
    <Catalog
        v-if="library"
        :chosen="adding ? undefined : current?.code"
        @dismiss="library = false"
        @pick="pick"
        @custom="custom"
    />
    <dialog ref="privacy" class="privacy" aria-label="Privacy">
        <div>
            <h2>What gets saved</h2>
            <p>
                Your last project and settings are saved in this browser. Geometry and 3MF files are created on your
                device.
            </p>
            <p>
                When you download, we log the exact plaque text, including custom entries, colors, print settings and
                slot count. Please keep personal or sensitive details off your plaques.
            </p>
            <p>
                For reliability, we also log page visits, named actions, errors, browser information, IP address and
                anonymous session identifiers. Draft text and search terms stay local. Logs are retained for up to 180
                days.
            </p>
            <button class="primary" data-wiz-name="privacy_close" @click="privacy?.close()">
                Got it
            </button>
        </div>
    </dialog>
    <div v-if="note" role="status" class="toast">
        {{ note }}
    </div>
</template>
<script setup lang="ts">
import { computed, ref, nextTick } from 'vue';
import {
    ArrowUpRight,
    Coffee,
    MessageSquare,
    Download,
    Info,
    Layers3,
    Plus,
    Copy,
    Trash2,
    PackageOpen,
    Box,
    Palette,
    SwatchBook,
    ChevronRight,
    ChevronDown,
    SlidersHorizontal,
    LoaderCircle,
} from '@lucide/vue';
import { fromStock, inkColor, maxPlates, raised, type Settings } from '../../../core/src/model';
import { length as boxLength, sideClearance, slotWidth } from './box';
import Preview from './Preview.vue';
import Catalog from './Catalog.vue';
import PrinterSetup from './PrinterSetup.vue';
import FontPicker from './FontPicker.vue';
import { useStudio } from './useStudio';
const {
    state,
    current,
    settings,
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
} = useStudio();
const library = ref(false),
    adding = ref(false),
    privacy = ref<HTMLDialogElement>(),
    nameInput = ref<HTMLInputElement>();
const repo = 'https://github.com/KrakerXyz/dessicus';
const styles = ['raised', 'recessed', 'inlay'] as const,
    inks = ['auto', 'black', 'white'] as const;
const caption = computed(() =>
    isBox.value
        ? '57.65 × ' + boxLength(boxThickness.value, state.value.slots).toFixed(1) + ' × 25.4 mm'
        : '64 × 22 × ' + settings.value.thickness + ' mm',
);
function title(k: string) {
    return k[0].toUpperCase() + k.slice(1);
}
function value(e: Event) {
    return (e.target as HTMLInputElement).value;
}
function number(i: number) {
    return String(i + 1).padStart(2, '0');
}
function openCatalog(create: boolean) {
    adding.value = create;
    library.value = true;
}
function pick(code: string) {
    if (adding.value) add(fromStock(code));
    else setFilament(code);
}
function custom() {
    const blank = { name: '', material: '', code: '', color: '#7061CF', ink: 'auto' as const };
    if (adding.value) add(blank);
    else if (current.value) Object.assign(current.value, blank);
    void nextTick(() => nameInput.value?.focus());
}
</script>
