import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
export default defineConfig({
    plugins: [
        vue(),
        {
            name: 'client-notices',
            generateBundle() {
                const packages = [
                    '@fontsource/space-grotesk',
                    '@fontsource/ibm-plex-mono',
                    '@fontsource/barlow-condensed',
                    '@fontsource/inter',
                    '@lucide/vue',
                    'vue',
                    '@vue/runtime-core',
                    '@vue/runtime-dom',
                    '@vue/shared',
                    '@vue/reactivity',
                    'three',
                    'manifold-3d',
                    'opentype.js',
                    'fflate',
                ];
                const source = packages
                    .map(
                        (name) =>
                            name +
                            '\n\n' +
                            readFileSync(resolve(import.meta.dirname, '../../node_modules', name, 'LICENSE'), 'utf8'),
                    )
                    .join('\n\n');
                this.emitFile({ type: 'asset', fileName: 'notices.txt', source });
            },
        },
    ],
    worker: { format: 'es' },
    build: { target: 'es2022', chunkSizeWarningLimit: 720 },
    server: {
        host: '0.0.0.0',
        port: 4600,
        strictPort: true,
        proxy: {
            '/_wiz': 'http://localhost:4601',
            '/api': 'http://localhost:4601',
            '/healthz': 'http://localhost:4601',
        },
    },
});
