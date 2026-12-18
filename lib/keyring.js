// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: Andy Holmes <andrew.g.r.holmes@gmail.com>
//
// Based on the keyring code of GSConnect
// (https://github.com/GSConnect/gnome-shell-extension-gsconnect),
// by Andy Holmes, GPL-2.0-or-later.

/**
 * Store and read the DeepL API key in GNOME Keyring (libsecret).
 *
 * The shell reads the key when the user asks for a translation; the
 * preferences window reads, saves and clears it. The key never goes into
 * GSettings. Each call builds its own Secret.Schema, so the module keeps no
 * objects between calls.
 */

import Secret from 'gi://Secret';

const SCHEMA_NAME = 'org.gnome.shell.extensions.automagic-panel-translator';
const ATTRIBUTES = {'api-key': 'translator'};

/**
 * Build the libsecret schema that names the key's keyring item.
 *
 * @returns {Secret.Schema}
 */
function makeSchema() {
    return new Secret.Schema(SCHEMA_NAME, Secret.SchemaFlags.NONE,
        {'api-key': Secret.SchemaAttributeType.STRING});
}

/**
 * Read the API key.
 *
 * Rejects with a GLib.Error when the keyring is unavailable or the call is
 * cancelled.
 *
 * @param {Gio.Cancellable} cancellable - cancels the lookup
 * @returns {Promise<string>} the key, or '' when none is stored
 */
export function lookupApiKey(cancellable) {
    return new Promise((resolve, reject) => {
        Secret.password_lookup(makeSchema(), ATTRIBUTES, cancellable, (_source, result) => {
            try {
                resolve(Secret.password_lookup_finish(result) ?? '');
            } catch (error) {
                reject(error);
            }
        });
    });
}

/**
 * Save the API key, replacing any stored one.
 *
 * Rejects with a GLib.Error when the keyring is unavailable or locked and
 * the user declines to unlock it.
 *
 * @param {string} apiKey - the key to store
 * @returns {Promise<void>}
 */
export function storeApiKey(apiKey) {
    return new Promise((resolve, reject) => {
        Secret.password_store(makeSchema(), ATTRIBUTES, Secret.COLLECTION_DEFAULT,
            'DeepL API key (Automagic Panel Translator)', apiKey, null, (_source, result) => {
                try {
                    Secret.password_store_finish(result);
                    resolve();
                } catch (error) {
                    reject(error);
                }
            });
    });
}

/**
 * Delete the stored API key. Resolves also when no key was stored.
 *
 * Rejects with a GLib.Error when the keyring is unavailable.
 *
 * @returns {Promise<void>}
 */
export function clearApiKey() {
    return new Promise((resolve, reject) => {
        Secret.password_clear(makeSchema(), ATTRIBUTES, null, (_source, result) => {
            try {
                Secret.password_clear_finish(result);
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    });
}
