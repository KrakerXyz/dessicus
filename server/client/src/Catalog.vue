<template>
    <dialog
        ref="modal"
        aria-label="Bambu Lab catalog"
        @click.self="close"
        @close="$emit('dismiss')"
    >
        <div class="modal-inner">
            <div class="modal-heading">
                <div>
                    <h2>Bambu Lab filaments</h2>
                    <p>{{ catalog.length }} colors · {{ materials.length }} material presets</p>
                </div>
                <button
                    class="icon"
                    data-wiz-name="catalog_close"
                    aria-label="Close library"
                    @click="close"
                >
                    <X />
                </button>
            </div>
            <div class="filters">
                <label class="search">
                    <Search :size="18" />
                    <input
                        v-model="term"
                        data-wiz-name="catalog_search"
                        placeholder="Search color, material or item number"
                        aria-label="Search filaments"
                        autofocus
                    />
                </label>
                <select v-model="material" aria-label="Filter by material" data-wiz-name="catalog_filter">
                    <option value="">All materials</option>
                    <option v-for="type in materials" :key="type">{{ type }}</option>
                </select>
            </div>
            <div class="results">
                <button
                    v-for="item in filtered"
                    :key="item.code"
                    data-wiz-name="catalog_select"
                    :class="{ chosen: chosen === item.code }"
                    @click="pick(item.code)"
                >
                    <span
                        v-if="item.colors.length"
                        class="library-chip"
                        :style="{
                            background:
                                item.colors.length === 1
                                    ? item.colors[0]
                                    : 'linear-gradient(125deg,' + item.colors.join(',') + ')',
                        }"
                    ></span>
                    <Palette v-else :size="28" />
                    <span class="library-label">
                        <strong>{{ item.name || item.material }}</strong>
                        <small v-if="item.name">{{ item.material }} · {{ item.code }}</small>
                        <small v-else>Preset only · Choose your own color and name</small>
                    </span>
                    <Check v-if="chosen === item.code" :size="17" />
                </button>
                <p v-if="!filtered.length" class="nothing">
                    No matches. Try a shorter search or enter a custom name in the editor.
                </p>
            </div>
            <div class="modal-foot">
                <span>{{ filtered.length }} matches</span>
                <button
                    class="secondary"
                    data-wiz-name="catalog_custom"
                    @click="
                        $emit('custom');
                        close();
                    "
                >
                    <Type />
                    Custom plaque
                </button>
            </div>
        </div>
    </dialog>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Search, X, Type, Check, Palette } from '@lucide/vue';
import { catalog, libraryChoices } from '../../../core/src/model';
defineProps<{ chosen?: string }>();
const emit = defineEmits<{ pick: [code: string], dismiss: [], custom: [] }>();
const term = ref(''),
    material = ref(''),
    modal = ref<HTMLDialogElement>();
const materials = [...new Set(libraryChoices.map((i) => i.material))].sort();
function searchTags(item: (typeof libraryChoices)[number]) {
    const nylon = /^(PA|PPA)/.test(item.material) ? 'nylon polyamide' : '';
    const multi = item.colors.length > 1 ? 'multi multicolor multi-color two color dual colour' : '';
    return [item.name, item.material, item.code, ...item.colors, nylon, multi].join(' ').toLowerCase();
}
const filtered = computed(() =>
    libraryChoices.filter(
        (i) =>
            (!material.value || material.value === i.material) &&
            term.value
                .toLowerCase()
                .trim()
                .split(/\s+/)
                .every((q) => searchTags(i).includes(q)),
    ),
);
function close() {
    modal.value?.close();
}
function pick(code: string) {
    emit('pick', code);
    close();
}
onMounted(() => modal.value?.showModal());
</script>
