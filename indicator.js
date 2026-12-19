// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * The panel button and its popup. Shell process only.
 *
 * Main edition: opening the popup reads the text selection and sends it to
 * DeepL at once, as does the shortcut; the popup has no Translate button,
 * since while it is open the selection cannot change. Reopening it on the same selection, with the same settings, shows
 * the result again without a new request. With auto-copy on for the
 * direction, a fresh result goes to the clipboard at once. With the
 * clipboard fallback on, an empty selection makes it read the clipboard,
 * unless the clipboard still holds the last result this indicator wrote.
 * With close-after-shortcut-copy on, a shortcut whose result was copied
 * closes the popup, so the user can paste at once. Changing the secondary
 * language sends the shown main-language text again, to the new language;
 * during a request into a secondary language it cancels and sends again.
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

// Keybinding names are global in the shell; the CTT Edition binds a name of its own, so both can run together.
const SHORTCUT_KEY = 'translate-shortcut';
const PREVIEW_LENGTH = 300;
const PANEL_ICON = 'automagic-translate-symbolic';
// Secondary text fades by opacity, not a fixed color, so it suits light and dark popups alike.
const DIM_OPACITY = 179;
// Labels fade less than secondary text, so they read as headings, not as more text.
const LABEL_OPACITY = 204;
const EMPTY_ICON_OPACITY = 128;
const LINE_HEIGHT = 1.4;
const DEEPL_ACCOUNT_URL = 'https://www.deepl.com/your-account';
// DeepL answers 403 to a wrong key, which only Preferences can fix, and 456 when the quota is used up.
const ERROR_ACTIONS = {403: 'preferences', 456: 'account'};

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
 * Turn a GSettings accelerator into the label a user reads, without GTK,
 * which the shell process may not load. Unknown modifiers keep their name.
 *
 * @example shortcutLabel('<Control><Alt>y') === 'Ctrl+Alt+Y'
 * @param {string} accel - for example '<Super>t'
 * @returns {string} for example 'Super+T'
 */
function shortcutLabel(accel) {
    const names = {Control: 'Ctrl', Ctrl: 'Ctrl', Primary: 'Ctrl', Mod1: 'Alt'};
    const modifiers = [...accel.matchAll(/<([^>]+)>/g)].map(([, m]) => names[m] ?? m);
    const key = accel.replace(/<[^>]+>/g, '');
    const keyLabel = key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
    return [...modifiers, keyLabel].join('+');
}

/**
 * Normalize text for comparing a clipboard with a result we wrote: the
 * clipboard text goes through cleanSelection(), which drops blank lines, so
 * both sides are cleaned and every run of whitespace becomes one space.
 *
 * @param {string|null} text - any text
 * @returns {string} the comparable form, '' for none
 */
function comparable(text) {
    return cleanSelection(text).replace(/\s+/g, ' ');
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
 * A scroll view whose height fits its content at the width the content
 * really gets. St measures the content as if a possible vertical scrollbar
 * took width, even an overlay one, so a result that fits got sized for one
 * more wrapped line and showed an empty line at the bottom.
 */
const ResultScrollView = GObject.registerClass(
class ResultScrollView extends St.ScrollView {
    vfunc_get_preferred_height(forWidth) {
        const [min, nat] = super.vfunc_get_preferred_height(forWidth);
        const child = this.get_child();
        if (forWidth < 0 || !child)
            return [min, nat];
        const node = this.get_theme_node();
        const [, childNat] = child.get_preferred_height(node.adjust_for_width(forWidth));
        // The theme's own adjustment adds the padding and keeps the CSS max-height.
        const [, fitted] = node.adjust_preferred_height(0, childNat);
        return [min, Math.min(nat, fitted)];
    }
});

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
        this._shownRequest = null;
        this._openingByShortcut = false;
        this._shownMainText = null;
        this._lastWritten = null;
        this._pending = null;

        // Our own file: themed icon names come and go between GNOME versions.
        this.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${extension.path}/icons/${PANEL_ICON}.svg`),
            style_class: 'system-status-icon',
        }));
        this._buildPopup();
        this._updateLanguageChips();
        this._copyButton.connect('clicked', () => {
            this._lastWritten = comparable(this._resultLabel.text);
        });

        this.menu.connect('open-state-changed', (_menu, open) => {
            if (open && !this._openingByShortcut)
                this._translateSelection({reuse: true});
        });

        this._languagesChangedId = this._settings.connect('changed', (_settings, key) => {
            if (key === 'available-languages' || key === 'last-used-language')
                this._updateLanguageChips();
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

    /**
     * Build the popup: the output, which stays hidden until the first
     * result or status, and the footer with the Preferences and copy
     * buttons.
     */
    _buildPopup() {
        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-translator-box',
        });
        box.add_child(this._buildOutput());
        box.add_child(this._buildFooter());

        // Not reactive: false, which St styles as insensitive and greys every text in the popup.
        const item = new PopupMenu.PopupBaseMenuItem({
            activate: false,
            hover: false,
            can_focus: false,
            style_class: 'automagic-menu-item',
        });
        item.add_child(box);
        this.menu.addMenuItem(item);
    }

    /**
     * Build the output: the source preview; the result group, with the
     * direction row and its language chips, the style-note hint and the
     * result card; and the empty state shown in place of the card when
     * nothing is selected.
     *
     * @returns {St.BoxLayout} the output, hidden until _showOutput()
     */
    _buildOutput() {
        this._outputBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-output',
            visible: false,
        });
        const box = this._outputBox;

        // The CSS max-height on this class makes Pango stop at two lines and ellipsize.
        this._sourceLabel = dim(this._wrappingLabel('', 'automagic-source-text'));
        this._setLineHeight(this._sourceLabel);
        // The quiet block is a Bin, not the label's own background, so the fade of the text does not fade it.
        const sourceBlock = new St.Bin({style_class: 'automagic-source', x_expand: true, child: this._sourceLabel});
        this._sourceLabel.bind_property('visible', sourceBlock, 'visible', GObject.BindingFlags.SYNC_CREATE);
        this._sourceLabel.visible = false;
        box.add_child(sourceBlock);

        this._resultGroup = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-group',
        });
        this._directionRow = new St.BoxLayout({style_class: 'automagic-direction-row'});
        this._directionLabel = dim(new St.Label({
            style_class: 'automagic-direction-label',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }), LABEL_OPACITY);
        this._directionRow.add_child(this._directionLabel);
        this._languageChips = new St.BoxLayout({
            style_class: 'automagic-lang-chips',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._directionRow.add_child(this._languageChips);
        this._resultGroup.add_child(this._directionRow);

        this._noteHint = dim(this._wrappingLabel('', 'automagic-note-hint'));
        this._noteHint.visible = false;
        this._resultGroup.add_child(this._noteHint);

        this._resultCard = new ResultScrollView({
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
        this._setLineHeight(this._resultLabel);
        // St.Label ellipsizes by default; a long result must keep every line so it can scroll.
        this._resultLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        // An error shows a warning icon in place of an "Error:" prefix.
        this._errorIcon = new St.Icon({
            icon_name: 'dialog-warning-symbolic',
            style_class: 'automagic-error-icon',
            accessible_name: _('Error'),
            y_align: Clutter.ActorAlign.START,
            visible: false,
        });
        const resultRow = new St.BoxLayout({x_expand: true});
        resultRow.add_child(this._errorIcon);
        resultRow.add_child(this._resultLabel);
        scrollBox.add_child(resultRow);
        this._resultCard.set_child(scrollBox);
        this._resultGroup.add_child(this._resultCard);
        box.add_child(this._resultGroup);

        this._emptyState = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'automagic-empty-state',
            x_expand: true,
            visible: false,
        });
        this._emptyState.add_child(dim(new St.Icon({
            icon_name: 'input-mouse-symbolic',
            style_class: 'automagic-empty-icon',
            x_align: Clutter.ActorAlign.CENTER,
        }), EMPTY_ICON_OPACITY));
        this._emptyState.add_child(new St.Label({
            text: _('Nothing selected'),
            style_class: 'automagic-empty-heading',
            x_align: Clutter.ActorAlign.CENTER,
        }));
        this._emptyCaption = dim(new St.Label({
            style_class: 'automagic-empty-caption',
            x_align: Clutter.ActorAlign.CENTER,
        }));
        this._emptyState.add_child(this._emptyCaption);
        box.add_child(this._emptyState);
        return box;
    }

    /**
     * Build the footer: the Preferences button on the left, then the
     * action an error offers, and the copy button on the right.
     *
     * @returns {St.BoxLayout} the footer, always shown
     */
    _buildFooter() {
        const footer = new St.BoxLayout({style_class: 'automagic-footer'});
        const settingsButton = new St.Button({
            style_class: 'automagic-settings-button',
            accessible_name: _('Preferences'),
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
            // GNOME 48 and 49 themes have no emblem-system-symbolic; the older gear name stands in.
            child: new St.Icon({
                gicon: Gio.ThemedIcon.new_from_names(['emblem-system-symbolic', 'preferences-system-symbolic']),
                style_class: 'automagic-icon',
            }),
        });
        settingsButton.connect('clicked', () => this._openPreferences());
        footer.add_child(settingsButton);
        // The gear stays alone on the left; whatever the state offers sits on the right.
        footer.add_child(new St.Widget({x_expand: true}));

        this._preferencesAction = this._flatButton('preferences-system-symbolic', _('Open Preferences'));
        this._preferencesAction.connect('clicked', () => this._openPreferences());
        footer.add_child(this._preferencesAction);
        this._accountAction = this._flatButton('send-to-symbolic', _('Open DeepL account'));
        this._accountAction.connect('clicked', () => {
            this.menu.close();
            Gio.AppInfo.launch_default_for_uri(DEEPL_ACCOUNT_URL, global.create_app_launch_context(0, -1));
        });
        footer.add_child(this._accountAction);
        this._setAction(null);

        this._copyButton = this._flatButton('edit-copy-symbolic', '');
        this._copyButton.add_style_class_name('automagic-copy-button');
        this._copyButton.visible = false;
        this._copyButton.connect('clicked', () => {
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, this._resultLabel.text);
            this._setCopied(true);
        });
        footer.add_child(this._copyButton);
        this._setCopied(false);
        return footer;
    }

    /**
     * @param {string} iconName - a symbolic icon name
     * @param {string} text - the button's label
     * @returns {St.Button} a flat button whose child holds an icon, then a label
     */
    _flatButton(iconName, text) {
        const content = new St.BoxLayout({style_class: 'automagic-button-box'});
        content.add_child(new St.Icon({icon_name: iconName, style_class: 'automagic-small-icon'}));
        content.add_child(new St.Label({text, y_align: Clutter.ActorAlign.CENTER}));
        return new St.Button({
            style_class: 'automagic-flat-button',
            can_focus: true,
            accessible_name: text,
            y_align: Clutter.ActorAlign.CENTER,
            child: content,
        });
    }

    /**
     * Show at most one error action in the footer.
     *
     * @param {string|null} action - 'preferences', 'account' or null
     */
    _setAction(action) {
        this._preferencesAction.visible = action === 'preferences';
        this._accountAction.visible = action === 'account';
    }

    /**
     * Close the popup and open the Preferences window.
     */
    _openPreferences() {
        this.menu.close();
        this._extension.openPreferences();
    }

    /**
     * @returns {string} the copy button's label before a copy
     */
    _copyText() {
        return _('Copy');
    }

    /**
     * Show the copy button as "Copied" with a check, or as a copy icon and
     * _copyText().
     *
     * @param {boolean} copied - whether the shown result is on the clipboard
     */
    _setCopied(copied) {
        const [icon, label] = this._copyButton.get_child().get_children();
        label.text = copied ? _('Copied') : this._copyText();
        icon.icon_name = copied ? 'object-select-symbolic' : 'edit-copy-symbolic';
        // Copied is a state, not a call to act: no fill, a success check; a click copies again.
        if (copied)
            this._copyButton.add_style_class_name('automagic-copied');
        else
            this._copyButton.remove_style_class_name('automagic-copied');
        this._copyButton.accessible_name = copied ? _('Copied') : _('Copy to clipboard');
    }

    /**
     * Show the output, then show or hide the rows by what they have to show.
     */
    _showOutput() {
        this._outputBox.visible = true;
        this._updateRows();
    }

    /**
     * Show the language chips only while the shown result went into a
     * secondary language, or a new request runs after one, and there is
     * another language to choose; a result in the main language does not
     * depend on that choice. The direction row hides when it has neither a
     * direction nor chips.
     */
    _updateRows() {
        this._languageChips.visible = this._resultInSecondary && this._secondaryLanguages().length > 1;
        this._directionLabel.visible = this._directionLabel.text !== '';
        this._directionRow.visible = this._directionLabel.visible || this._languageChips.visible;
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

    /**
     * Give a label of running text a line height of 1.4, which St CSS
     * cannot set.
     *
     * @param {St.Label} label - the label
     */
    _setLineHeight(label) {
        const attributes = new Pango.AttrList();
        attributes.insert(Pango.attr_line_height_new(LINE_HEIGHT));
        label.clutter_text.attributes = attributes;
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
     * open and on the shortcut.
     *
     * @param {object} [options] - passed on to _translate()
     */
    _translateSelection(options = {}) {
        const cancellable = this._renewCancellable();
        // The request in flight is cancelled; a pill click before the read ends must not resend its text.
        this._pending = null;
        const clipboard = St.Clipboard.get_default();
        const onText = (type, text) => {
            // The popup may have been destroyed, or a newer click made, while the shell read the selection.
            if (cancellable.is_cancelled())
                return;
            let selection = cleanSelection(text);
            // A result we wrote, read back, would be translated back; treat it as nothing
            // for as long as the clipboard still holds it, across opens.
            if (type === St.ClipboardType.CLIPBOARD && this._lastWritten !== null && comparable(selection) === this._lastWritten)
                selection = '';
            if (selection) {
                this._translate(selection, cancellable, options);
            } else if (type === St.ClipboardType.PRIMARY && this._settings.get_boolean('clipboard-fallback')) {
                clipboard.get_text(St.ClipboardType.CLIPBOARD, (_clipboard, copied) => onText(St.ClipboardType.CLIPBOARD, copied));
            } else {
                this._sourceLabel.visible = false;
                this._showStatus(this._nothingSelectedText(), {empty: true});
            }
        };
        clipboard.get_text(St.ClipboardType.PRIMARY, (_clipboard, text) => onText(St.ClipboardType.PRIMARY, text));
    }

    /**
     * @returns {string} the status shown when the selection holds no text
     */
    _nothingSelectedText() {
        const accel = this._settings.get_strv(SHORTCUT_KEY)[0];
        if (!accel)
            return _('Select text, then open this menu.');
        return _('Select text, then press %s.').format(shortcutLabel(accel));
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
        const mainLanguage = this._mainLanguage();
        const secondaryAtStart = this._secondaryLanguage();
        const requestKey = secondary => JSON.stringify([text, mainLanguage, secondary, formality, allNote, styleNotes]);
        if (options.reuse && requestKey(secondaryAtStart) === this._shownRequest)
            return;
        this._shownRequest = null;
        // A pill click while this runs resends to the new language once the text is known to be in the main one.
        const pending = {text, sourceIsMain: Boolean(options.sourceIsMain), cancellable};
        this._pending = pending;

        // Pango drops whole paragraphs past the height limit without an ellipsis, so the preview is one paragraph.
        const preview = text.replace(/\s*\n\s*/g, ' ');
        this._sourceLabel.text = preview.length > PREVIEW_LENGTH ? `${preview.slice(0, PREVIEW_LENGTH)}…` : preview;
        this._sourceLabel.visible = true;
        this._showStatus(_('Translating…'), {keepPill: true});

        try {
            const translator = await this._getTranslator(cancellable);
            // A completion already queued may still succeed after cancel(); a cancelled request writes nothing.
            if (cancellable.is_cancelled())
                return;
            if (!translator) {
                this._showStatus(_('Set your DeepL API key in Preferences.'), {error: true, action: 'preferences'});
                return;
            }

            const requestOptions = target => ({formality, allNote, styleNote: styleNotes[target] ?? '', cancellable});

            let target = options.sourceIsMain ? this._secondaryLanguage() : mainLanguage;
            let result = await translator.translate(text, null, target, requestOptions(target));
            if (cancellable.is_cancelled())
                return;
            if (!options.sourceIsMain && isSameLanguage(result.detectedSourceLang, mainLanguage)) {
                pending.sourceIsMain = true;
                target = this._secondaryLanguage();
                result = await translator.translate(text, null, target, requestOptions(target));
                if (cancellable.is_cancelled())
                    return;
            }

            this._directionLabel.text = `${getLanguageName(result.detectedSourceLang)} → ${getLanguageName(target)}`;
            this._noteHint.text = _('Style note not used for %s (DeepL: %s). Translated without it.')
                .format(getLanguageName(target), result.styleNoteReason);
            this._noteHint.visible = result.styleNoteSkipped;
            this._resultLabel.text = result.text;
            this._setError(false);
            this._resultInSecondary = target !== mainLanguage;
            this._setCopied(false);
            this._copyButton.visible = true;
            this._setAction(null);
            this._showOutput();
            this._shownRequest = requestKey(target === mainLanguage ? secondaryAtStart : target);
            this._shownMainText = target === mainLanguage ? null : text;

            const autoCopyKey = target === mainLanguage ? 'auto-copy-to-main' : 'auto-copy-to-secondary';
            if (this._settings.get_boolean(autoCopyKey)) {
                St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, result.text);
                this._lastWritten = comparable(result.text);
                this._setCopied(true);
                if (options.fromShortcut && this._settings.get_boolean('close-after-shortcut-copy'))
                    this.menu.close();
            }
        } catch (error) {
            // A cancelled request may fail in other ways too, such as a client replaced after a key change.
            if (cancellable.is_cancelled())
                return;
            this._showStatus(error.message, {error: true, action: ERROR_ACTIONS[error.status] ?? null});
        } finally {
            if (this._pending === pending)
                this._pending = null;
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
     * @param {object} [options] - how to show it
     * @param {boolean} [options.keepPill] - keep the language chips as they
     *   are, so they do not flicker while a new request runs
     * @param {boolean} [options.error] - style the message as an error
     * @param {string|null} [options.action] - the footer action an error
     *   offers, see _setAction()
     * @param {boolean} [options.empty] - nothing selected: show the message
     *   as the empty state, with no card
     */
    _showStatus(message, {keepPill = false, error = false, action = null, empty = false} = {}) {
        if (!keepPill)
            this._resultInSecondary = false;
        this._shownRequest = null;
        this._shownMainText = null;
        this._directionLabel.text = '';
        this._noteHint.visible = false;
        this._resultLabel.text = message;
        this._emptyCaption.text = message;
        this._resultGroup.visible = !empty;
        this._emptyState.visible = empty;
        this._setError(error);
        this._copyButton.visible = false;
        this._setAction(action);
        this._showOutput();
    }

    /**
     * Style the result card as an error, with a warning icon, or as a
     * result.
     *
     * @param {boolean} isError - whether the card shows an error
     */
    _setError(isError) {
        this._errorIcon.visible = isError;
        if (isError)
            this._resultCard.add_style_class_name('automagic-error');
        else
            this._resultCard.remove_style_class_name('automagic-error');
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
     * Show one language chip per secondary language, with the chosen one
     * checked.
     */
    _updateLanguageChips() {
        const codes = this._secondaryLanguages();
        const chosen = this._secondaryLanguage();
        // A click changes only the choice; rebuilding would destroy the clicked chip and its keyboard focus.
        if (this._languageChips.get_children().map(chip => chip.label).join() !== codes.join()) {
            this._languageChips.destroy_all_children();
            for (const code of codes) {
                const chip = new St.Button({
                    label: code,
                    style_class: 'automagic-lang-chip',
                    accessible_name: getLanguageName(code),
                    can_focus: true,
                    y_align: Clutter.ActorAlign.CENTER,
                });
                chip.connect('clicked', () => this._chooseSecondaryLanguage(code));
                this._languageChips.add_child(chip);
            }
        }
        for (const chip of this._languageChips.get_children()) {
            chip.checked = chip.label === chosen;
            chip.opacity = chip.checked ? 255 : LABEL_OPACITY;
        }
        this._updateRows();
    }

    /**
     * Choose a secondary language. When the popup shows main-language
     * text translated to a secondary language, or a request for such text
     * runs, cancel it and send that text again to the new one, in a single
     * request; a result in the main language does not depend on the
     * secondary language, so nothing is sent then. A request still detecting
     * the language reads the new choice when it needs it.
     *
     * @param {string} code - one of _secondaryLanguages()
     */
    _chooseSecondaryLanguage(code) {
        if (code === this._secondaryLanguage())
            return;
        this._settings.set_string('last-used-language', code);
        const text = this._pending ? this._pending.sourceIsMain && this._pending.text : this._shownMainText;
        if (text)
            this._translate(text, this._renewCancellable(), {sourceIsMain: true});
    }
});
