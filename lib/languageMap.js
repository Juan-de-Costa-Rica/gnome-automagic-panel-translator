// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * The DeepL target languages this extension offers, with display names.
 *
 * Shared by the shell and the preferences window; it holds only static
 * data and pure functions.
 *
 * @see https://developers.deepl.com/docs/getting-started/supported-languages
 */

/** DeepL target language codes mapped to English display names. */
export const LANGUAGE_NAMES = {
    'BG': 'Bulgarian',
    'CS': 'Czech',
    'DA': 'Danish',
    'DE': 'German',
    'EL': 'Greek',
    'EN': 'English',
    'ES': 'Spanish',
    'ET': 'Estonian',
    'FI': 'Finnish',
    'FR': 'French',
    'HU': 'Hungarian',
    'ID': 'Indonesian',
    'IT': 'Italian',
    'JA': 'Japanese',
    'KO': 'Korean',
    'LT': 'Lithuanian',
    'LV': 'Latvian',
    'NB': 'Norwegian',
    'NL': 'Dutch',
    'PL': 'Polish',
    'PT-BR': 'Portuguese (Brazil)',
    'PT-PT': 'Portuguese (Portugal)',
    'RO': 'Romanian',
    'RU': 'Russian',
    'SK': 'Slovak',
    'SL': 'Slovenian',
    'SV': 'Swedish',
    'TR': 'Turkish',
    'UK': 'Ukrainian',
    'ZH': 'Chinese',
};

/**
 * Return the display name of a language code, or the code itself when the
 * code is unknown (DeepL may detect a source language not listed here).
 *
 * @param {string} code - a DeepL language code
 * @returns {string}
 */
export function getLanguageName(code) {
    return LANGUAGE_NAMES[code] ?? code;
}

/**
 * Tell whether a code is one of the target languages above.
 *
 * @param {string} code - a DeepL language code
 * @returns {boolean}
 */
export function isValidLanguage(code) {
    return Object.hasOwn(LANGUAGE_NAMES, code);
}

/**
 * Tell whether a detected source language is the same language as a target
 * code. DeepL reports sources without a variant, so 'PT' matches 'PT-BR'.
 *
 * @example
 * isSameLanguage('PT', 'PT-BR'); // true
 * @param {string} sourceCode - a detected source language, such as 'PT'
 * @param {string} targetCode - a target code from LANGUAGE_NAMES
 * @returns {boolean}
 */
export function isSameLanguage(sourceCode, targetCode) {
    return sourceCode === targetCode.split('-')[0];
}
