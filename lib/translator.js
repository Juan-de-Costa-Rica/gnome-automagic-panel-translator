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

/** Longest DeepL error message kept for display, in characters. */
const MAX_DETAIL_LENGTH = 200;

/**
 * An error answer from DeepL, with its HTTP status and the message from the
 * JSON body when there is one.
 */
export class DeepLError extends Error {
    /**
     * @param {number} status - the HTTP status code
     * @param {string} [detail] - DeepL's own message, '' when the body had none
     */
    constructor(status, detail = '') {
        super(describeStatus(status, detail));
        this.name = 'DeepLError';
        this.status = status;
        this.detail = detail;
    }

    /**
     * Whether DeepL's message names the custom instructions, that is, the
     * style note, as the reason for the refusal.
     *
     * @returns {boolean}
     */
    get pointsAtStyleNote() {
        return /instruction/i.test(this.detail);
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
     * The notes go out as custom instructions, the all-languages note first.
     * When DeepL answers HTTP 400 and its message names the custom
     * instructions, the text is translated again without any note and
     * `styleNoteSkipped` is true and `styleNoteReason` holds DeepL's message.
     * Any other 400 is not retried. Rejects with
     * a DeepLError for HTTP errors, an Error for bad input, or the
     * GLib.Error IOErrorEnum.CANCELLED when the cancellable fires.
     *
     * @param {string} text - the text to translate
     * @param {string|null} sourceLang - the source code, or null to let DeepL detect it
     * @param {string} targetLang - a code from languageMap.js, such as 'ES'
     * @param {object} [options] - optional settings
     * @param {string} [options.formality] - 'default', 'prefer_more' or 'prefer_less'
     * @param {string} [options.allNote] - note for every language, sent first when not empty
     * @param {string} [options.styleNote] - note for this target language, sent after allNote when not empty
     * @param {Gio.Cancellable} [options.cancellable] - cancels the request
     * @returns {Promise<{text: string, detectedSourceLang: string, styleNoteSkipped: boolean, styleNoteReason: string}>}
     */
    async translate(text, sourceLang, targetLang, options = {}) {
        const {formality = 'default', allNote = '', styleNote = '', cancellable = null} = options;
        if (!isValidLanguage(targetLang))
            throw new Error(`Unknown target language: ${targetLang}`);
        if (text.length > MAX_TEXT_LENGTH)
            throw new Error(`Text too long (over ${MAX_TEXT_LENGTH} characters). Select a shorter passage.`);

        const payload = {text: [text], target_lang: targetLang};
        if (sourceLang)
            payload.source_lang = sourceLang;
        if (formality !== 'default')
            payload.formality = formality;
        const instructions = [allNote, styleNote].filter(Boolean)
            .map(note => [...note].slice(0, MAX_STYLE_NOTE_LENGTH).join(''));
        if (instructions.length)
            payload.custom_instructions = instructions;

        let response;
        let styleNoteSkipped = false;
        let styleNoteReason = '';
        try {
            response = await this._request('POST', '/translate', payload, cancellable);
        } catch (error) {
            // Not every target language takes custom instructions; never fail a translation over the note.
            // Any other 400 is a real problem the user must see, so it is not retried.
            if (!(payload.custom_instructions && error instanceof DeepLError && error.status === 400 && error.pointsAtStyleNote))
                throw error;
            delete payload.custom_instructions;
            response = await this._request('POST', '/translate', payload, cancellable);
            styleNoteSkipped = true;
            styleNoteReason = error.detail;
        }

        const translation = response.translations?.[0];
        if (!translation)
            throw new Error('DeepL returned no translation.');
        return {
            text: translation.text,
            detectedSourceLang: translation.detected_source_language,
            styleNoteSkipped,
            styleNoteReason,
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
        const body = this._decoder.decode(bytes.get_data());
        if (status !== Soup.Status.OK)
            throw new DeepLError(status, errorDetail(body));
        return JSON.parse(body);
    }
}

/**
 * Pull the human message out of a DeepL error body, such as
 * `{"message": "..."}`. A body that is not JSON or has no message gives ''.
 *
 * @param {string} body - the response body
 * @returns {string} the message, control characters removed, at most 200 characters
 */
function errorDetail(body) {
    try {
        const message = JSON.parse(body)?.message;
        if (typeof message !== 'string')
            return '';
        // eslint-disable-next-line no-control-regex
        return [...message.replace(/[\u0000-\u001F\u007F]/g, ' ').trim()].slice(0, MAX_DETAIL_LENGTH).join('');
    } catch {
        return '';
    }
}

/**
 * Turn a DeepL HTTP status into a message a user can act on.
 *
 * @param {number} status - the HTTP status code
 * @param {string} detail - DeepL's own message, or ''
 * @returns {string}
 */
function describeStatus(status, detail) {
    switch (status) {
    case 400:
        return detail ? `DeepL says: ${detail}` : 'Bad request. Check the language settings.';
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
