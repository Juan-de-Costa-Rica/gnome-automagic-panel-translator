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
 * Build the "Automatic actions" group: the disclosure of what opening the
 * menu reads and sends, then one switch per Plus setting, each bound to its
 * settings key.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @returns {Adw.PreferencesGroup}
 */
export function buildPlusGroup(settings) {
    const group = new Adw.PreferencesGroup({
        title: _('Automatic actions'),
        description: _('Plus reads your selection and sends it to DeepL as soon as you open the menu or press the shortcut. Copying replaces what is on your clipboard.'),
    });
    const rows = [
        ['auto-copy-to-main', _('Copy translations into your main language'),
            _('For text in another language')],
        ['auto-copy-to-secondary', _('Copy translations into a secondary language'),
            _('For text you wrote, ready to paste')],
        ['clipboard-fallback', _('Use the clipboard when nothing is selected'),
            _('Sends what you copied last to DeepL instead')],
        ['close-after-shortcut-copy', _('Close the menu after the shortcut copies'),
            _('When it copied the result, so you can paste at once')],
    ];
    for (const [key, title, subtitle] of rows) {
        const row = new Adw.SwitchRow({title, subtitle});
        settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(row);
    }
    return group;
}
