// SPDX-License-Identifier: GPL-2.0-or-later
//
// ESLint config: the rules GNOME uses for its own extensions
// (gnome-shell-extensions tools/eslint.config.js, which builds on
// eslint-config-gnome). To run it outside this repo's runtime files:
//   npm install --no-save eslint eslint-config-gnome @eslint/config-helpers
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
