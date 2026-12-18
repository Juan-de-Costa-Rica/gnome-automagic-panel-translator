// SPDX-License-Identifier: GPL-2.0-or-later
//
// ESLint config: the rules GNOME uses for its own extensions
// (gnome-shell-extensions tools/eslint.config.js, which builds on
// eslint-config-gnome, which is not on npm). ESLint 10 breaks it. To run:
//   npm install --no-save eslint@9.39.5 @eslint/config-helpers@0.7.0 \
//     'git+https://gitlab.gnome.org/World/javascript/eslint-config-gnome.git#c479d059e8d9ea99c3b53c2ea43abf7fdb05eb51'
//   npx eslint .

import {defineConfig} from '@eslint/config-helpers';
import gnome from 'eslint-config-gnome';

export default defineConfig([
    {
        ignores: ['dist/', 'node_modules/', 'docs/'],
    },
    gnome.configs.recommended,
    gnome.configs.jsdoc,
    {
        rules: {
            camelcase: ['error', {
                properties: 'never',
            }],
            'consistent-return': 'error',
            'eqeqeq': ['error', 'smart'],
            'key-spacing': ['error', {
                mode: 'minimum',
                beforeColon: false,
                afterColon: true,
            }],
            'prefer-arrow-callback': 'error',
            'prefer-const': ['error', {
                destructuring: 'all',
            }],
            'jsdoc/require-param-description': 'off',
            'jsdoc/require-jsdoc': ['error', {
                exemptEmptyFunctions: true,
                publicOnly: {
                    esm: true,
                },
            }],
        },
        languageOptions: {
            globals: {
                global: 'readonly',
            },
        },
    },
]);
