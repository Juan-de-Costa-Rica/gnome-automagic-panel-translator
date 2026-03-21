import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {SecureStorage} from './lib/keyring.js';
import {getLanguageOptions} from './lib/languageMap.js';

export default class AutomagicPanelTranslatorPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        // Create preferences page
        const page = new Adw.PreferencesPage();
        window.add(page);

        // API Configuration group
        const apiGroup = new Adw.PreferencesGroup({
            title: _('API Configuration'),
            description: _('Configure your DeepL API settings'),
        });
        page.add(apiGroup);

        // API Key row - stored securely in GNOME Keyring
        const apiKeyRow = new Adw.PasswordEntryRow({
            title: _('DeepL API Key'),
        });
        apiGroup.add(apiKeyRow);

        // Load API key from keyring
        SecureStorage.retrieveApiKey().then(apiKey => {
            apiKeyRow.set_text(apiKey);
        }).catch(error => {
            // console.error('Automagic Panel Translator: Failed to load API key from keyring:', error);
        });

        // Debounced save to keyring (wait 500ms after user stops typing)
        let saveTimeoutId = null;
        apiKeyRow.connect('changed', () => {
            // Cancel previous timeout if still waiting
            if (saveTimeoutId) {
                GLib.Source.remove(saveTimeoutId);
            }

            // Set new timeout to save after 500ms of no typing
            saveTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => {
                const apiKey = apiKeyRow.get_text();
                SecureStorage.storeApiKey(apiKey).catch(error => {
                    // console.error('Automagic Panel Translator: Failed to save API key to keyring:', error);
                });
                saveTimeoutId = null;
                return GLib.SOURCE_REMOVE;
            });
        });

        // Help text for API key
        const apiHelpRow = new Adw.ActionRow({
            title: _('Get your free API key at:'),
            subtitle: 'https://www.deepl.com/pro-api',
        });
        apiGroup.add(apiHelpRow);

        // Language Preferences group
        const langGroup = new Adw.PreferencesGroup({
            title: _('Language Settings'),
            description: _('Configure your main and secondary languages'),
        });
        page.add(langGroup);

        // Get language options from shared module
        const languagesForMain = getLanguageOptions(false); // No "None" option for main language
        const languagesForSecondary = getLanguageOptions(true); // Include "None" for secondary

        // Create string list for ComboRow
        const languageListMain = new Gtk.StringList();
        const languageListSecondary = [
            new Gtk.StringList(),
            new Gtk.StringList(),
            new Gtk.StringList(),
        ];

        // Populate string lists from shared language data
        languagesForMain.forEach(lang => {
            languageListMain.append(lang.name);
        });

        languagesForSecondary.forEach(lang => {
            languageListSecondary.forEach(list => {
                list.append(lang.name);
            });
        });

        // Helper function to find index from language code
        const findLanguageIndex = (code, includeNone = false) => {
            const languages = includeNone ? languagesForSecondary : languagesForMain;
            for (let i = 0; i < languages.length; i++) {
                if (languages[i].code === code) {
                    return i;
                }
            }
            return 0; // Default to first option
        };

        // Helper function to get language code from index
        const getLanguageCode = (index, includeNone = false) => {
            const languages = includeNone ? languagesForSecondary : languagesForMain;
            if (index >= 0 && index < languages.length) {
                return languages[index].code;
            }
            return '';
        };

        // Main language dropdown
        const mainLangRow = new Adw.ComboRow({
            title: _('Main Language'),
            subtitle: _('Your primary language for translations'),
            model: languageListMain,
        });

        // Set initial value for main language
        const currentMainLang = settings.get_string('main-language');
        mainLangRow.set_selected(findLanguageIndex(currentMainLang, false));

        // Handle main language changes
        mainLangRow.connect('notify::selected', () => {
            const index = mainLangRow.get_selected();
            const code = getLanguageCode(index, false);
            if (code) {
                settings.set_string('main-language', code);
            }
        });

        langGroup.add(mainLangRow);

        // Secondary languages label
        const secondaryLangLabel = new Adw.ActionRow({
            title: _('Secondary Languages'),
            subtitle: _('Choose up to 3 languages to translate to (leave as "None" if not needed)'),
        });
        langGroup.add(secondaryLangLabel);

        // Parse current available languages
        const availableLangsStr = settings.get_string('available-languages');
        const currentLangCodes = availableLangsStr.split(',').map(code => code.trim()).filter(code => code);

        // Ensure we have exactly 3 slots (pad with empty strings)
        while (currentLangCodes.length < 3) {
            currentLangCodes.push('');
        }

        const secondaryLangRows = [];

        // Create 3 language selector dropdowns
        for (let i = 0; i < 3; i++) {
            const langRow = new Adw.ComboRow({
                title: _('Language Slot %d').format(i + 1),
                model: languageListSecondary[i],
            });

            // Set initial value
            const currentCode = currentLangCodes[i] || '';
            langRow.set_selected(findLanguageIndex(currentCode, true));

            // Handle changes - update available-languages setting
            langRow.connect('notify::selected', () => {
                const codes = secondaryLangRows
                    .map(row => {
                        const index = row.get_selected();
                        return getLanguageCode(index, true);
                    })
                    .filter(code => code !== ''); // Remove empty slots

                settings.set_string('available-languages', codes.join(','));
            });

            secondaryLangRows.push(langRow);
            langGroup.add(langRow);
        }

        // How it works explanation
        const explanationRow = new Adw.ActionRow({
            title: _('How auto-detection works:'),
            subtitle: _('The extension auto-detects the language of the selected text. If it is not your main language, it translates to your main language. If it is your main language, it translates to the selected secondary language.'),
        });
        langGroup.add(explanationRow);

        // Auto-copy toggles group
        const autoCopyGroup = new Adw.PreferencesGroup({
            title: _('Auto-copy Settings'),
            description: _('Configure when to automatically copy translations to clipboard'),
        });
        page.add(autoCopyGroup);

        // Auto-copy to Main Language
        const autoCopyMainRow = new Adw.SwitchRow({
            title: _('Copy when translating to Main Language'),
            subtitle: _('Auto-copy when translating foreign text to your main language.'),
        });
        autoCopyGroup.add(autoCopyMainRow);

        settings.bind(
            'auto-copy-to-primary',
            autoCopyMainRow,
            'active',
            Gio.SettingsBindFlags.DEFAULT
        );

        // Auto-copy to Secondary Language
        const autoCopySecondaryRow = new Adw.SwitchRow({
            title: _('Copy when translating to Secondary Language'),
            subtitle: _('Auto-copy when translating from main language to a foreign language.'),
        });
        autoCopyGroup.add(autoCopySecondaryRow);

        settings.bind(
            'auto-copy-to-secondary',
            autoCopySecondaryRow,
            'active',
            Gio.SettingsBindFlags.DEFAULT
        );

        // Keyboard Shortcuts group
        const shortcutGroup = new Adw.PreferencesGroup({
            title: _('Keyboard Shortcuts'),
            description: _('Global shortcuts to control the extension'),
        });
        page.add(shortcutGroup);

        const translateShortcutRow = new Adw.ActionRow({
            title: _('Translate Selection'),
            subtitle: _('Click the shortcut to change it. Press Escape to cancel, Backspace to disable.'),
        });
        shortcutGroup.add(translateShortcutRow);

        const shortcutLabel = new Gtk.ShortcutLabel({
            accelerator: settings.get_strv('translate-shortcut')[0] || '<Super>t',
            valign: Gtk.Align.CENTER,
        });

        const shortcutButton = new Gtk.Button({
            child: shortcutLabel,
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });

        let capturing = false;
        const keyController = new Gtk.EventControllerKey();

        keyController.connect('key-pressed', (_controller, keyval, keycode, state) => {
            if (!capturing)
                return false;

            // Filter out lone modifier presses
            const modifiers = state & Gtk.accelerator_get_default_mod_mask();
            const isModifier = [
                Gdk.KEY_Shift_L, Gdk.KEY_Shift_R,
                Gdk.KEY_Control_L, Gdk.KEY_Control_R,
                Gdk.KEY_Alt_L, Gdk.KEY_Alt_R,
                Gdk.KEY_Super_L, Gdk.KEY_Super_R,
                Gdk.KEY_Meta_L, Gdk.KEY_Meta_R,
            ].includes(keyval);

            if (isModifier)
                return true;

            capturing = false;

            if (keyval === Gdk.KEY_Escape) {
                // Cancel — restore original label
                shortcutLabel.set_accelerator(settings.get_strv('translate-shortcut')[0] || '');
                return true;
            }

            if (keyval === Gdk.KEY_BackSpace && modifiers === 0) {
                // Disable shortcut
                settings.set_strv('translate-shortcut', []);
                shortcutLabel.set_accelerator('');
                return true;
            }

            const accelerator = Gtk.accelerator_name(keyval, modifiers);
            settings.set_strv('translate-shortcut', [accelerator]);
            shortcutLabel.set_accelerator(accelerator);
            return true;
        });

        shortcutButton.add_controller(keyController);

        shortcutButton.connect('clicked', () => {
            capturing = true;
            shortcutLabel.set_accelerator('');
            // Grab focus so key events go to our controller
            shortcutButton.grab_focus();
        });

        translateShortcutRow.add_suffix(shortcutButton);

        // Update label when setting changes externally
        settings.connect('changed::translate-shortcut', () => {
            if (!capturing)
                shortcutLabel.set_accelerator(settings.get_strv('translate-shortcut')[0] || '');
        });
    }
}