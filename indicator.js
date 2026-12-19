// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * The panel button and its popup. Shell process only.
 *
 * Opening the popup reads nothing and sends nothing. The text selection is
 * read, and sent to DeepL, only when the user clicks "Translate selected
 * text" or presses the shortcut they set in Preferences (none by default).
 * The clipboard is written only when the user clicks "Copy to clipboard".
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

// Keybinding names are global in the shell; a name of its own lets this edition run next to the main one.
const SHORTCUT_KEY = 'ctt-translate-shortcut';
const PREVIEW_LENGTH = 300;
const PANEL_ICON = 'automagic-translate-symbolic';
// Secondary text fades by opacity, not a fixed color, so it suits light and dark popups alike.
const DIM_OPACITY = 166;
// The top-row label fades less than body text, so it reads as a label, not as more text.
const LABEL_OPACITY = 210;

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
 * Fade an actor to mark it as secondary text.
 *
 * @param {Clutter.Actor} actor - the actor to fade
 * @param {number} [opacity] - 0 to 255, DIM_OPACITY by default
 * @returns {Clutter.Actor} the same actor
 */
function dim(actor, opacity = DIM_OPACITY) {
    actor.opacity = opacity;
    return actor;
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
        super(0.0, _('Automagic Panel Translator'));

        this._extension = extension;
        this._settings = extension.getSettings();
        this._cancellable = new Gio.Cancellable();
        this._translator = null;
        this._resultInSecondary = false;

        // Our own file: themed icon names come and go between GNOME versions.
        this.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${extension.path}/icons/${PANEL_ICON}.svg`),
            style_class: 'system-status-icon',
        }));
        this._buildPopup();
        this._updateLanguageButton();

        this._languagesChangedId = this._settings.connect('changed', (_settings, key) => {
            if (key === 'available-languages' || key === 'last-used-language')
                this._updateLanguageButton();
        });

        // An empty shortcut setting binds nothing, so the default adds no key.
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

    /**
     * Build the popup: a header, the intro (Translate button and hint), and
     * the output, which stays hidden until the first result or status.
     */
    _buildPopup() {
        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-translator-box',
        });
        box.add_child(this._buildHeader());
        box.add_child(this._buildIntro());
        box.add_child(this._buildOutput());

        const item = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'automagic-menu-item',
        });
        item.add_child(box);
        this.menu.addMenuItem(item);
    }

    /**
     * Build the top row: the direction of the shown result, or the
     * extension's name when there is none, and the Preferences button.
     *
     * @returns {St.BoxLayout} the top row
     */
    _buildHeader() {
        const header = new St.BoxLayout({style_class: 'automagic-header-box'});
        const headerLabel = cls => dim(new St.Label({
            style_class: `automagic-header-label ${cls}`,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }), LABEL_OPACITY);
        this._titleLabel = headerLabel('automagic-header-title');
        this._titleLabel.text = _('Automagic Panel Translator');
        header.add_child(this._titleLabel);
        this._directionLabel = headerLabel('automagic-direction-label');
        header.add_child(this._directionLabel);
        const settingsButton = new St.Button({
            style_class: 'automagic-settings-button',
            accessible_name: _('Preferences'),
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
            child: new St.Icon({
                icon_name: 'preferences-system-symbolic',
                style_class: 'automagic-small-icon',
            }),
        });
        settingsButton.connect('clicked', () => {
            this.menu.close();
            this._extension.openPreferences();
        });
        header.add_child(settingsButton);
        return header;
    }

    /**
     * @returns {St.BoxLayout} the Translate button and the hint that says
     *   what a click reads and sends
     */
    _buildIntro() {
        const intro = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-section',
        });
        const translateButton = new St.Button({
            label: _('Translate selected text'),
            style_class: 'button automagic-translate-button',
            can_focus: true,
            x_expand: true,
        });
        translateButton.connect('clicked', () => this._translateSelection());
        intro.add_child(translateButton);
        intro.add_child(dim(this._wrappingLabel(
            _('Sends your selection (primary clipboard) to DeepL.'),
            'automagic-hint-label')));
        return intro;
    }

    /**
     * Build the source preview, the style-note hint, the result box, and
     * the bottom row with the language pill and the copy button.
     *
     * @returns {St.BoxLayout} the output section, hidden until _showOutput()
     */
    _buildOutput() {
        this._outputBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-section',
            visible: false,
        });
        const box = this._outputBox;

        // The CSS max-height on this class makes Pango stop at two lines and ellipsize.
        this._sourceLabel = dim(this._wrappingLabel('', 'automagic-source-text'));
        // St.Label paints no CSS border, so the bar is a widget of its own; the row shows while the label does.
        const sourceRow = new St.BoxLayout({style_class: 'automagic-source-row'});
        sourceRow.add_child(new St.Widget({style_class: 'automagic-source-bar', y_expand: true}));
        sourceRow.add_child(this._sourceLabel);
        this._sourceLabel.bind_property('visible', sourceRow, 'visible', GObject.BindingFlags.SYNC_CREATE);
        this._sourceLabel.visible = false;
        box.add_child(sourceRow);

        this._noteHint = dim(this._wrappingLabel('', 'automagic-note-hint'));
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

        this._bottomRow = new St.BoxLayout({style_class: 'automagic-bottom-row'});
        this._languageLabel = new St.Label({y_align: Clutter.ActorAlign.CENTER});
        const languageContent = new St.BoxLayout({style_class: 'automagic-pill-box'});
        languageContent.add_child(this._languageLabel);
        languageContent.add_child(new St.Icon({
            icon_name: 'media-playlist-repeat-symbolic',
            style_class: 'automagic-small-icon',
        }));
        this._languageButton = new St.Button({
            style_class: 'automagic-pill automagic-lang-button',
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
            child: languageContent,
        });
        this._languageButton.connect('clicked', () => this._cycleSecondaryLanguage());
        this._bottomRow.add_child(this._languageButton);

        this._copyIcon = new St.Icon({
            icon_name: 'object-select-symbolic',
            style_class: 'automagic-small-icon',
            visible: false,
        });
        this._copyLabel = new St.Label({y_align: Clutter.ActorAlign.CENTER});
        const copyContent = new St.BoxLayout({style_class: 'automagic-pill-box'});
        copyContent.add_child(this._copyIcon);
        copyContent.add_child(this._copyLabel);
        this._copyButton = new St.Button({
            style_class: 'automagic-pill automagic-copy-button',
            can_focus: true,
            x_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.CENTER,
            visible: false,
            child: copyContent,
        });
        this._copyButton.connect('clicked', () => {
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, this._resultLabel.text);
            this._setCopied(true);
        });
        this._bottomRow.add_child(this._copyButton);
        box.add_child(this._bottomRow);
        this._setCopied(false);
        return box;
    }

    /**
     * Show the copy button as "Copied" with a check, or as "Copy to clipboard".
     *
     * @param {boolean} copied - whether the shown result is on the clipboard
     */
    _setCopied(copied) {
        this._copyLabel.text = copied ? _('Copied') : _('Copy to clipboard');
        this._copyIcon.visible = copied;
        this._copyButton.accessible_name = this._copyLabel.text;
    }

    /**
     * Show the output section, then show or hide the parts of the top and
     * bottom rows by what they have to show.
     */
    _showOutput() {
        this._outputBox.visible = true;
        this._updateRows();
    }

    /**
     * Show the language pill only while the shown result went into a
     * secondary language, or a new request runs after one, and there is
     * another language to cycle to; a result in the main language does not
     * depend on that choice. The top row shows the direction when there is
     * one, else the extension's name; the bottom row hides when both its
     * buttons do.
     */
    _updateRows() {
        this._languageButton.visible = this._resultInSecondary && this._secondaryLanguages().length > 1;
        this._directionLabel.visible = this._directionLabel.text !== '';
        this._titleLabel.visible = !this._directionLabel.visible;
        this._bottomRow.visible = this._languageButton.visible || this._copyButton.visible;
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
        if (!this.menu.isOpen)
            this.menu.open();
        this._translateSelection();
    }

    /**
     * Read the PRIMARY selection, then translate it. Runs only from the
     * Translate button or the user's shortcut.
     */
    _translateSelection() {
        const cancellable = this._renewCancellable();
        St.Clipboard.get_default().get_text(St.ClipboardType.PRIMARY, (_clipboard, text) => {
            // The popup may have been destroyed, or a newer click made, while the shell read the selection.
            if (cancellable.is_cancelled())
                return;
            const selection = cleanSelection(text);
            if (selection) {
                this._translate(selection, cancellable);
            } else {
                this._sourceLabel.visible = false;
                this._showStatus(this._nothingSelectedText());
            }
        });
    }

    /**
     * @returns {string} the status shown when the selection holds no text
     */
    _nothingSelectedText() {
        return _('No text to translate. Select some text, then click Translate.');
    }

    /**
     * Send text to DeepL and show the result. Foreign text goes to the main
     * language; text already in the main language goes to the secondary
     * language, which costs a second request.
     *
     * @param {string} text - text the user chose to send
     * @param {Gio.Cancellable} cancellable - from _renewCancellable()
     */
    async _translate(text, cancellable) {
        // Pango drops whole paragraphs past the height limit without an ellipsis, so the preview is one paragraph.
        const preview = text.replace(/\s*\n\s*/g, ' ');
        this._sourceLabel.text = preview.length > PREVIEW_LENGTH ? `${preview.slice(0, PREVIEW_LENGTH)}…` : preview;
        this._sourceLabel.visible = true;
        this._showStatus(_('Translating…'), true);

        try {
            const translator = await this._getTranslator(cancellable);
            if (!translator) {
                this._showStatus(_('Set your DeepL API key in Preferences.'));
                return;
            }

            const formality = this._settings.get_string('formality');
            const styleNotes = this._settings.get_value('style-notes').deepUnpack();
            const allNote = this._settings.get_string('style-note-all').trim();
            const options = target => ({formality, allNote, styleNote: styleNotes[target] ?? '', cancellable});

            const mainLanguage = this._mainLanguage();
            let target = mainLanguage;
            let result = await translator.translate(text, null, target, options(target));
            if (isSameLanguage(result.detectedSourceLang, mainLanguage)) {
                target = this._secondaryLanguage();
                result = await translator.translate(text, null, target, options(target));
            }

            this._directionLabel.text = `${getLanguageName(result.detectedSourceLang)} → ${getLanguageName(target)}`;
            this._noteHint.text = _('Style note not used for %s (DeepL: %s). Translated without it.')
                .format(getLanguageName(target), result.styleNoteReason);
            this._noteHint.visible = result.styleNoteSkipped;
            this._resultLabel.text = result.text;
            this._resultInSecondary = target !== mainLanguage;
            this._setCopied(false);
            this._copyButton.visible = true;
            this._showOutput();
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
     * @param {boolean} [keepPill] - keep the language pill as it is, so it
     *   does not flicker while a new request runs
     */
    _showStatus(message, keepPill = false) {
        if (!keepPill)
            this._resultInSecondary = false;
        this._directionLabel.text = '';
        this._noteHint.visible = false;
        this._resultLabel.text = message;
        this._copyButton.visible = false;
        this._showOutput();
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

    /**
     * Show the chosen secondary language on the pill.
     */
    _updateLanguageButton() {
        const name = getLanguageName(this._secondaryLanguage());
        this._languageLabel.text = name;
        this._languageButton.accessible_name = _('Secondary language: %s').format(name);
        this._updateRows();
    }

    /**
     * Move to the next secondary language. Sends nothing: the next click on
     * "Translate selected text" uses it.
     */
    _cycleSecondaryLanguage() {
        const codes = this._secondaryLanguages();
        if (codes.length < 2)
            return;
        const next = codes[(codes.indexOf(this._secondaryLanguage()) + 1) % codes.length];
        this._settings.set_string('last-used-language', next);
    }
});
