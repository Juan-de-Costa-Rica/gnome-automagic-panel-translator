// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * The panel button and its popup. Shell process only.
 *
 * Plus edition: opening the popup reads the text selection and sends it to
 * DeepL at once, as do the shortcut and the "Translate selected text"
 * button. Reopening it on the same selection, with the same settings, shows
 * the result again without a new request. With auto-copy on for the
 * direction, a fresh result goes to the clipboard at once. With the
 * clipboard fallback on, an empty selection makes it read the clipboard.
 * With close-after-shortcut-copy on, a shortcut whose result was copied
 * closes the popup, so the user can paste at once. Changing the secondary
 * language sends the shown main-language text again, to the new language.
 * The indicator owns its keybinding, its DeepL client and its cancellable,
 * and destroy() releases all three.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {lookupApiKey} from './lib/keyring.js';
import {getLanguageName, isSameLanguage, isValidLanguage} from './lib/languageMap.js';
import {DeepLTranslator} from './lib/translator.js';

// Keybinding names are global in the shell; a name of its own lets Plus run next to the EGO edition.
const SHORTCUT_KEY = 'plus-translate-shortcut';
const PREVIEW_LENGTH = 300;
const PANEL_ICON = 'automagic-translate-symbolic';

/**
 * Clean a selection before it is shown or sent: drop the object replacement
 * character that browsers put for images, control characters other than
 * tab and newline, and lines with no letter or digit (chat reaction rows).
 *
 * @param {string|null} text - the raw selection
 * @returns {string} the cleaned text, '' when nothing useful remains
 */
function cleanSelection(text) {
    if (!text)
        return '';
    return text
        // eslint-disable-next-line no-control-regex
        .replace(/[\uFFFC\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        .split('\n')
        .filter(line => /[\p{L}\p{N}]/u.test(line))
        .join('\n')
        .trim();
}

/**
 * Panel button whose popup translates the current text selection on demand.
 */
export const TranslatorIndicator = GObject.registerClass(
class TranslatorIndicator extends PanelMenu.Button {
    /**
     * @param {Extension} extension - the running extension, for settings
     *   and for opening Preferences
     */
    constructor(extension) {
        super(0.0, _('Automagic Panel Translator Plus'));

        this._extension = extension;
        this._settings = extension.getSettings();
        this._cancellable = new Gio.Cancellable();
        this._translator = null;
        this._shownRequest = null;
        this._openingByShortcut = false;
        this._shownMainText = null;

        // Our own file: themed icon names come and go between GNOME versions.
        this.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${extension.path}/icons/${PANEL_ICON}.svg`),
            style_class: 'system-status-icon',
        }));
        this._buildPopup();
        this._updateLanguageButton();

        this.menu.connect('open-state-changed', (_menu, open) => {
            if (open && !this._openingByShortcut)
                this._translateSelection({reuse: true});
        });

        this._languagesChangedId = this._settings.connect('changed', (_settings, key) => {
            if (key === 'available-languages' || key === 'last-used-language')
                this._updateLanguageButton();
        });

        Main.wm.addKeybinding(SHORTCUT_KEY, this._settings, Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._onShortcut());
    }

    /**
     * Remove the keybinding, cancel any read or request in flight and free
     * the DeepL client, then destroy the widgets.
     */
    destroy() {
        Main.wm.removeKeybinding(SHORTCUT_KEY);
        this._settings.disconnect(this._languagesChangedId);
        this._cancellable.cancel();
        this._translator?.destroy();
        this._translator = null;
        this._settings = null;
        super.destroy();
    }

    _buildPopup() {
        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-translator-box',
        });

        const header = new St.BoxLayout({style_class: 'automagic-header-box'});
        header.add_child(new St.Label({
            text: _('Automagic Panel Translator Plus'),
            style_class: 'automagic-header-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        const settingsButton = new St.Button({
            style_class: 'automagic-settings-button',
            accessible_name: _('Preferences'),
            can_focus: true,
            child: new St.Icon({
                icon_name: 'preferences-system-symbolic',
                style_class: 'popup-menu-icon',
            }),
        });
        settingsButton.connect('clicked', () => {
            this.menu.close();
            this._extension.openPreferences();
        });
        header.add_child(settingsButton);
        box.add_child(header);

        const translateButton = new St.Button({
            label: _('Translate selected text'),
            style_class: 'button automagic-translate-button',
            can_focus: true,
            x_expand: true,
        });
        translateButton.connect('clicked', () => this._translateSelection());
        box.add_child(translateButton);

        box.add_child(this._wrappingLabel(
            _('Opening this menu reads your text selection (the primary clipboard) and sends it to DeepL.'),
            'automagic-hint-label'));

        this._sourceLabel = this._wrappingLabel('', 'automagic-source-text');
        this._sourceLabel.visible = false;
        box.add_child(this._sourceLabel);

        this._languageButton = new St.Button({
            style_class: 'automagic-lang-button',
            can_focus: true,
            x_align: Clutter.ActorAlign.END,
        });
        this._languageButton.connect('clicked', () => this._cycleSecondaryLanguage());
        box.add_child(this._languageButton);

        this._directionLabel = new St.Label({style_class: 'automagic-direction-label'});
        box.add_child(this._directionLabel);

        this._noteHint = this._wrappingLabel('', 'automagic-note-hint');
        this._noteHint.visible = false;
        box.add_child(this._noteHint);

        const scrollView = new St.ScrollView({
            style_class: 'automagic-scroll-view',
            x_expand: true,
            overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        const scrollBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
        });
        this._resultLabel = this._wrappingLabel('', 'automagic-result-label');
        // St.Label ellipsizes by default; a long result must keep every line so it can scroll.
        this._resultLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        scrollBox.add_child(this._resultLabel);
        scrollView.set_child(scrollBox);
        box.add_child(scrollView);

        this._copyButton = new St.Button({
            label: _('Copy to clipboard'),
            style_class: 'button automagic-copy-button',
            can_focus: true,
            x_align: Clutter.ActorAlign.END,
            visible: false,
        });
        this._copyButton.connect('clicked', () => {
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, this._resultLabel.text);
            this._copyButton.label = _('Copied');
        });
        box.add_child(this._copyButton);

        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        item.add_child(box);
        this.menu.addMenuItem(item);
    }

    /**
     * @param {string} text - the label text
     * @param {string} styleClass - the CSS class
     * @returns {St.Label} a label that wraps long lines
     */
    _wrappingLabel(text, styleClass) {
        const label = new St.Label({text, style_class: styleClass, x_expand: true});
        label.clutter_text.line_wrap = true;
        label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        return label;
    }

    _onShortcut() {
        // The open handler would translate too; the shortcut sends once, fresh.
        this._openingByShortcut = true;
        if (!this.menu.isOpen)
            this.menu.open();
        this._openingByShortcut = false;
        this._translateSelection({fromShortcut: true});
    }

    /**
     * Read the PRIMARY selection, then translate it. When it is empty and
     * the clipboard fallback is on, read CLIPBOARD instead. Runs on menu
     * open, on the Translate button and on the shortcut.
     *
     * @param {object} [options] - passed on to _translate()
     */
    _translateSelection(options = {}) {
        const cancellable = this._renewCancellable();
        const clipboard = St.Clipboard.get_default();
        const onText = (type, text) => {
            // The popup may have been destroyed, or a newer click made, while the shell read the selection.
            if (cancellable.is_cancelled())
                return;
            let selection = cleanSelection(text);
            // A copied result read back would be translated back; treat it as nothing.
            if (type === St.ClipboardType.CLIPBOARD && selection === this._resultLabel.text)
                selection = '';
            if (selection) {
                this._translate(selection, cancellable, options);
            } else if (type === St.ClipboardType.PRIMARY && this._settings.get_boolean('clipboard-fallback')) {
                clipboard.get_text(St.ClipboardType.CLIPBOARD, (_clipboard, copied) => onText(St.ClipboardType.CLIPBOARD, copied));
            } else {
                this._sourceLabel.visible = false;
                this._showStatus(_('No text to translate. Select some text, then click Translate.'));
            }
        };
        clipboard.get_text(St.ClipboardType.PRIMARY, (_clipboard, text) => onText(St.ClipboardType.PRIMARY, text));
    }

    /**
     * Send text to DeepL and show the result. Foreign text goes to the main
     * language; text already in the main language goes to the secondary
     * language, which costs a second request.
     *
     * @param {string} text - text the user chose to send
     * @param {Gio.Cancellable} cancellable - from _renewCancellable()
     * @param {object} [options] - reuse: keep the shown result when the
     *   same text and settings produced it; fromShortcut: the shortcut asked;
     *   sourceIsMain: the text is known to be in the main language
     */
    async _translate(text, cancellable, options = {}) {
        const formality = this._settings.get_string('formality');
        const styleNotes = this._settings.get_value('style-notes').deepUnpack();
        const allNote = this._settings.get_string('style-note-all').trim();
        const request = JSON.stringify([text, this._mainLanguage(), this._secondaryLanguage(), formality, allNote, styleNotes]);
        if (options.reuse && request === this._shownRequest)
            return;
        this._shownRequest = null;

        this._sourceLabel.text = text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}…` : text;
        this._sourceLabel.visible = true;
        this._showStatus(_('Translating…'));

        try {
            const translator = await this._getTranslator(cancellable);
            if (!translator) {
                this._showStatus(_('Set your DeepL API key in Preferences.'));
                return;
            }

            const requestOptions = target => ({formality, allNote, styleNote: styleNotes[target] ?? '', cancellable});

            const mainLanguage = this._mainLanguage();
            let target = options.sourceIsMain ? this._secondaryLanguage() : mainLanguage;
            let result = await translator.translate(text, null, target, requestOptions(target));
            if (!options.sourceIsMain && isSameLanguage(result.detectedSourceLang, mainLanguage)) {
                target = this._secondaryLanguage();
                result = await translator.translate(text, null, target, requestOptions(target));
            }

            this._directionLabel.text = `${getLanguageName(result.detectedSourceLang)} → ${getLanguageName(target)}`;
            this._noteHint.text = _('Style note not used for %s (DeepL: %s). Translated without it.')
                .format(getLanguageName(target), result.styleNoteReason);
            this._noteHint.visible = result.styleNoteSkipped;
            this._resultLabel.text = result.text;
            this._copyButton.label = _('Copy to clipboard');
            this._copyButton.visible = true;
            this._shownRequest = request;
            this._shownMainText = target === mainLanguage ? null : text;

            const autoCopyKey = target === mainLanguage ? 'auto-copy-to-main' : 'auto-copy-to-secondary';
            if (this._settings.get_boolean(autoCopyKey)) {
                St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, result.text);
                this._copyButton.label = _('Copied');
                if (options.fromShortcut && this._settings.get_boolean('close-after-shortcut-copy'))
                    this.menu.close();
            }
        } catch (error) {
            // A cancelled request may fail in other ways too, such as a client replaced after a key change.
            if (cancellable.is_cancelled())
                return;
            this._showStatus(_('Error: %s').format(error.message));
        }
    }

    /**
     * Return a DeepL client for the key now in the keyring, or null when no
     * key is stored. Reading the key on every request picks up a key changed
     * in Preferences without a restart.
     *
     * @param {Gio.Cancellable} cancellable - cancels the keyring lookup
     * @returns {Promise<DeepLTranslator|null>}
     */
    async _getTranslator(cancellable) {
        const apiKey = await lookupApiKey(cancellable);
        if (!apiKey)
            return null;
        if (this._translator?.apiKey !== apiKey) {
            this._translator?.destroy();
            this._translator = new DeepLTranslator(apiKey);
        }
        return this._translator;
    }

    /**
     * Cancel the read or request in flight, so a stale answer never
     * overwrites a newer one, and return a fresh cancellable.
     *
     * @returns {Gio.Cancellable}
     */
    _renewCancellable() {
        this._cancellable.cancel();
        this._cancellable = new Gio.Cancellable();
        return this._cancellable;
    }

    /**
     * Show a status or error message in place of a result.
     *
     * @param {string} message - the text to show
     */
    _showStatus(message) {
        this._shownRequest = null;
        this._shownMainText = null;
        this._directionLabel.text = '';
        this._noteHint.visible = false;
        this._resultLabel.text = message;
        this._copyButton.visible = false;
    }

    /**
     * @returns {string} the main language setting, or 'EN' when invalid
     */
    _mainLanguage() {
        const code = this._settings.get_string('main-language');
        return isValidLanguage(code) ? code : 'EN';
    }

    /**
     * @returns {string[]} the valid secondary languages, at least one
     */
    _secondaryLanguages() {
        const codes = this._settings.get_string('available-languages')
            .split(',')
            .map(code => code.trim())
            .filter(isValidLanguage);
        return codes.length > 0 ? [...new Set(codes)] : ['ES'];
    }

    /**
     * @returns {string} the chosen secondary language, or the first one
     *   when the saved choice is no longer in the list
     */
    _secondaryLanguage() {
        const codes = this._secondaryLanguages();
        const last = this._settings.get_string('last-used-language');
        return codes.includes(last) ? last : codes[0];
    }

    _updateLanguageButton() {
        this._languageButton.label = _('Secondary language: %s')
            .format(getLanguageName(this._secondaryLanguage()));
    }

    /**
     * Move to the next secondary language. When the popup shows main-language
     * text translated to a secondary language, send that text again to the
     * new one, in a single request; a result in the main language does not
     * depend on the secondary language, so nothing is sent then.
     */
    _cycleSecondaryLanguage() {
        const codes = this._secondaryLanguages();
        if (codes.length < 2)
            return;
        const next = codes[(codes.indexOf(this._secondaryLanguage()) + 1) % codes.length];
        this._settings.set_string('last-used-language', next);
        if (this._shownMainText)
            this._translate(this._shownMainText, this._renewCancellable(), {sourceIsMain: true});
    }
});
