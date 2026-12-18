// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * Preferences window. Runs in the preferences process, never in the shell.
 *
 * It saves the DeepL API key in GNOME Keyring, edits the language,
 * formality and shortcut settings, and checks DeepL usage. It contacts
 * DeepL only when the user clicks "Check usage", and opens a link only when
 * the user clicks its row. Two pages: General, and Style notes. The
 * Automatic actions group (lib/autoPrefs.js) says that this edition sends
 * the selection as soon as the menu opens.
 */

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {clearApiKey, lookupApiKey, storeApiKey} from './lib/keyring.js';
import {buildAutomaticGroup} from './lib/autoPrefs.js';
import {LANGUAGE_NAMES, isValidLanguage} from './lib/languageMap.js';
import {DeepLTranslator, MAX_STYLE_NOTE_LENGTH} from './lib/translator.js';

// Keybinding names are global in the shell; the CTT Edition binds a name of its own, so both can run together.
const SHORTCUT_KEY = 'translate-shortcut';
const SECONDARY_SLOTS = 3;
const FORMALITY_VALUES = ['default', 'prefer_more', 'prefer_less'];
const COMMAND_MODIFIERS = Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.ALT_MASK | Gdk.ModifierType.SUPER_MASK;
const WEBSITE = 'https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/';
// One issue tracker for both editions; metadata.url points at this edition's branch.
const ISSUES = 'https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/issues';

/**
 * @param {Error} error - any error
 * @returns {boolean} whether it is a GLib cancellation
 */
function isCancelled(error) {
    return error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED);
}

/**
 * The preferences window of Automagic Panel Translator.
 */
export default class AutomagicPanelTranslatorPreferences extends ExtensionPreferences {
    /**
     * Fill the window with two pages: General, and Style notes.
     *
     * @param {Adw.PreferencesWindow} window - the window to fill
     */
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        // Keyring and DeepL calls may finish after the window closes; cancel them.
        const cancellable = new Gio.Cancellable();
        window.connect('close-request', () => {
            cancellable.cancel();
            return false;
        });

        const page = new Adw.PreferencesPage({
            // The underline makes Alt+G a keyboard shortcut to the page.
            title: _('_General'),
            use_underline: true,
            icon_name: 'preferences-system-symbolic',
        });
        page.add(buildApiGroup(window, cancellable));
        page.add(buildLanguageGroup(settings));
        page.add(buildShortcutGroup(settings));
        page.add(buildAutomaticGroup(settings));
        page.add(buildUsageGroup(cancellable));
        page.add(buildAboutGroup(window, this.metadata));
        window.add(page);

        const notesPage = new Adw.PreferencesPage({
            title: _('_Style notes'),
            use_underline: true,
            icon_name: 'document-edit-symbolic',
        });
        notesPage.add(buildStyleNotesGroup(window, settings));
        window.add(notesPage);
    }
}

/**
 * Build the API key group. The key is loaded from the keyring and saved
 * there when the user presses the row's apply button or Enter.
 *
 * @param {Adw.PreferencesWindow} window - shows toasts
 * @param {Gio.Cancellable} cancellable - cancels the initial lookup
 * @returns {Adw.PreferencesGroup}
 */
function buildApiGroup(window, cancellable) {
    const group = new Adw.PreferencesGroup({
        title: _('DeepL API'),
    });

    const keyRow = new Adw.PasswordEntryRow({
        title: _('DeepL API key'),
        show_apply_button: true,
    });
    keyRow.connect('apply', () => saveApiKey(window, keyRow.text.trim()));
    group.add(keyRow);

    lookupApiKey(cancellable).then(apiKey => {
        if (keyRow.text !== '')
            return;
        // Setting the text shows the apply button; hide it so the loaded key does not look unsaved.
        keyRow.show_apply_button = false;
        keyRow.text = apiKey;
        keyRow.show_apply_button = true;
    }).catch(error => {
        if (!isCancelled(error))
            window.add_toast(new Adw.Toast({title: _('Could not read the API key: %s').format(error.message)}));
    });

    const helpRow = new Adw.ActionRow({
        title: _('Get a free API key'),
        subtitle: _('Stored in GNOME Keyring, not in settings.'),
    });
    helpRow.add_suffix(new Gtk.LinkButton({
        label: 'deepl.com/pro-api',
        uri: 'https://www.deepl.com/pro-api',
        valign: Gtk.Align.CENTER,
    }));
    group.add(helpRow);
    return group;
}

/**
 * Save the key to the keyring, or delete it when empty, and report the
 * outcome in a toast.
 *
 * @param {Adw.PreferencesWindow} window - shows the toast
 * @param {string} apiKey - the key, or '' to delete it
 */
async function saveApiKey(window, apiKey) {
    try {
        if (apiKey)
            await storeApiKey(apiKey);
        else
            await clearApiKey();
        window.add_toast(new Adw.Toast({title: apiKey ? _('API key saved') : _('API key removed')}));
    } catch (error) {
        window.add_toast(new Adw.Toast({title: _('Could not save the API key: %s').format(error.message)}));
    }
}

/**
 * Build the group for main language, secondary languages and formality.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @returns {Adw.PreferencesGroup}
 */
function buildLanguageGroup(settings) {
    const group = new Adw.PreferencesGroup({
        title: _('Languages'),
        description: _('Text in another language is translated to your main language. ' +
            'Text in your main language is translated to the secondary language chosen in the popup.'),
    });

    const codes = Object.keys(LANGUAGE_NAMES);
    const names = Object.values(LANGUAGE_NAMES);

    const mainRow = new Adw.ComboRow({
        title: _('Main language'),
        model: Gtk.StringList.new(names),
    });
    const mainIndex = codes.indexOf(settings.get_string('main-language'));
    mainRow.selected = mainIndex >= 0 ? mainIndex : codes.indexOf('EN');
    mainRow.connect('notify::selected', () => settings.set_string('main-language', codes[mainRow.selected]));
    group.add(mainRow);

    // Slot 1 has no "None", so there is always one secondary language. Empty
    // slots stay as empty entries ("ES,,FR") so each row reopens where it was.
    const saved = settings.get_string('available-languages').split(',').map(code => code.trim());
    const slots = [];
    for (let i = 0; i < SECONDARY_SLOTS; i++) {
        const slotCodes = i === 0 ? codes : ['', ...codes];
        const row = new Adw.ComboRow({
            title: _('Secondary language %d').format(i + 1),
            model: Gtk.StringList.new(i === 0 ? names : [_('None'), ...names]),
        });
        row.selected = Math.max(0, slotCodes.indexOf(saved[i] ?? ''));
        row.connect('notify::selected', () => {
            settings.set_string('available-languages',
                slots.map(slot => slot.codes[slot.row.selected]).join(','));
        });
        slots.push({row, codes: slotCodes});
        group.add(row);
    }

    const formalityRow = new Adw.ComboRow({
        title: _('Formality'),
        subtitle: _('For languages with formal and informal forms'),
        model: Gtk.StringList.new([_('Automatic'), _('Formal'), _('Informal')]),
    });
    formalityRow.selected = Math.max(0, FORMALITY_VALUES.indexOf(settings.get_string('formality')));
    formalityRow.connect('notify::selected', () => settings.set_string('formality', FORMALITY_VALUES[formalityRow.selected]));
    group.add(formalityRow);
    return group;
}

/**
 * Build the style notes group: one text row for all languages, one for the
 * main language and one for each chosen secondary language. The rows follow language changes
 * while the window is open.
 *
 * @param {Adw.PreferencesWindow} window - its closing disconnects the settings watch
 * @param {Gio.Settings} settings - the extension settings
 * @returns {Adw.PreferencesGroup}
 */
function buildStyleNotesGroup(window, settings) {
    const group = new Adw.PreferencesGroup({
        title: _('Style notes'),
        description: _('Optional. Tell DeepL how to write, for example “Costa Rican Spanish, casual but professional”. ' +
            'Up to %d characters each; a language’s note follows the note for all languages.').format(MAX_STYLE_NOTE_LENGTH),
    });
    group.add(buildNoteRow(_('All languages'), settings.get_string('style-note-all'),
        note => settings.set_string('style-note-all', note)));

    let rows = [];
    const rebuild = () => {
        rows.forEach(row => group.remove(row));
        const codes = [
            settings.get_string('main-language'),
            ...settings.get_string('available-languages').split(',').map(code => code.trim()),
        ].filter(isValidLanguage);
        rows = [...new Set(codes)].map(code => buildStyleNoteRow(settings, code));
        rows.forEach(row => group.add(row));
    };
    rebuild();

    const changedId = settings.connect('changed', (_settings, key) => {
        if (key === 'main-language' || key === 'available-languages')
            rebuild();
    });
    window.connect('close-request', () => {
        settings.disconnect(changedId);
        return false;
    });
    return group;
}

/**
 * Build the style note row of one language. Edits save at once into the
 * `style-notes` map; an empty note removes the entry.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @param {string} code - the language the note is for
 * @returns {Adw.EntryRow}
 */
function buildStyleNoteRow(settings, code) {
    return buildNoteRow(LANGUAGE_NAMES[code], settings.get_value('style-notes').deepUnpack()[code] ?? '', note => {
        const notes = settings.get_value('style-notes').deepUnpack();
        if (note)
            notes[code] = note;
        else
            delete notes[code];
        settings.set_value('style-notes', new GLib.Variant('a{ss}', notes));
    });
}

/**
 * Build one text row with a character counter. Each edit calls `save` at
 * once with the trimmed text. Past the limit the counter turns red and only
 * the first characters up to the limit are saved.
 *
 * @param {string} title - the row title
 * @param {string} text - the note the row starts with
 * @param {function(string): void} save - stores a note, '' for none
 * @returns {Adw.EntryRow}
 */
function buildNoteRow(title, text, save) {
    const row = new Adw.EntryRow({title, text});
    const counter = new Gtk.Label({
        css_classes: ['dim-label', 'caption'],
        valign: Gtk.Align.CENTER,
    });
    // Count code points, not UTF-16 units, so an emoji counts as one.
    const updateCounter = () => {
        const length = [...row.text].length;
        counter.label = `${length}/${MAX_STYLE_NOTE_LENGTH}`;
        if (length > MAX_STYLE_NOTE_LENGTH)
            counter.add_css_class('error');
        else
            counter.remove_css_class('error');
    };
    updateCounter();
    row.add_suffix(counter);

    row.connect('changed', () => {
        updateCounter();
        save([...row.text.trim()].slice(0, MAX_STYLE_NOTE_LENGTH).join(''));
    });
    return row;
}

/**
 * Build the shortcut group. A click on the shortcut button starts capture;
 * the next key press with Ctrl, Alt or Super becomes the shortcut. Escape or
 * moving focus away cancels. The shortcut is Super+T by default.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @returns {Adw.PreferencesGroup}
 */
function buildShortcutGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Keyboard shortcut')});
    const row = new Adw.ActionRow({
        title: _('Translate shortcut'),
        subtitle: _('Opens the menu and translates your selection.'),
    });

    const label = new Gtk.ShortcutLabel({
        accelerator: settings.get_strv(SHORTCUT_KEY)[0] ?? '',
        disabled_text: _('Not set'),
    });
    const setButton = new Gtk.Button({
        child: label,
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
        tooltip_text: _('Click, then press the new shortcut'),
    });
    const clearButton = new Gtk.Button({
        icon_name: 'edit-clear-symbolic',
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
        tooltip_text: _('Clear shortcut'),
    });

    let capturing = false;
    const stopCapture = () => {
        capturing = false;
        label.disabled_text = _('Not set');
        label.accelerator = settings.get_strv(SHORTCUT_KEY)[0] ?? '';
    };

    setButton.connect('clicked', () => {
        capturing = true;
        label.accelerator = '';
        label.disabled_text = _('Press a shortcut…');
    });

    const keyController = new Gtk.EventControllerKey();
    keyController.connect('key-pressed', (_controller, keyval, _keycode, state) => {
        if (!capturing)
            return Gdk.EVENT_PROPAGATE;
        const modifiers = state & Gtk.accelerator_get_default_mod_mask();
        if (keyval === Gdk.KEY_Escape && modifiers === 0) {
            stopCapture();
            return Gdk.EVENT_STOP;
        }
        // A key without Ctrl, Alt or Super would steal normal typing; let it
        // through, so Tab still moves focus.
        if (!(modifiers & COMMAND_MODIFIERS) || !Gtk.accelerator_valid(keyval, modifiers))
            return Gdk.EVENT_PROPAGATE;
        settings.set_strv(SHORTCUT_KEY, [Gtk.accelerator_name(keyval, modifiers)]);
        stopCapture();
        return Gdk.EVENT_STOP;
    });
    setButton.add_controller(keyController);

    const focusController = new Gtk.EventControllerFocus();
    focusController.connect('leave', () => {
        if (capturing)
            stopCapture();
    });
    setButton.add_controller(focusController);

    clearButton.connect('clicked', () => {
        settings.set_strv(SHORTCUT_KEY, []);
        stopCapture();
    });

    row.add_suffix(setButton);
    row.add_suffix(clearButton);
    group.add(row);
    return group;
}

/**
 * Build the usage group. DeepL is called only from its button.
 *
 * @param {Gio.Cancellable} cancellable - cancels a check in flight
 * @returns {Adw.PreferencesGroup}
 */
function buildUsageGroup(cancellable) {
    const group = new Adw.PreferencesGroup({
        title: _('DeepL usage'),
        description: _('Check usage asks DeepL for your character count.'),
    });
    const row = new Adw.ActionRow({
        title: _('Characters used'),
        subtitle: _('Not checked'),
    });
    const button = new Gtk.Button({
        label: _('Check usage'),
        valign: Gtk.Align.CENTER,
    });
    // Not insensitive while a check runs: GTK drops the keyboard focus from a focused button made insensitive.
    let checking = false;
    button.connect('clicked', async () => {
        if (checking)
            return;
        checking = true;
        await checkUsage(row, cancellable);
        checking = false;
    });
    row.add_suffix(button);
    group.add(row);
    return group;
}

/**
 * Build the About group: the version, and rows that open the website, the
 * source code and the issue tracker in the browser when clicked.
 *
 * @param {Adw.PreferencesWindow} window - shows a toast when a link fails
 * @param {object} metadata - the extension's metadata.json
 * @returns {Adw.PreferencesGroup}
 */
function buildAboutGroup(window, metadata) {
    const group = new Adw.PreferencesGroup({title: _('About')});
    const versionRow = new Adw.ActionRow({title: _('Version')});
    versionRow.add_suffix(new Gtk.Label({
        label: metadata['version-name'] ?? String(metadata.version ?? ''),
        css_classes: ['dim-label'],
        valign: Gtk.Align.CENTER,
    }));
    group.add(versionRow);

    const links = [
        [_('Website'), WEBSITE],
        [_('Source code'), metadata.url],
        [_('Report a problem'), ISSUES],
    ];
    for (const [title, uri] of links) {
        const row = new Adw.ActionRow({title, activatable: true, tooltip_text: uri});
        row.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
        row.connect('activated', () => {
            try {
                Gio.AppInfo.launch_default_for_uri(uri, null);
            } catch (error) {
                window.add_toast(new Adw.Toast({title: _('Could not open the link: %s').format(error.message)}));
            }
        });
        group.add(row);
    }
    return group;
}

/**
 * Ask DeepL for the key's usage and show it in the row's subtitle. Never
 * throws: a failure shows in the subtitle.
 *
 * @param {Adw.ActionRow} row - shows the result
 * @param {Gio.Cancellable} cancellable - cancels the check
 */
async function checkUsage(row, cancellable) {
    row.subtitle = _('Checking…');
    let translator = null;
    try {
        const apiKey = await lookupApiKey(cancellable);
        if (!apiKey) {
            row.subtitle = _('No API key saved');
            return;
        }
        translator = new DeepLTranslator(apiKey);
        const {character_count: used, character_limit: limit} = await translator.getUsage(cancellable);
        const percent = limit > 0 ? ` (${(100 * used / limit).toFixed(1)}%)` : '';
        row.subtitle = _('%s of %s characters').format(used.toLocaleString(), limit.toLocaleString()) + percent;
    } catch (error) {
        if (!isCancelled(error))
            row.subtitle = _('Could not check usage: %s').format(error.message);
    } finally {
        translator?.destroy();
    }
}
