import config from '@krakerxyz/eslint-config';
export default [
    ...config,
    ...['server', 'server/client'].map((path, i) => ({
        files: i ? ['server/client/src/**/*.{ts,vue}', 'core/src/**/*.ts'] : ['server/src/**/*.ts'],
        languageOptions: {
            parserOptions: {
                project: './' + path + '/tsconfig.json',
                tsconfigRootDir: import.meta.dirname,
                extraFileExtensions: ['.vue'],
            },
        },
    })),
];
