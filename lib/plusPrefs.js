// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * Preferences group for the Plus edition's automatic actions. Preferences
 * process only; prefs.js adds the group to its page.
 *
 * It lives in its own file so the Plus branch changes prefs.js by a few
 * lines only, and merges from the EGO edition stay easy.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

/**
 * Build the "Automatic actions" group: one switch per Plus setting, each
 * bound to its settings key.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @returns {Adw.PreferencesGroup}
 */
export function buildPlusGroup(settings) {
    const group = new Adw.PreferencesGroup({
        title: _('Automatic actions'),
        description: _('Copies write the translation to the clipboard, replacing what was there.'),
    });
    const rows = [
        ['auto-copy-to-main', _('Copy translations into your main language'),
            _('For text in another language. Off by default.')],
        ['auto-copy-to-secondary', _('Copy translations into a secondary language'),
            _('For text you wrote in your main language, ready to paste. On by default.')],
        ['clipboard-fallback', _('Use the clipboard when nothing is selected'),
            _('Sends what you copied last to DeepL instead. Off by default.')],
        ['close-after-shortcut-copy', _('Close the menu after the shortcut copies'),
            _('Only when auto-copy is on for that direction, so you can paste at once. Off by default.')],
    ];
    for (const [key, title, subtitle] of rows) {
        const row = new Adw.SwitchRow({title, subtitle});
        settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(row);
    }
    return group;
}
