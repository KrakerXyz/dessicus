<template>
    <section ref="stage" class="preview" :class="{ expanded }">
        <div class="stage-top">
            <span class="preview-tag">
                <Box :size="16" />
                3D preview
            </span>
            <span>{{ caption }}</span>
        </div>
        <div
            class="viewport"
            ref="host"
            role="img"
            aria-label="Rotatable 3D model"
            @pointerdown="grab"
            @pointermove="drag"
            @pointerup="release"
            @pointercancel="release"
            @dblclick="reset"
        ></div>
        <div v-if="error" class="preview-message" role="alert">
            {{ error }}
        </div>
        <div v-else-if="busy" class="loading">
            <LoaderCircle class="spin" :size="19" />
            Rendering
        </div>
        <div class="stage-bottom">
            <span class="drag-hint">
                <Rotate3d :size="17" />
                Drag to rotate
            </span>
            <div class="tools">
                <button
                    type="button"
                    data-wiz-name="zoom_out"
                    aria-label="Zoom out"
                    title="Zoom out"
                    @click="zoomBy(0.84)"
                >
                    <Minus />
                </button>
                <button
                    type="button"
                    data-wiz-name="zoom_in"
                    aria-label="Zoom in"
                    title="Zoom in"
                    @click="zoomBy(1.19)"
                >
                    <Plus />
                </button>
                <button
                    type="button"
                    data-wiz-name="reset_view"
                    aria-label="Reset view"
                    title="Reset to top view"
                    @click="reset"
                >
                    <RotateCcw />
                </button>
                <button
                    type="button"
                    data-wiz-name="expand"
                    aria-label="Toggle large preview"
                    title="Toggle large preview"
                    @click="expanded = !expanded"
                >
                    <Minimize2 v-if="expanded" />
                    <Maximize2 v-else />
                </button>
            </div>
        </div>
    </section>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Box, Minus, Plus, Maximize2, Minimize2, Rotate3d, RotateCcw, LoaderCircle } from '@lucide/vue';
import * as T from 'three';
import type { Model } from '../../../core/src/model';
import { clientError } from '../../../core/src/telemetry';
const props = defineProps<{ model?: Model, box: boolean, caption: string, busy: boolean, error: string }>();
const host = ref<HTMLDivElement>(),
    stage = ref<HTMLElement>(),
    expanded = ref(false);
const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-50, 50, 30, -30, 0.1, 900);
const group = new T.Group(),
    pivot = new T.Group();
scene.add(pivot);
pivot.add(group);
camera.position.z = 450;
const sun = new T.DirectionalLight(0xfff9f1, 2.18);
sun.position.set(-88, 114, 165);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.025;
sun.shadow.bias = -0.00001;
const rim = new T.DirectionalLight(0xcfdfff, 1.12);
rim.position.set(25, 18, -35);
scene.add(new T.HemisphereLight(0xfdfbff, 0x898ba7, 1.68), sun, rim);
let scale = 1,
    dragging = false,
    lx = 0,
    ly = 0;
let renderer: T.WebGLRenderer | undefined, observer: ResizeObserver | undefined, canvas: HTMLCanvasElement | undefined;
function grab(e: PointerEvent) {
    dragging = true;
    lx = e.clientX;
    ly = e.clientY;
    host.value?.setPointerCapture(e.pointerId);
}
function release() {
    dragging = false;
}
function drag(e: PointerEvent) {
    if (!dragging) return;
    pivot.rotateOnWorldAxis(new T.Vector3(0, 1, 0), (e.clientX - lx) * 0.012);
    pivot.rotateOnWorldAxis(new T.Vector3(1, 0, 0), (e.clientY - ly) * 0.012);
    lx = e.clientX;
    ly = e.clientY;
    draw();
}
function reset() {
    scale = 1;
    // The orthographic camera looks down the Z axis at the model's face.
    pivot.quaternion.identity();
    draw();
}
function zoomBy(f: number) {
    scale = Math.max(0.58, Math.min(3, scale * f));
    draw();
}
function dispose() {
    for (const obj of group.children)
        if (obj instanceof T.Mesh) {
            obj.geometry.dispose();
            obj.material.dispose();
        }
    group.clear();
}
function draw() {
    if (!host.value || !group.children.length) return;
    const w = host.value.clientWidth,
        h = host.value.clientHeight;
    if (!w || !h) return;
    // Screen space reserved for the toolbar leaves the widest boxes and both posts visible.
    const inset = h < 335 ? 46 : 65;
    const span = Math.max(size.x * 1.25, (w * size.y) / Math.max(h * 0.5, h - 2 * inset));
    const u = span / 2 / scale;
    Object.assign(camera, { left: -u, right: u, top: (u * h) / w, bottom: (-u * h) / w });
    camera.updateProjectionMatrix();
    if (renderer) {
        renderer.setSize(w, h, false);
        renderer.render(scene, camera);
    } else if (canvas) software(canvas, w, h, w / (u * 2));
}
// Canvas fallback keeps the model inspectable on machines without WebGL.
function software(c: HTMLCanvasElement, w: number, h: number, px: number) {
    const ctx = c.getContext('2d');
    if (!ctx) return;
    c.width = w * 2;
    c.height = h * 2;
    ctx.scale(2, 2);
    ctx.translate(w / 2, h / 2);
    scene.updateMatrixWorld(true);
    const tris: { z: number, vs: T.Vector3[], rgb: string }[] = [];
    for (const node of group.children) {
        if (!(node instanceof T.Mesh)) continue;
        const attr = node.geometry.getAttribute('position'),
            idx = node.geometry.index;
        const vertices = Array.from({ length: attr.count }, (_, i) =>
            new T.Vector3().fromBufferAttribute(attr, i).applyMatrix4(node.matrixWorld),
        );
        for (let i = 0; i < idx.count; i += 3) {
            const a = vertices[idx.getX(i)],
                b = vertices[idx.getX(i + 1)],
                d = vertices[idx.getX(i + 2)];
            const normal = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
            if (normal.z <= 0) continue;
            const color = node.material.color
                .clone()
                .multiplyScalar(0.42 + 0.74 * Math.max(0, normal.dot(sun.position.clone().normalize())))
                .multiplyScalar(tone(attr.getZ(idx.getX(i))));
            tris.push({ z: a.z + b.z + d.z, vs: [a, b, d], rgb: color.getStyle() });
        }
    }
    for (const tri of tris.sort((a, b) => a.z - b.z)) {
        ctx.beginPath();
        for (const p of tri.vs) ctx.lineTo(p.x * px, -p.y * px);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = tri.rgb;
        ctx.lineWidth = 0.48;
        ctx.fill();
        ctx.stroke();
    }
}
const size = new T.Vector3();
let previousBox = false;
// Give the recessed floors a little ambient shading so the outlines remain legible
// straight overhead, including on single-color plaques and in the 2D fallback.
function tone(z: number) {
    const depth = Math.max(0, size.z - z);
    return props.box ? Math.max(0.32, 1 - 0.057 * depth) : Math.max(0.66, 1 - 0.31 * depth);
}
function update() {
    dispose();
    if (!props.model) {
        renderer?.clear();
        if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        return;
    }
    const center = new T.Box3();
    for (const part of props.model.parts) {
        if (part.role !== 'modifier') center.union(new T.Box3().setFromArray(part.verts));
    }
    center.getSize(size);
    const extent = size.length() * 0.55;
    Object.assign(sun.shadow.camera, { top: extent, right: extent, bottom: -extent, left: -extent, near: 1, far: 390 });
    sun.shadow.camera.updateProjectionMatrix();
    for (const part of props.model.parts) {
        if (part.role === 'modifier') continue;
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.BufferAttribute(part.verts, 3));
        geometry.setIndex(new T.BufferAttribute(part.indices, 1));
        const light = new Float32Array(part.verts.length);
        for (let j = 0; j < light.length; j += 3) light.fill(tone(part.verts[j + 2]), j, j + 3);
        geometry.setAttribute('color', new T.BufferAttribute(light, 3));
        geometry.computeVertexNormals();
        const mat = new T.MeshStandardMaterial({
            color: props.model.colors[part.role === 'body' ? 0 : 1],
            flatShading: true,
            vertexColors: true,
            roughness: 0.76,
            metalness: 0.018,
        });
        const mesh = new T.Mesh(geometry, mat);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
    }
    group.position.copy(center.getCenter(new T.Vector3())).negate();
    if (previousBox !== props.box) {
        previousBox = props.box;
        reset();
    } else draw();
}
function esc(e: KeyboardEvent) {
    if (e.key === 'Escape') expanded.value = false;
}
onMounted(() => {
    try {
        renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        renderer.shadowMap.enabled = true;
        renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        canvas = renderer.domElement;
    } catch {
        clientError('webgl_unavailable');
        canvas = document.createElement('canvas');
    }
    host.value?.append(canvas);
    observer = new ResizeObserver(draw);
    observer.observe(host.value!);
    window.addEventListener('keydown', esc);
    reset();
    update();
});
watch(() => props.model, update);
onBeforeUnmount(() => {
    window.removeEventListener('keydown', esc);
    observer?.disconnect();
    dispose();
    sun.shadow.dispose();
    renderer?.dispose();
});
</script>
