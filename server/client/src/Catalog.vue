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
                    <p>{{ catalog.length }} colors across {{ materials.length }} materials</p>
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
                        class="library-chip"
                        :style="{
                            background:
                                item.colors.length === 1
                                    ? item.colors[0]
                                    : 'linear-gradient(125deg,' + item.colors.join(',') + ')',
                        }"
                    ></span>
                    <span class="library-label">
                        <strong>{{ item.name }}</strong>
                        <small>{{ item.material }} · {{ item.code }}</small>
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
import { Search, X, Type, Check } from '@lucide/vue';
import { catalog } from '../../../core/src/model';
defineProps<{ chosen?: string }>();
const emit = defineEmits<{ pick: [code: string], dismiss: [], custom: [] }>();
const term = ref(''),
    material = ref(''),
    modal = ref<HTMLDialogElement>();
const materials = [...new Set(catalog.map((i) => i.material))];
const filtered = computed(() =>
    catalog.filter(
        (i) =>
            (!material.value || material.value === i.material) &&
            term.value
                .toLowerCase()
                .trim()
                .split(/\s+/)
                .every((q) => [i.name, i.material, i.code, ...i.colors].join(' ').toLowerCase().includes(q)),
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
