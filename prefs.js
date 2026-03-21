import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import Soup from 'gi://Soup';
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

        // Translation formality selector
        const formalityOptions = new Gtk.StringList();
        formalityOptions.append(_('Auto (default)'));
        formalityOptions.append(_('Formal (e.g., usted, Sie)'));
        formalityOptions.append(_('Informal (e.g., tú, du)'));

        const formalityValues = ['default', 'prefer_more', 'prefer_less'];

        const formalityRow = new Adw.ComboRow({
            title: _('Formality'),
            subtitle: _('Controls tone for languages that distinguish formality (Spanish, German, French, etc.)'),
            model: formalityOptions,
        });

        // Set initial value
        const currentFormality = settings.get_string('formality');
        formalityRow.set_selected(Math.max(0, formalityValues.indexOf(currentFormality)));

        formalityRow.connect('notify::selected', () => {
            const index = formalityRow.get_selected();
            if (index >= 0 && index < formalityValues.length) {
                settings.set_string('formality', formalityValues[index]);
            }
        });

        langGroup.add(formalityRow);

        // Auto-copy toggles group
        const autoCopyGroup = new Adw.PreferencesGroup({
            title: _('Auto-copy & Close'),
            description: _('When enabled, translations are copied to clipboard and the popup closes automatically so you can paste immediately.'),
        });
        page.add(autoCopyGroup);

        // Auto-copy to Main Language
        const autoCopyMainRow = new Adw.SwitchRow({
            title: _('Auto-copy & close for Main Language'),
            subtitle: _('Copy translation and close popup when translating foreign text to your main language.'),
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
            title: _('Auto-copy & close for Secondary Language'),
            subtitle: _('Copy translation and close popup when translating your main language to a foreign language.'),
        });
        autoCopyGroup.add(autoCopySecondaryRow);

        settings.bind(
            'auto-copy-to-secondary',
            autoCopySecondaryRow,
            'active',
            Gio.SettingsBindFlags.DEFAULT
        );

        // API Usage group — shows DeepL quota consumption
        const usageGroup = new Adw.PreferencesGroup({
            title: _('API Usage'),
            description: _('Your current DeepL API quota consumption'),
        });
        page.add(usageGroup);

        const usageRow = new Adw.ActionRow({
            title: _('Characters Used'),
            subtitle: _('Loading...'),
        });
        usageGroup.add(usageRow);

        const usageBar = new Gtk.LevelBar({
            min_value: 0,
            max_value: 1,
            value: 0,
            valign: Gtk.Align.CENTER,
            hexpand: true,
        });
        usageBar.add_offset_value('low', 0.5);
        usageBar.add_offset_value('high', 0.8);
        usageBar.add_offset_value('full', 0.95);

        const usageBarRow = new Adw.ActionRow({
            title: _('Quota'),
        });
        usageBarRow.add_suffix(usageBar);
        usageGroup.add(usageBarRow);

        // Fetch usage from DeepL API
        this._fetchUsage(usageRow, usageBar);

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

    /**
     * Fetch API usage statistics from DeepL and update the preferences UI
     *
     * Retrieves the API key from the keyring, determines the correct endpoint
     * (free vs pro), and calls /v2/usage to get character consumption data.
     *
     * @param {Adw.ActionRow} usageRow - Row to display character count text
     * @param {Gtk.LevelBar} usageBar - Level bar to show percentage visually
     * @private
     */
    async _fetchUsage(usageRow, usageBar) {
        try {
            const apiKey = await SecureStorage.retrieveApiKey();
            if (!apiKey) {
                usageRow.set_subtitle(_('No API key configured'));
                return;
            }

            // Determine correct API base URL (free keys end with :fx)
            const baseUrl = apiKey.endsWith(':fx')
                ? 'https://api-free.deepl.com'
                : 'https://api.deepl.com';

            const session = new Soup.Session();
            const message = Soup.Message.new('GET', `${baseUrl}/v2/usage`);
            message.get_request_headers().append('Authorization', `DeepL-Auth-Key ${apiKey}`);

            session.send_and_read_async(
                message,
                GLib.PRIORITY_DEFAULT,
                null,
                (sess, result) => {
                    try {
                        const bytes = sess.send_and_read_finish(result);
                        const responseText = new TextDecoder('utf-8').decode(bytes.get_data());

                        if (message.get_status() !== 200) {
                            usageRow.set_subtitle(_('Unable to fetch usage data'));
                            return;
                        }

                        const usage = JSON.parse(responseText);
                        const count = usage.character_count || 0;
                        const limit = usage.character_limit || 500000;
                        const percent = ((count / limit) * 100).toFixed(1);

                        usageRow.set_subtitle(
                            `${count.toLocaleString()} / ${limit.toLocaleString()} characters (${percent}%)`
                        );
                        usageBar.set_value(count / limit);
                    } catch (error) {
                        usageRow.set_subtitle(_('Error loading usage data'));
                    }
                }
            );
        } catch (error) {
            usageRow.set_subtitle(_('Unable to access keyring'));
        }
    }
}