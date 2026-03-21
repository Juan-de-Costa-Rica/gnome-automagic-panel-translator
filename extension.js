import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension, gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import {DeepLTranslator} from './translator.js';
import {SecureStorage} from './lib/keyring.js';
import {LANGUAGE_NAMES, SUPPORTED_LANGUAGES} from './lib/languageMap.js';

/**
 * Automagic Panel Translator Indicator
 *
 * GNOME Shell panel button that provides quick access to translation functionality.
 * Features automatic language detection, and smart language switching.
 *
 * Modes:
 * - Reading mode: Foreign text → Main language (with auto-copy option)
 * - Writing mode: Main language → Secondary language (with auto-copy option)
 */
const TranslatorIndicator = GObject.registerClass(
    class TranslatorIndicator extends PanelMenu.Button {
        /**
         * Initialize the translator indicator
         *
         * Sets up the UI, initializes the translator with secure API key from keyring,
         * and establishes settings watchers for dynamic configuration updates.
         *
         * @param {Extension} extension - The extension instance
         */
        _init(extension) {
            super._init(0.0, _('Automagic Panel Translator'), false);

            this._extension = extension;
            this._settings = extension.getSettings();
            this._translator = null;
            this._lastSourceText = ''; // Track last translated source text for smart auto-translate
            this._currentSelection = ''; // Store the current selection to translate
            this._cancellable = new Gio.Cancellable(); // Cancellable for async operations to prevent memory leaks

            // Create panel icon
            this._icon = new St.Icon({
                icon_name: 'accessories-character-map-symbolic',
                style_class: 'system-status-icon',
            });
            this.add_child(this._icon);

            // Build the UI
            this._buildUI();

            // Initialize translator with API key from keyring
            this._initializeTranslator();

            // Set up keyboard shortcut
            this._setupKeybinding();

            // No longer need to set focus since we removed the text entry

            // EGO COMPLIANCE: Don't translate on menu open.
            // Just grab the selection to show the user what text will be sent to DeepL.
            this._menuOpenStateChangedId = this.menu.connect('open-state-changed', (menu, isOpen) => {
                if (isOpen) {
                    this._updateSelectionPreview();
                } else {
                    this._copiedIndicator.visible = false;
                }
            });

        // API key updates are handled directly in prefs.js via keyring
        // No need to watch for settings changes here
        }

        /**
         * Build the user interface for the translation popup
         *
         * Creates:
         * - Header with title and settings button
         * - Clickable source text preview (translate trigger)
         * - Secondary language cycling indicator
         * - Translation result display with scrolling support
         * - Copied indicator
         *
         * @private
         */
        _buildUI() {
        // Create a custom menu item container
            const menuItem = new PopupMenu.PopupBaseMenuItem({
                reactive: false,
                can_focus: false,
            });

            // Main container
            const box = new St.BoxLayout({
                vertical: true,
                style_class: 'automagic-translator-box',
                style: 'padding: 10px; min-width: 400px; max-width: 500px;',
            });

            const headerBox = new St.BoxLayout({
                vertical: false,
                style: 'margin-bottom: 10px;',
            });

            const titleLabel = new St.Label({
                text: _('Automagic Panel Translator'),
                style_class: 'automagic-header-title',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            headerBox.add_child(titleLabel);

            const settingsButton = new St.Button({
                style_class: 'automagic-settings-button', // New flat style
                can_focus: true,
                x_align: Clutter.ActorAlign.END,
                y_align: Clutter.ActorAlign.CENTER,
                child: new St.Icon({
                    icon_name: 'preferences-system-symbolic', // Standard gear icon
                    style_class: 'popup-menu-icon',
                }),
            });
            settingsButton.connect('clicked', () => {
                this._extension.openPreferences();
                this.menu.close();
            });
            headerBox.add_child(settingsButton);

            box.add_child(headerBox);

            // Source text preview — clickable to trigger translation
            // (EGO Compliance: User sees what text will be sent, then explicitly clicks to translate)
            this._sourcePreviewBox = new St.BoxLayout({
                style_class: 'automagic-source-preview',
                style: 'background-color: rgba(255, 255, 255, 0.03); padding: 8px; border-radius: 4px; margin-bottom: 10px;',
                x_expand: true,
                reactive: true,
            });

            this._sourcePreview = new St.Label({
                text: '',
                style: 'color: #ccc; font-style: italic;',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._sourcePreview.clutter_text.line_wrap = true;
            this._sourcePreview.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            this._sourcePreview.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this._sourcePreview.clutter_text.max_width_chars = 50;

            this._translateIcon = new St.Icon({
                icon_name: 'media-playback-start-symbolic',
                style_class: 'popup-menu-icon',
                style: 'margin-left: 8px; color: #4CAF50;',
                y_align: Clutter.ActorAlign.CENTER,
            });

            this._sourcePreviewBox.add_child(this._sourcePreview);
            this._sourcePreviewBox.add_child(this._translateIcon);

            this._sourcePreviewBox.connect('button-press-event', () => {
                if (this._currentSelection && this._currentSelection.trim() !== '') {
                    this._performTranslation(this._currentSelection);
                }
                return Clutter.EVENT_STOP;
            });

            box.add_child(this._sourcePreviewBox);

            // Secondary language indicator — click to cycle through configured languages
            this._langIndicator = new St.Button({
                style_class: 'automagic-lang-indicator',
                x_align: Clutter.ActorAlign.END,
                x_expand: true,
                can_focus: true,
            });

            this._langIndicatorLabel = new St.Label({
                text: '',
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._langIndicator.set_child(this._langIndicatorLabel);

            this._langIndicator.connect('clicked', () => {
                this._cycleSecondaryLanguage();
            });

            box.add_child(this._langIndicator);

            // Translation direction + copied indicator row (e.g., "ES → EN  ✓ Copied")
            const statusBox = new St.BoxLayout({
                style: 'margin-bottom: 4px;',
                x_expand: true,
            });

            // Direction indicator (e.g., "ES → EN") — shows detected translation path
            this._directionLabel = new St.Label({
                text: '',
                style: 'color: rgba(255, 255, 255, 0.5); font-size: 0.9em;',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            statusBox.add_child(this._directionLabel);

            // Copied indicator (initially hidden)
            this._copiedIndicator = new St.Label({
                text: _('✓ Copied'),
                style: 'color: #4CAF50; font-size: 0.9em;',
                visible: false,
                y_align: Clutter.ActorAlign.CENTER,
            });
            statusBox.add_child(this._copiedIndicator);

            box.add_child(statusBox);

            // Translation result display with scrolling for long text
            const scrollView = new St.ScrollView({
                style: 'max-height: 300px;',
                x_expand: true,
                overlay_scrollbars: true,
            });
            scrollView.set_policy(St.PolicyType.NEVER, St.PolicyType.AUTOMATIC);

            // Create scrollable container (St.BoxLayout implements StScrollable)
            const scrollBox = new St.BoxLayout({
                vertical: true,
                x_expand: true,
            });

            this._resultLabel = new St.Label({
                text: '',
                style: 'background-color: rgba(255, 255, 255, 0.05); padding: 10px; border-radius: 4px; min-height: 60px;',
                x_expand: true,
                reactive: true, // Make it clickable
            });
            this._resultLabel.clutter_text.line_wrap = true;
            this._resultLabel.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            this._resultLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;

            // Add click handler for manual copy
            this._resultLabel.connect('button-press-event', (actor, event) => {
                const text = actor.get_text();
                // Only copy if we have a valid translation and it matches the clicked text
                if (this._lastTranslation && this._lastTranslation === text) {
                    this._manualCopyToClipboard(text);
                    return Clutter.EVENT_STOP;
                }
                return Clutter.EVENT_PROPAGATE;
            });

            scrollBox.add_child(this._resultLabel);
            scrollView.set_child(scrollBox);
            box.add_child(scrollView);

            menuItem.add_child(box);
            this.menu.addMenuItem(menuItem);

            // Initialize languages from settings with validation
            this._mainLanguage = this._settings.get_string('main-language');
            if (!SUPPORTED_LANGUAGES.includes(this._mainLanguage)) {
                // console.warn(`Automagic Panel Translator: Invalid main language ${this._mainLanguage}, using EN`);
                this._mainLanguage = 'EN';
                this._settings.set_string('main-language', 'EN');
            }
            this._currentSecondaryLang = this._settings.get_string('last-used-language');

            // Build language list from settings
            this._rebuildLanguageList();

            // Watch for language settings changes
            this._availableLangsChangedId = this._settings.connect('changed::available-languages', () => {
                this._rebuildLanguageList();
            });
        }

        /**
         * Rebuild the available languages list from settings
         *
         * Parses available-languages setting, validates codes,
         * and updates the language indicator label.
         *
         * @private
         */
        _rebuildLanguageList() {
            const availableLangsStr = this._settings.get_string('available-languages');
            this._availableLanguages = availableLangsStr.split(',')
                .map(code => code.trim())
                .filter(code => code && SUPPORTED_LANGUAGES.includes(code));

            if (this._availableLanguages.length === 0) {
                this._availableLanguages.push('ES');
            }

            // Ensure current language is still valid
            if (!this._availableLanguages.includes(this._currentSecondaryLang)) {
                this._currentSecondaryLang = this._availableLanguages[0];
                this._settings.set_string('last-used-language', this._currentSecondaryLang);
            }

            this._updateLangIndicator();
        }

        /**
         * Cycle to the next secondary language and trigger translation
         * @private
         */
        _cycleSecondaryLanguage() {
            if (this._availableLanguages.length <= 1)
                return;

            const currentIndex = this._availableLanguages.indexOf(this._currentSecondaryLang);
            const nextIndex = (currentIndex + 1) % this._availableLanguages.length;
            this._currentSecondaryLang = this._availableLanguages[nextIndex];
            this._settings.set_string('last-used-language', this._currentSecondaryLang);
            this._updateLangIndicator();

            // Re-translate with new language if we have text
            if (this._currentSelection && this._currentSelection.trim() !== '') {
                this._performTranslation(this._currentSelection);
            }
        }

        /**
         * Update the language indicator label
         * @private
         */
        _updateLangIndicator() {
            const name = LANGUAGE_NAMES[this._currentSecondaryLang] || this._currentSecondaryLang;
            if (this._availableLanguages.length > 1) {
                this._langIndicatorLabel.set_text(`→ ${name}  ⟳`);
            } else {
                this._langIndicatorLabel.set_text(`→ ${name}`);
            }
        }

        /**
         * Set up the global keyboard shortcut
         * @private
         */
        _setupKeybinding() {
            Main.wm.addKeybinding(
                'translate-shortcut',
                this._settings,
                Meta.KeyBindingFlags.NONE,
                Shell.ActionMode.ALL,
                () => {
                    this._onShortcutTriggered();
                }
            );
        }

        /**
         * Handle keyboard shortcut trigger
         * (EGO Compliance: User initiated action)
         * @private
         */
        _onShortcutTriggered() {
            // 1. Open the menu if not already open
            if (!this.menu.isOpen) {
                this.menu.open(true);
            }

            // 2. Mark as shortcut-triggered so we can auto-close after translation
            this._triggeredByShortcut = true;

            // 3. Perform translation after a tiny delay to ensure selection is updated
            // and the menu is ready
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
                if (this._currentSelection && this._currentSelection.trim() !== '') {
                    this._performTranslation(this._currentSelection);
                }
                return GLib.SOURCE_REMOVE;
            });
        }

        async _initializeTranslator() {
            try {
            // Attempt one-time migration from dconf to keyring
                await SecureStorage.migrateFromSettings(this._settings);

                // Retrieve API key from keyring
                const apiKey = await SecureStorage.retrieveApiKey();

                // Create or recreate translator with API key from keyring
                if (this._translator) {
                    this._translator.destroy();
                }
                this._translator = new DeepLTranslator(apiKey);

            } catch (error) {
                // console.error('Automagic Panel Translator: Failed to initialize translator:', error);
                // Create translator with empty key as fallback
                if (this._translator) {
                    this._translator.destroy();
                }
                this._translator = new DeepLTranslator('');
            }
        }

        /**
         * Update the selection preview in the popup
         * (EGO Compliance: User must know what text is being sent to the server)
         * @private
         */
        _updateSelectionPreview() {
            St.Clipboard.get_default().get_text(
                St.ClipboardType.PRIMARY,
                (clipboard, primaryText) => {
                    this._currentSelection = primaryText ? primaryText.trim() : '';
                    if (!this._currentSelection) {
                        this._sourcePreview.set_text(_('(No text selected)'));
                        this._sourcePreviewBox.set_reactive(false);
                        this._translateIcon.visible = false;
                        this._resultLabel.set_text('');
                        this._directionLabel.set_text('');
                    } else {
                        this._sourcePreview.set_text(this._currentSelection);
                        this._sourcePreviewBox.set_reactive(true);
                        this._translateIcon.visible = true;

                        // Restore cached translation if selection hasn't changed
                        if (this._currentSelection === this._lastSourceText && this._lastTranslation) {
                            this._resultLabel.set_text(this._lastTranslation);
                            this._directionLabel.set_text(this._lastDirection || '');
                        } else {
                            this._resultLabel.set_text('');
                            this._directionLabel.set_text('');
                        }
                    }
                }
            );
        }

        /**
         * Perform translation with smart language detection
         *
         * Smart logic:
         * - If detected language ≠ main language → translate to main (reading mode)
         * - If detected language = main language → translate to secondary (writing mode)
         *
         * @param {string} sourceText - Text to translate
         * @private
         */
        async _performTranslation(sourceText) {
            if (!sourceText || sourceText.trim() === '') {
                // console.warn('Automagic Panel Translator: Empty source text for translation');
                this._resultLabel.set_text(_('No text found. Select or copy text first.'));
                return;
            }

            // Store source text for comparison on next menu open
            this._lastSourceText = sourceText.trim();

            // Show loading state
            this._resultLabel.set_text(_('Translating...'));
            this._directionLabel.set_text('');

            // Read formality preference
            const formality = this._settings.get_string('formality');

            try {
            // Translate to main language first (auto-detect source).
            // This optimizes the common "reading mode" case to a single API call.
                const result = await this._translator.translate(
                    sourceText,
                    null, // Auto-detect source language
                    this._mainLanguage,
                    this._cancellable,
                    formality
                );

                let copied = false;

                if (result.detectedSourceLang && result.detectedSourceLang !== this._mainLanguage) {
                    // Reading mode: foreign text → main language (already done in 1 call)
                    this._resultLabel.set_text(result.text);
                    this._lastTranslation = result.text;
                    this._setDirection(result.detectedSourceLang, this._mainLanguage);
                    copied = this._autoCopyToClipboard(result.text, true);
                } else {
                    // Writing mode: main language text → translate to secondary language
                    const secondaryResult = await this._translator.translate(
                        sourceText,
                        null,
                        this._currentSecondaryLang,
                        this._cancellable,
                        formality
                    );

                    this._resultLabel.set_text(secondaryResult.text);
                    this._lastTranslation = secondaryResult.text;
                    this._setDirection(this._mainLanguage, this._currentSecondaryLang);
                    copied = this._autoCopyToClipboard(secondaryResult.text, false);
                }

                // Only auto-close if text was copied — otherwise user needs to read the result
                if (copied) {
                    this._scheduleAutoClose();
                }
            } catch (error) {
            // Handle cancellation silently
                if (error.message === 'Translation cancelled') {
                    // console.log('Automagic Panel Translator: Translation cancelled');
                    return;
                }

                // Log and display other errors
                // console.error('Automagic Panel Translator: Translation failed:', error);
                this._resultLabel.set_text(_('Error: %s').format(error.message));
            }
        }

        /**
         * Set and cache the translation direction label
         *
         * Displays the detected translation path (e.g., "ES → EN") using
         * human-readable language names from LANGUAGE_NAMES.
         *
         * @param {string} fromLang - Source language code
         * @param {string} toLang - Target language code
         * @private
         */
        _setDirection(fromLang, toLang) {
            const fromName = LANGUAGE_NAMES[fromLang] || fromLang;
            const toName = LANGUAGE_NAMES[toLang] || toLang;
            this._lastDirection = `${fromName} → ${toName}`;
            this._directionLabel.set_text(this._lastDirection);
        }

        /**
         * Auto-close menu after shortcut-triggered translation
         * Gives user ~1 second to see the result before closing
         * @private
         */
        _scheduleAutoClose() {
            if (!this._triggeredByShortcut)
                return;

            this._triggeredByShortcut = false;

            if (this._autoCloseTimeoutId) {
                GLib.Source.remove(this._autoCloseTimeoutId);
            }

            this._autoCloseTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
                this._autoCloseTimeoutId = null;
                if (this.menu.isOpen) {
                    this.menu.close(true);
                }
                return GLib.SOURCE_REMOVE;
            });
        }

        /**
         * Copy text to clipboard and show visual feedback
         * @param {string} text - Text to copy
         * @private
         */
        _manualCopyToClipboard(text) {
            // Copy translation to clipboard
            St.Clipboard.get_default().set_text(
                St.ClipboardType.CLIPBOARD,
                text
            );

            // Visual feedback - show "✓ Copied!" indicator
            this._copiedIndicator.visible = true;
        }

        /**
         * Auto-copy translation to clipboard based on settings
         *
         * Checks user preferences:
         * - auto-copy-to-primary: Copy when translating to main language
         * - auto-copy-to-secondary: Copy when translating to secondary language
         *
         * Shows "✓ Copied!" indicator when copy occurs.
         *
         * @param {string} text - Translated text to copy
         * @param {boolean} isMainLanguage - Whether the target language is the main language
         * @returns {boolean} Whether the text was actually copied
         * @private
         */
        _autoCopyToClipboard(text, isMainLanguage) {
            let shouldCopy = false;

            if (isMainLanguage) {
                shouldCopy = this._settings.get_boolean('auto-copy-to-primary');
            } else {
                shouldCopy = this._settings.get_boolean('auto-copy-to-secondary');
            }

            if (shouldCopy) {
                this._manualCopyToClipboard(text);
            } else {
                this._copiedIndicator.visible = false;
            }

            return shouldCopy;
        }

        /**
         * Cleanup resources and disconnect signals
         *
         * Must be called when indicator is destroyed to prevent memory leaks.
         * Disconnects settings watchers, menu signals, cancels pending operations,
         * and destroys translator instance.
         */
        destroy() {
            // Unregister keyboard shortcut
            Main.wm.removeKeybinding('translate-shortcut');

            if (this._settingsChangedId) {
                this._settings.disconnect(this._settingsChangedId);
                this._settingsChangedId = null;
            }

            if (this._availableLangsChangedId) {
                this._settings.disconnect(this._availableLangsChangedId);
                this._availableLangsChangedId = null;
            }

            if (this._menuOpenStateChangedId) {
                this.menu.disconnect(this._menuOpenStateChangedId);
                this._menuOpenStateChangedId = null;
            }

            // Cancel auto-close timer
            if (this._autoCloseTimeoutId) {
                GLib.Source.remove(this._autoCloseTimeoutId);
                this._autoCloseTimeoutId = null;
            }

            // Cancel any pending async operations
            if (this._cancellable) {
                this._cancellable.cancel();
                this._cancellable = null;
            }

            if (this._translator) {
                this._translator.destroy();
                this._translator = null;
            }

            super.destroy();
        }
    });

export default class AutomagicPanelTranslatorExtension extends Extension {
    enable() {
        this._indicator = new TranslatorIndicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}