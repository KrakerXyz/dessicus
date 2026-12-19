<template>
    <section class="card printer" aria-label="Printer and layers">
        <div class="section-head">
            <h2>
                <Printer />
                Printer &amp; layers
            </h2>
            <span class="scope">All plates</span>
        </div>
        <div class="fields equal" :class="{ box }">
            <label>
                <span>Printer profile</span>
                <select
                    data-wiz-name="printer"
                    :value="settings.printer"
                    @change="emit('change', { printer: value($event) as PrintSetup['printer'] })"
                >
                    <option v-for="id in printers" :value="id" :key="id">Bambu Lab {{ id }}</option>
                </select>
            </label>
            <label>
                <span>Primary nozzle</span>
                <select
                    data-wiz-name="nozzle"
                    :value="settings.nozzle"
                    @change="emit('change', { nozzle: Number(value($event)) as Nozzle })"
                >
                    <option v-for="n in nozzles" :value="n" :key="n">{{ n }} mm</option>
                </select>
            </label>
            <label v-if="!box">
                <span>Lettering nozzle</span>
                <select
                    data-wiz-name="letter_nozzle"
                    :disabled="!canMix"
                    :value="settings.letterNozzle"
                    aria-describedby="nozzle-hint"
                    @change="emit('change', { letterNozzle: Number(value($event)) as Nozzle })"
                >
                    <option v-for="n in nozzles" :value="n" :key="n">{{ n }} mm</option>
                </select>
            </label>
            <label class="layer">
                <span>Layer height</span>
                <select
                    data-wiz-name="layer"
                    :value="settings.layer"
                    @change="emit('change', { layer: Number(value($event)) })"
                >
                    <option v-for="p in presets" :key="p.height" :value="p.height">
                        {{ p.height.toFixed(2) }} mm · {{ p.name }}
                    </option>
                </select>
            </label>
        </div>
        <p v-if="!box" id="nozzle-hint" class="subtle">
            <template v-if="!supportsMixing(settings.printer)">
                The {{ settings.printer }} uses one diameter per print. Choose 0.2 mm for finer text. Separate lettering
                nozzles are available on H2D and H3C.
            </template>
            <template v-else-if="!settings.dual">
                Choose Dual color to assign lettering to a second nozzle.
            </template>
            <template v-else-if="settings.nozzle === settings.letterNozzle">
                Try 0.2 mm for fine lettering and a larger nozzle for the body. Contrast borders follow the lettering.
            </template>
            <template v-else>
                Lettering and any contrast border use the {{ settings.letterNozzle }} mm nozzle. Studio adjusts the
                layer height for each nozzle from its 0.4 mm mixed-mode profile.
            </template>
        </p>
        <p v-else class="subtle">
            The box uses the primary nozzle. Printer and layer changes apply to the whole project.
        </p>
    </section>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { Printer } from '@lucide/vue';
import {
    printers,
    processNozzle,
    nozzles,
    layerPresets,
    supportsMixing,
    type Nozzle,
    type PrintSetup,
} from '../../../core/src/printers';
import type { Settings } from '../../../core/src/model';
const props = defineProps<{ settings: Settings, box: boolean }>();
const emit = defineEmits<{ change: [options: Partial<PrintSetup>] }>();
const canMix = computed(() => props.settings.dual && supportsMixing(props.settings.printer));
const presets = computed(() => layerPresets(props.settings.printer, processNozzle(props.settings)));
function value(event: Event) {
    return (event.target as HTMLSelectElement).value;
}
</script>
<style scoped>
.fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
}
select:disabled {
    background-color: #f6f7fa;
    color: #666c80;
    opacity: 1;
    cursor: not-allowed;
}
.box .layer {
    grid-column: 1 / -1;
}
@media (max-width: 530px) {
    .fields label:first-child,
    .layer {
        grid-column: 1 / -1;
    }
    .box label {
        grid-column: 1 / -1;
    }
}
</style>
