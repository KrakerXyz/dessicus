<template>
    <div
        ref="root"
        class="font-picker"
        @focusout="blur"
        @keydown.esc.stop="close(true)"
    >
        <span id="font-label" class="label">Font</span>
        <button
            type="button"
            ref="trigger"
            id="font-button"
            class="picker-trigger"
            data-wiz-name="font"
            aria-haspopup="listbox"
            aria-controls="font-options"
            :aria-expanded="open"
            aria-labelledby="font-label font-button"
            @click="toggle"
            @keydown.down.prevent="show"
            @keydown.up.prevent="show"
        >
            <span class="sample" :style="face(selected)">{{ fonts[selected].name }}</span>
            <ChevronDown />
        </button>
        <div
            v-if="open"
            ref="options"
            class="font-list"
            :class="{ above }"
            id="font-options"
            role="listbox"
            aria-labelledby="font-label"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.home.prevent="focusAt(0)"
            @keydown.end.prevent="focusAt(fontIds.length - 1)"
        >
            <button
                v-for="id in fontIds"
                :key="id"
                role="option"
                type="button"
                :aria-selected="selected === id"
                :tabindex="id === active ? 0 : -1"
                :data-wiz-name="'font_' + id"
                @click="pick(id)"
            >
                <span class="sample" :style="face(id)">{{ fonts[id].name }}</span>
                <span class="font-kind">{{ kinds[id] }}</span>
                <Check v-if="id === selected" />
            </button>
        </div>
    </div>
</template>
<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { ChevronDown, Check } from '@lucide/vue';
import { fontIds, fonts, type FontId } from '../../../core/src/fonts';
import { fontUrls } from './fontFiles';
import { clientError } from './wiz';
const { selected } = defineProps<{ selected: FontId }>();
const emit = defineEmits<{ change: [value: FontId] }>();
const kinds: Record<FontId, string> = {
    grotesk: 'Sans',
    mono: 'Mono',
    condensed: 'Narrow',
    bungee: 'Block',
    lobster: 'Script',
    fredoka: 'Rounded',
    bree: 'Serif',
    stencil: 'Stencil',
};
const root = ref<HTMLElement>(),
    trigger = ref<HTMLButtonElement>(),
    options = ref<HTMLElement>();
const open = ref(false),
    above = ref(false),
    active = ref<FontId>(selected);
const face = (id: FontId) => ({ fontFamily: 'dm-' + id + ', sans-serif' });
function focusAt(index: number) {
    active.value = fontIds[index];
    const button = options.value?.querySelectorAll('button')[index];
    button?.focus({ preventScroll: true });
    if (button && options.value) {
        const list = options.value;
        if (button.offsetTop < list.scrollTop) {
            list.scrollTop = button.offsetTop;
        }
        if (button.offsetTop + button.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = button.offsetTop + button.offsetHeight - list.clientHeight;
        }
    }
}
function move(step: number) {
    focusAt((fontIds.indexOf(active.value) + step + fontIds.length) % fontIds.length);
}
function show() {
    const pos = trigger.value?.getBoundingClientRect();
    if (!pos) {
        return;
    }
    const below = window.innerHeight - pos.bottom;
    above.value = below < 370 && pos.top > below;
    open.value = true;
    void nextTick(() => {
        if (options.value) {
            options.value.style.maxHeight = Math.max(94, Math.min(396, (above.value ? pos.top : below) - 16)) + 'px';
            focusAt(fontIds.indexOf(selected));
        }
    });
}
function close(refocus = false) {
    open.value = false;
    if (refocus) {
        trigger.value?.focus({ preventScroll: true });
    }
}
function toggle() {
    if (open.value) {
        close();
    } else {
        show();
    }
}
function pick(value: FontId) {
    emit('change', value);
    close(true);
}
function outside(e: PointerEvent) {
    if (open.value && !root.value?.contains(e.target as Node)) {
        close();
    }
}
function blur(e: FocusEvent) {
    if (e.relatedTarget instanceof Node && !root.value?.contains(e.relatedTarget)) {
        close();
    }
}
onMounted(() => {
    for (const id of fontIds) {
        const name = 'dm-' + id;
        if (!Array.from(document.fonts).some((f) => f.family === name)) {
            const file = new FontFace(name, 'url("' + fontUrls[id] + '") format("woff")');
            document.fonts.add(file);
            void file.load().catch(() => clientError('font_loading'));
        }
    }
    document.addEventListener('pointerdown', outside, true);
});
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside, true));
</script>
<style scoped>
.font-picker {
    flex: 1;
    min-width: 0;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 7px;
}
.font-picker .label {
    margin: 0;
}
.picker-trigger {
    width: 100%;
    height: 41px;
    justify-content: space-between;
    gap: 4px;
    padding: 0 10px 0 12px;
    background: #fff;
    border: 1px solid #d9dce6;
    box-shadow: 0 1px 2px #231b4505;
}
.picker-trigger[aria-expanded='true'] {
    border-color: var(--focus);
    outline: 3px solid #6754f012;
}
.picker-trigger svg {
    width: 15px;
    color: var(--muted);
}
.sample {
    font-size: 15px;
    font-weight: 400;
    font-synthesis: none;
    line-height: 1.5;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
}
.font-list {
    position: absolute;
    z-index: 5;
    left: 0;
    top: calc(100% + 6px);
    width: min(292px, calc(100vw - 76px));
    padding: 5px;
    border: 1px solid var(--line);
    border-radius: 13px;
    box-shadow:
        0 12px 33px #24195126,
        0 2px 6px #2419510d;
    background: white;
    overflow-y: auto;
    overscroll-behavior: contain;
}
.font-list.above {
    top: auto;
    bottom: 47px;
}
.font-list button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 16px;
    gap: 9px;
    text-align: left;
    width: 100%;
    padding: 0 10px;
    height: 46px;
    border-radius: 8px;
}
.font-list button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
}
.font-list button:hover {
    background: #f6f7fb;
}
.font-list button[aria-selected='true'] {
    background: var(--pale);
    color: var(--purple);
}
.font-list .sample {
    font-size: 18px;
}
.font-kind {
    font-size: 11px;
    color: var(--muted);
    font-weight: 500;
}
@media (max-width: 480px) {
    .picker-trigger {
        padding: 0 7px;
    }
    .picker-trigger .sample {
        font-size: 13px;
    }
    .font-list .sample {
        font-size: 16px;
    }
}
@media (max-width: 375px) {
    .font-picker {
        flex: 1.32;
    }
    .font-list button {
        gap: 5px;
        padding: 0 6px;
    }
    .font-list .sample {
        font-size: 15px;
    }
}
</style>
