// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * DeepL API client shared by the shell and the preferences process.
 *
 * It sends text to DeepL only when a caller asks it to translate, and reads
 * the account usage only when asked. It imports no shell or GTK library, so
 * both processes can load it. Each instance owns one Soup session, which
 * destroy() aborts.
 */

import GLib from 'gi://GLib';
import Soup from 'gi://Soup';

import {isValidLanguage} from './languageMap.js';

const FREE_API = 'https://api-free.deepl.com/v2';
const PRO_API = 'https://api.deepl.com/v2';

/** Longest text sent in one request, in characters. */
export const MAX_TEXT_LENGTH = 5000;

/** Longest style note DeepL accepts as one custom instruction. */
export const MAX_STYLE_NOTE_LENGTH = 300;

/**
 * An error answer from DeepL, with its HTTP status.
 */
export class DeepLError extends Error {
    /**
     * @param {number} status - the HTTP status code
     */
    constructor(status) {
        super(describeStatus(status));
        this.name = 'DeepLError';
        this.status = status;
    }
}

/**
 * A DeepL client for one API key.
 *
 * Keys that end in `:fx` are Free keys and use the Free endpoint; all others
 * use the Pro endpoint.
 */
export class DeepLTranslator {
    /**
     * @param {string} apiKey - a DeepL API key, Free or Pro
     */
    constructor(apiKey) {
        this.apiKey = apiKey;
        this._baseUrl = apiKey.endsWith(':fx') ? FREE_API : PRO_API;
        this._session = new Soup.Session({timeout: 30});
        this._encoder = new TextEncoder();
        this._decoder = new TextDecoder('utf-8');
    }

    /**
     * Translate text.
     *
     * When DeepL rejects the style note (HTTP 400), the text is translated
     * again without it and `styleNoteSkipped` is true. Rejects with a
     * DeepLError for other HTTP errors, an Error for bad input, or the
     * GLib.Error IOErrorEnum.CANCELLED when the cancellable fires.
     *
     * @param {string} text - the text to translate
     * @param {string|null} sourceLang - the source code, or null to let DeepL detect it
     * @param {string} targetLang - a code from languageMap.js, such as 'ES'
     * @param {object} [options] - optional settings
     * @param {string} [options.formality] - 'default', 'prefer_more' or 'prefer_less'
     * @param {string} [options.styleNote] - sent as a DeepL custom instruction when not empty
     * @param {Gio.Cancellable} [options.cancellable] - cancels the request
     * @returns {Promise<{text: string, detectedSourceLang: string, styleNoteSkipped: boolean}>}
     */
    async translate(text, sourceLang, targetLang, options = {}) {
        const {formality = 'default', styleNote = '', cancellable = null} = options;
        if (!isValidLanguage(targetLang))
            throw new Error(`Unknown target language: ${targetLang}`);
        if (text.length > MAX_TEXT_LENGTH)
            throw new Error(`Text too long (over ${MAX_TEXT_LENGTH} characters). Select a shorter passage.`);

        const payload = {text: [text], target_lang: targetLang};
        if (sourceLang)
            payload.source_lang = sourceLang;
        if (formality !== 'default')
            payload.formality = formality;
        if (styleNote)
            payload.custom_instructions = [[...styleNote].slice(0, MAX_STYLE_NOTE_LENGTH).join('')];

        let response;
        let styleNoteSkipped = false;
        try {
            response = await this._request('POST', '/translate', payload, cancellable);
        } catch (error) {
            // Not every target language takes custom instructions; never fail a translation over the note.
            if (!(styleNote && error instanceof DeepLError && error.status === 400))
                throw error;
            delete payload.custom_instructions;
            response = await this._request('POST', '/translate', payload, cancellable);
            styleNoteSkipped = true;
        }

        const translation = response.translations?.[0];
        if (!translation)
            throw new Error('DeepL returned no translation.');
        return {
            text: translation.text,
            detectedSourceLang: translation.detected_source_language,
            styleNoteSkipped,
        };
    }

    /**
     * Read the character count and limit of the key's billing period.
     *
     * Rejects like translate().
     *
     * @param {Gio.Cancellable} cancellable - cancels the request
     * @returns {Promise<{character_count: number, character_limit: number}>}
     */
    getUsage(cancellable) {
        return this._request('GET', '/usage', null, cancellable);
    }

    /**
     * Abort every request in flight and drop the session.
     */
    destroy() {
        this._session.abort();
        this._session = null;
    }

    /**
     * Send an authorized request and parse the JSON reply.
     *
     * @param {string} method - 'GET' or 'POST'
     * @param {string} path - the API path, such as '/translate'
     * @param {object|null} payload - the JSON body, or null for none
     * @param {Gio.Cancellable} cancellable - cancels the request
     * @returns {Promise<object>} the parsed JSON body
     */
    async _request(method, path, payload, cancellable) {
        const message = Soup.Message.new(method, `${this._baseUrl}${path}`);
        // DeepL stopped accepting the key as a query parameter in 2025-11.
        message.get_request_headers().append('Authorization', `DeepL-Auth-Key ${this.apiKey}`);
        if (payload) {
            message.set_request_body_from_bytes('application/json',
                new GLib.Bytes(this._encoder.encode(JSON.stringify(payload))));
        }

        const bytes = await new Promise((resolve, reject) => {
            this._session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable,
                (session, result) => {
                    try {
                        resolve(session.send_and_read_finish(result));
                    } catch (error) {
                        reject(error);
                    }
                });
        });

        const status = message.get_status();
        if (status !== Soup.Status.OK)
            throw new DeepLError(status);
        return JSON.parse(this._decoder.decode(bytes.get_data()));
    }
}

/**
 * Turn a DeepL HTTP status into a message a user can act on.
 *
 * @param {number} status - the HTTP status code
 * @returns {string}
 */
function describeStatus(status) {
    switch (status) {
    case 400:
        return 'Bad request. Check the language settings.';
    case 403:
        return 'DeepL refused the API key. Check it in Preferences.';
    case 413:
        return 'Text too long. Select a shorter passage.';
    case 429:
        return 'Too many requests. Wait a moment and try again.';
    case 456:
        return 'DeepL quota used up for this billing period.';
    default:
        if (status >= 500)
            return 'DeepL is unavailable. Try again later.';
        return `DeepL answered with HTTP ${status}.`;
    }
}
