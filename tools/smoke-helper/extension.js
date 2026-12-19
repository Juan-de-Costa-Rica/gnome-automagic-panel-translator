// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * Test helper, never shipped: tools/package.sh leaves tools/ out.
 *
 * tools/smoke-headless.sh loads it next to the translator in a throwaway
 * headless GNOME Shell. It drives the real popup the way a user would and
 * records each check in APT_SMOKE_OUT (JSON). The API key goes through the
 * real keyring code into the secret service the launcher started on the
 * private bus. DeepL is faked by a Soup.Server on 127.0.0.1: the real
 * DeepLTranslator sends its real requests there, so no text leaves the
 * machine. It then waits for the
 * preferences window the launcher opens, screenshots it, and writes
 * APT_SMOKE_OUT.done.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import Soup from 'gi://Soup';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const UUID = GLib.getenv('APT_SMOKE_UUID') ?? 'automagic-panel-translator-ctt@juan-de-costa-rica';
// The two 400 bodies below are DeepL's real wording, seen from the real API 2026-12-18.
const NOTE_TOO_LONG = 'Each custom_instruction can only be 300 characters long.';
const BAD_TARGET = 'Bad request. Reason: Value for \'target_lang\' not supported.';
const WEBSITE = 'https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/';
const ISSUES = 'https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/issues';
// The language whose style-note row is last on the Style notes page in this run.
const LAST_NOTE = 'DE';
// Preferences window width for the test.
const PREFS_WIDTH = 720;
const LONG_TEXT = Array.from({length: 50}, (_, i) =>
    `Línea ${i + 1}: un texto largo para probar que el resultado se desplaza.`).join('\n');

/**
 * @param {number} ms - delay
 * @returns {Promise<void>}
 */
function wait(ms) {
    return new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
}

/**
 * @param {Clutter.Actor} actor - root of the search
 * @param {Function} test - predicate on an actor
 * @returns {Clutter.Actor|null} the first actor, depth first, that passes
 */
function find(actor, test) {
    if (test(actor))
        return actor;
    for (const child of actor.get_children()) {
        const hit = find(child, test);
        if (hit)
            return hit;
    }
    return null;
}

const byClass = cls => actor => (actor.style_class ?? '').split(' ').includes(cls);

/**
 * Drives the popup and records checks.
 */
export default class SmokeHelper extends Extension {
    /**
     * Start the run once the shell is up.
     */
    enable() {
        this._out = GLib.getenv('APT_SMOKE_OUT');
        // Disabling the translator makes the shell disable and re-enable
        // every extension enabled after it, this helper included: run once.
        if (GLib.file_test(`${this._out}.started`, GLib.FileTest.EXISTS))
            return;
        GLib.file_set_contents(`${this._out}.started`, 'ok');
        this._checks = [];
        this._run().catch(error => this._check('helper ran to the end', false, `${error}\n${error.stack}`))
            .finally(() => this._finish());
    }

    /**
     * Nothing to undo: the throwaway shell exits after the run.
     */
    disable() {
    }

    _check(name, pass, detail = '') {
        this._checks.push({name, pass: Boolean(pass), detail: String(detail)});
        console.log(`apt-smoke: ${pass ? 'PASS' : 'FAIL'} ${name} ${detail}`);
    }

    _finish() {
        GLib.file_set_contents(this._out, JSON.stringify(this._checks, null, 1));
        GLib.file_set_contents(`${this._out}.done`, 'ok');
    }

    async _waitFor(test, ms = 8000) {
        for (let waited = 0; waited < ms; waited += 200) {
            const value = test();
            if (value)
                return value;
            // Polling: each wait must finish before the next test.
            // eslint-disable-next-line no-await-in-loop
            await wait(200);
        }
        return test();
    }

    async _run() {
        const indicator = await this._waitFor(() => Main.panel.statusArea[UUID]);
        this._check('indicator in panel', indicator);
        Main.overview.hide();
        await wait(1000);
        this._checkPanelIcon(indicator);
        const ext = Main.extensionManager.lookup(UUID);
        const settings = ext.stateObj.getSettings();
        this._check('shortcut empty by default', settings.get_strv('ctt-translate-shortcut').length === 0,
            JSON.stringify(settings.get_strv('ctt-translate-shortcut')));

        const clipboard = St.Clipboard.get_default();
        const reads = [];
        const writes = [];
        const realGet = clipboard.get_text.bind(clipboard);
        const realSet = clipboard.set_text.bind(clipboard);
        const select = text => realSet(St.ClipboardType.PRIMARY, text);
        clipboard.get_text = (type, callback) => {
            reads.push(type);
            return realGet(type, callback);
        };
        clipboard.set_text = (type, text) => {
            writes.push({type, text});
            return realSet(type, text);
        };

        const box = indicator.menu.box;
        // A button shows its text as its label, or as a label inside it next to an icon.
        const button = label => find(box, a => a instanceof St.Button &&
            (a.label === label || find(a, c => c instanceof St.Label && c.visible && c.text === label)));
        const text = cls => find(box, byClass(cls))?.text;
        const click = async (label, ms = 1500) => {
            button(label).emit('clicked', 1);
            await wait(ms);
        };
        // The language chips: one per secondary language, the chosen one checked.
        const pill = find(box, byClass('automagic-lang-chips'));
        const chips = () => pill.get_children();
        const checkedChip = () => chips().find(chip => chip.checked);
        const pillShows = name => pill.visible && checkedChip()?.accessible_name === name &&
            chips().filter(chip => chip.checked).length === 1;
        // Clicks the chip after the checked one, as the 1.5.0 pill cycled.
        const clickPill = async (ms = 1500) => {
            const all = chips();
            all[(all.indexOf(checkedChip()) + 1) % all.length].emit('clicked', 1);
            await wait(ms);
        };
        const output = () => find(box, byClass('automagic-scroll-view'));
        const translatorBox = find(box, byClass('automagic-translator-box'));
        this._checkIcons();

        select('Hola mundo, ¿cómo estás?');
        indicator.menu.open();
        await wait(800);
        this._check('menu open and on screen', indicator.menu.isOpen && box.mapped);
        this._check('no title row; the Preferences button sits in the footer',
            !find(box, byClass('automagic-header-title')) &&
            find(box, byClass('automagic-settings-button'))?.get_parent() === find(box, byClass('automagic-footer')));
        this._check('opening the menu reads nothing', reads.length === 0, `reads=${reads.length}`);
        this._check('opening the menu writes nothing', writes.length === 0, `writes=${writes.length}`);
        this._check('translate button labelled', button('Translate selected text'));
        this._check('hint names selection, clipboard and DeepL',
            text('automagic-hint-label') === 'Translates your current selection (primary clipboard) with DeepL.' &&
            find(box, byClass('automagic-hint-label')).mapped, text('automagic-hint-label'));
        this._check('no copy button before a result', !button('Copy to clipboard')?.mapped);
        this._check('idle popup: only header, button and hint; output hidden', !output().mapped &&
            !find(box, byClass('automagic-source-text')).mapped && !pill.mapped);

        // The private bus has a fresh, empty secret service.
        await click('Translate selected text', 3000);
        this._check('click reads the primary selection once',
            reads.length === 1 && reads[0] === St.ClipboardType.PRIMARY, JSON.stringify(reads));
        this._check('once output shows, the caption hides', !find(box, byClass('automagic-hint-label')).mapped);
        this._check('no key: asks for one, as an error, with Open Preferences',
            text('automagic-result-label') === 'Set your DeepL API key in Preferences.' &&
            output().has_style_class_name('automagic-error') && button('Open Preferences')?.mapped,
            text('automagic-result-label'));

        const keyring = await import(`file://${ext.path}/lib/keyring.js`);
        await keyring.storeApiKey('fake-key:fx');
        this._check('keyring: stored key reads back', await keyring.lookupApiKey(null) === 'fake-key:fx');
        await keyring.clearApiKey();
        this._check('keyring: cleared key reads empty', await keyring.lookupApiKey(null) === '');
        await keyring.storeApiKey('fake-key:fx');

        const payloads = [];
        const usageCalls = [];
        const server = this._startFakeDeepL(payloads, usageCalls);
        const port = server.get_uris()[0].get_port();
        GLib.file_set_contents(`${this._out}.port`, String(port));
        const {DeepLTranslator} = await import(`file://${ext.path}/lib/translator.js`);
        const realRequest = DeepLTranslator.prototype._request;
        const endpoints = new Set();
        DeepLTranslator.prototype._request = function (...args) {
            if (!this._baseUrl.startsWith('http://127.0.0.1'))
                endpoints.add(this._baseUrl);
            this._baseUrl = `http://127.0.0.1:${port}/v2`;
            return realRequest.apply(this, args);
        };

        settings.set_string('main-language', 'EN');
        settings.set_string('available-languages', 'ES,FR');
        settings.set_string('last-used-language', 'ES');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {
            ES: 'Costa Rican Spanish, casual but professional',
            FR: 'note FR',
        }));
        await wait(300);
        this._check('no result yet: no language pill', !pill.visible);

        await click('Translate selected text');
        this._check('foreign text: one request to main language, no note',
            payloads.length === 1 && payloads[0].target_lang === 'EN' && !payloads[0].custom_instructions,
            JSON.stringify(payloads));
        this._check('direction Spanish → English', text('automagic-direction-label') === 'Spanish → English',
            text('automagic-direction-label'));
        this._check('source preview shows sent text', text('automagic-source-text') === 'Hola mundo, ¿cómo estás?');
        this._check('copy button shown after result, Open Preferences gone',
            button('Copy to clipboard')?.mapped && !button('Open Preferences')?.mapped);
        this._check('result in the main language: no language pill', !pill.visible);
        const shortWidth = translatorBox.width;
        this._check('no clipboard write without a Copy click', writes.length === 0, JSON.stringify(writes));

        select('Hello there, friend');
        payloads.length = 0;
        await click('Translate selected text');
        this._check('main-language text: second request to secondary with style note',
            payloads.length === 2 && payloads[1].target_lang === 'ES' &&
            payloads[1].custom_instructions?.[0] === 'Costa Rican Spanish, casual but professional',
            JSON.stringify(payloads));
        this._check('direction English → Spanish', text('automagic-direction-label') === 'English → Spanish',
            text('automagic-direction-label'));
        this._check('direction row right above the result card',
            find(box, byClass('automagic-direction-label')).mapped &&
            find(box, byClass('automagic-direction-label')).get_parent().get_parent() === output().get_parent());
        this._check('result shown', text('automagic-result-label') === '[ES] Hello there, friend',
            text('automagic-result-label'));
        this._check('result in a secondary language: chips show ES FR with Spanish checked, on the direction row',
            pillShows('Spanish') && pill.mapped && chips().map(chip => chip.label).join() === 'ES,FR' &&
            find(box, byClass('automagic-direction-label')).get_parent() === pill.get_parent(),
            chips().map(chip => `${chip.label}:${chip.checked}`).join());
        const directionLabel = find(box, byClass('automagic-direction-label'));
        const centreY = actor => actor.get_transformed_position()[1] + actor.get_transformed_size()[1] / 2;
        const fontSize = actor => actor.get_theme_node().get_font().get_size();
        const chipDetail = chips().map(chip => `${chip.label}:${centreY(chip)}/${fontSize(chip)}`).join();
        this._check('direction label and chips: one vertical centre, one font size',
            chips().every(chip => Math.abs(centreY(chip) - centreY(directionLabel)) <= 1 &&
                fontSize(chip) === fontSize(directionLabel)),
            `${chipDetail} label:${centreY(directionLabel)}/${fontSize(directionLabel)}`);
        settings.set_string('available-languages', 'ES');
        await wait(300);
        this._check('one secondary language: no language pill', !pill.visible);
        settings.set_string('available-languages', 'ES,FR,DE');
        await wait(300);
        this._check('three secondary languages: language pill shown', pill.visible);
        settings.set_string('available-languages', 'ES,FR');
        await wait(300);

        const readsBefore = reads.length;
        payloads.length = 0;
        await clickPill(800);
        this._check('cycle changes the language, reads and sends nothing',
            reads.length === readsBefore && payloads.length === 0 && pillShows('French'),
            `reads=${reads.length - readsBefore} ${JSON.stringify(payloads)}`);
        await click('Translate selected text');
        this._check('400 with note: retried without note',
            payloads.length === 3 && payloads[1].custom_instructions?.[0] === 'note FR' && !payloads[2].custom_instructions,
            JSON.stringify(payloads));
        const hint = find(box, byClass('automagic-note-hint'));
        this._check('note-not-supported hint shown', hint.visible &&
            hint.text === `Style note not used for French (DeepL: ${NOTE_TOO_LONG}). Translated without it.`, hint.text);
        this._check('result in French', text('automagic-result-label') === '[FR] Hello there, friend');

        await click('Copy to clipboard', 500);
        this._check('Copy click writes the result to CLIPBOARD once',
            writes.length === 1 && writes[0].type === St.ClipboardType.CLIPBOARD &&
            writes[0].text === '[FR] Hello there, friend', JSON.stringify(writes));
        this._check('copy button says Copied, with a check icon', button('Copied') &&
            find(button('Copied'), a => a instanceof St.Icon && a.icon_name === 'object-select-symbolic')?.visible);

        select(LONG_TEXT.repeat(2));
        await click('Translate selected text');
        this._check('text over 5000 characters: error, nothing sent',
            /Text too long/.test(text('automagic-result-label')) && payloads.length === 3, text('automagic-result-label'));

        select(LONG_TEXT);
        await click('Translate selected text', 2500);
        const scroll = find(box, byClass('automagic-scroll-view'));
        const label = find(box, byClass('automagic-result-label'));
        const adjustment = scroll.get_child().vadjustment;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._check('long result: scroll view capped at 300px',
            scroll.height > 0 && scroll.height <= 300 * scale + 1, `height=${scroll.height} scale=${scale}`);
        this._check('long result: content taller than view, so it scrolls',
            adjustment.upper > adjustment.page_size + 1,
            `upper=${adjustment.upper} page=${adjustment.page_size} box=${scroll.get_child().height} ` +
            `boxPref=${scroll.get_child().get_preferred_height(scroll.get_child().width)} label=${label.height} ` +
            `labelPref=${label.get_preferred_height(label.width)} textPref=${label.clutter_text.get_preferred_height(label.clutter_text.width)} ` +
            `scrollPref=${scroll.get_preferred_height(scroll.width)} widths=${scroll.width},${label.width}`);
        this._check('long result after an error: full text, not ellipsized, no warning icon',
            label.text === LONG_TEXT && !label.clutter_text.get_layout().is_ellipsized() &&
            !find(box, byClass('automagic-error-icon')).visible);
        const source = find(box, byClass('automagic-source-text'));
        const sourceLayout = source.clutter_text.get_layout();
        this._check('source preview: at most 2 lines, ellipsized',
            sourceLayout.get_line_count() <= 2 && sourceLayout.is_ellipsized(),
            `lines=${sourceLayout.get_line_count()} ellipsized=${sourceLayout.is_ellipsized()} height=${source.height}`);
        this._check('popup width the same for a short and a long result',
            shortWidth > 0 && Math.abs(translatorBox.width - shortWidth) < 1, `short=${shortWidth} long=${translatorBox.width}`);
        const [, menuY] = indicator.menu.actor.get_transformed_position();
        const [, menuH] = indicator.menu.actor.get_transformed_size();
        this._check('popup fits on the screen', menuY + menuH <= global.stage.height,
            `bottom=${menuY + menuH} stage=${global.stage.height}`);
        adjustment.value = adjustment.upper / 2;
        await wait(500);
        await this._screenshot(`${this._out}.popup.png`, indicator.menu.actor);

        // A 400 that does not name the custom instructions is a real error: no retry, DeepL's words shown.
        settings.set_string('available-languages', 'ES,FR,DE');
        settings.set_string('last-used-language', 'DE');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {DE: 'note DE'}));
        await wait(300);
        select('Hello again, friend');
        payloads.length = 0;
        await click('Translate selected text');
        this._check('400 not about the note: not retried, the same note sent once',
            payloads.length === 2 && payloads[1].target_lang === 'DE' && payloads[1].custom_instructions?.[0] === 'note DE',
            JSON.stringify(payloads));
        this._check('400 not about the note: DeepL message shown once, with a warning icon',
            text('automagic-result-label') === `DeepL says: ${BAD_TARGET}` &&
            find(box, byClass('automagic-error-icon')).mapped,
            text('automagic-result-label'));
        this._check('400 not about the note: no "translated without it" hint', !find(box, byClass('automagic-note-hint')).visible);
        this._check('error: no direction row, no Copy, no action, card styled as an error',
            !find(box, byClass('automagic-direction-label')).mapped && !find(box, byClass('automagic-copy-button')).mapped &&
            !button('Open Preferences')?.mapped && !button('Open DeepL account')?.mapped &&
            output().has_style_class_name('automagic-error'));

        // The note for all languages goes first, with empty notes left out, and a refusal drops both.
        const ALL_NOTE = 'casual, never stiff';
        settings.set_string('style-note-all', ALL_NOTE);
        settings.set_string('last-used-language', 'ES');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {}));
        await wait(300);
        select('Hello once more');
        payloads.length = 0;
        await click('Translate selected text');
        this._check('all-languages note only: sent alone to both targets',
            payloads.length === 2 && payloads[0].target_lang === 'EN' && payloads[1].target_lang === 'ES' &&
            payloads.every(p => JSON.stringify(p.custom_instructions) === JSON.stringify([ALL_NOTE])),
            JSON.stringify(payloads));

        settings.set_value('style-notes', new GLib.Variant('a{ss}', {ES: 'Costa Rican Spanish'}));
        await wait(300);
        payloads.length = 0;
        await click('Translate selected text');
        this._check('both notes: all-languages first, then the language note',
            payloads.length === 2 && JSON.stringify(payloads[0].custom_instructions) === JSON.stringify([ALL_NOTE]) &&
            JSON.stringify(payloads[1].custom_instructions) === JSON.stringify([ALL_NOTE, 'Costa Rican Spanish']),
            JSON.stringify(payloads));

        settings.set_string('last-used-language', 'FR');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {FR: 'note FR'}));
        await wait(300);
        payloads.length = 0;
        await click('Translate selected text');
        this._check('400 about the notes: retry drops both',
            payloads.length === 3 && JSON.stringify(payloads[1].custom_instructions) === JSON.stringify([ALL_NOTE, 'note FR']) &&
            !('custom_instructions' in payloads[2]) && payloads[2].target_lang === 'FR',
            JSON.stringify(payloads));

        settings.set_string('style-note-all', '');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {}));
        settings.set_string('last-used-language', 'ES');
        await wait(300);
        payloads.length = 0;
        await click('Translate selected text');
        this._check('neither note: no custom_instructions in the request',
            payloads.length === 2 && payloads.every(p => !('custom_instructions' in p)), JSON.stringify(payloads));

        // Back to the state the Preferences typing test below expects.
        settings.set_string('last-used-language', 'DE');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {DE: 'note DE'}));

        indicator.menu.close();
        await wait(400);
        Main.extensionManager.disableExtension(UUID);
        await wait(800);
        this._check('disable removes the indicator', !Main.panel.statusArea[UUID]);
        settings.set_strv('ctt-translate-shortcut', ['<Super>y']);
        Main.extensionManager.enableExtension(UUID);
        const again = await this._waitFor(() => Main.panel.statusArea[UUID], 4000);
        this._check('enable again with a shortcut set', again);

        // A key pressed the instant the extension re-enables was missed once
        // on GNOME 48; the binding is probably grabbed a moment late.
        await wait(500);
        select('Hola otra vez');
        payloads.length = 0;
        const keyboard = global.stage.context.get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        const press = (keyval, state) => keyboard.notify_keyval(GLib.get_monotonic_time(), keyval, state);
        press(Clutter.KEY_Super_L, Clutter.KeyState.PRESSED);
        press(Clutter.KEY_y, Clutter.KeyState.PRESSED);
        press(Clutter.KEY_y, Clutter.KeyState.RELEASED);
        press(Clutter.KEY_Super_L, Clutter.KeyState.RELEASED);
        await wait(2000);
        this._check('user-set shortcut opens the popup and translates the selection',
            again.menu.isOpen && payloads.some(p => p.text[0] === 'Hola otra vez'),
            `open=${again.menu.isOpen} ${JSON.stringify(payloads)}`);
        again.menu.close();
        await wait(400);

        // The user's real flow: change the shortcut in Preferences while the extension runs.
        settings.set_strv('ctt-translate-shortcut', ['<Super>u']);
        await wait(500);
        select('Hola por tercera vez');
        payloads.length = 0;
        press(Clutter.KEY_Super_L, Clutter.KeyState.PRESSED);
        press(Clutter.KEY_u, Clutter.KeyState.PRESSED);
        press(Clutter.KEY_u, Clutter.KeyState.RELEASED);
        press(Clutter.KEY_Super_L, Clutter.KeyState.RELEASED);
        await wait(2000);
        this._check('shortcut changed while enabled takes effect',
            again.menu.isOpen && payloads.some(p => p.text[0] === 'Hola por tercera vez'),
            `open=${again.menu.isOpen} ${JSON.stringify(payloads)}`);
        again.menu.close();
        await wait(400);
        Main.extensionManager.disableExtension(UUID);
        await wait(500);
        Main.extensionManager.enableExtension(UUID);
        await wait(500);
        settings.set_strv('ctt-translate-shortcut', []);

        this._check('Free key used the Free endpoint, with header auth',
            [...endpoints].every(url => url === 'https://api-free.deepl.com/v2') &&
            payloads.every(p => p.auth === 'DeepL-Auth-Key fake-key:fx'), [...endpoints].join(' '));
        DeepLTranslator.prototype._request = realRequest;
        clipboard.get_text = realGet;
        clipboard.set_text = realSet;
        GLib.file_set_contents(`${this._out}.ui-done`, 'ok');

        const prefsWindow = await this._waitFor(() => global.display.list_all_windows()
            .find(w => w.get_wm_class()?.includes('Extensions') || w.get_title()?.includes('Automagic')), 20000);
        this._check('preferences window opened', prefsWindow,
            prefsWindow ? `${prefsWindow.get_wm_class()} "${prefsWindow.get_title()}"` : 'none');
        this._check('preferences title is the edition name', prefsWindow?.get_title() === ext.metadata.name,
            `${prefsWindow?.get_title()} vs ${ext.metadata.name}`);
        if (prefsWindow) {
            await wait(2500);
            await this._typeInPrefs(prefsWindow, settings, keyring, usageCalls);
        }
        server.disconnect();
    }

    // A keyboard script is a sequence: each key must finish before the next.
    /* eslint-disable no-await-in-loop */
    /**
     * Press and release one key on a virtual keyboard.
     *
     * @param {Clutter.VirtualInputDevice} keyboard - the device
     * @param {number} keyval - a Clutter key symbol
     * @param {Array<number>} [modifiers] - key symbols held during the press
     */
    async _tap(keyboard, keyval, modifiers = []) {
        const send = (key, state) => keyboard.notify_keyval(GLib.get_monotonic_time(), key, state);
        modifiers.forEach(m => send(m, Clutter.KeyState.PRESSED));
        send(keyval, Clutter.KeyState.PRESSED);
        await wait(40);
        send(keyval, Clutter.KeyState.RELEASED);
        modifiers.slice().reverse().forEach(m => send(m, Clutter.KeyState.RELEASED));
        await wait(120);
    }

    /**
     * Type printable ASCII, one tap per character.
     *
     * @param {Clutter.VirtualInputDevice} keyboard - the device
     * @param {string} str - the text
     */
    async _type(keyboard, str) {
        for (const ch of str)
            await this._tap(keyboard, ch.codePointAt(0));
    }

    /**
     * Drive the open Preferences window with a virtual keyboard, as a user
     * would, and check the effect of each step on the real stores: the
     * private keyring, the settings, the requests the fake DeepL saw and
     * the links the stand-in browser was asked to open. It also saves a
     * screenshot of each part of both pages.
     *
     * The window opens on the General page with the key row focused.
     * Shift+Tab walks back from the end of the page, so the targets are
     * found by walking and checking their effect, not by a hard-coded
     * count: the number of focus stops between two widgets differs between
     * libadwaita versions. The Style notes page is opened with
     * Alt+S, its title's mnemonic.
     *
     * @param {Meta.Window} prefsWindow - the preferences window
     * @param {Gio.Settings} settings - the extension settings
     * @param {object} keyring - the extension's lib/keyring.js
     * @param {object[]} usageCalls - receives each /v2/usage Authorization header the fake saw
     */
    async _typeInPrefs(prefsWindow, settings, keyring, usageCalls) {
        Main.activateWindow(prefsWindow);
        // A tall window shows most of a page in one screenshot.
        const area = Main.layoutManager.getWorkAreaForMonitor(prefsWindow.get_monitor());
        prefsWindow.move_resize_frame(false, area.x + Math.floor((area.width - PREFS_WIDTH) / 2), area.y, PREFS_WIDTH, area.height);
        await wait(1500);
        const keyboard = global.stage.context.get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        const shiftTab = () => this._tap(keyboard, Clutter.KEY_Tab, [Clutter.KEY_Shift_L]);
        const shot = name => this._screenshot(`${this._out}.${name}.png`, prefsWindow.get_compositor_private());
        this._check('preferences window has keyboard focus', global.display.focus_window === prefsWindow,
            String(global.display.focus_window?.get_title()));
        await shot('prefs-general-top');

        // Paste a key over the one the window loaded, then press Enter.
        const typedKey = 'fake-typed-key:fx';
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, typedKey);
        await this._tap(keyboard, Clutter.KEY_a, [Clutter.KEY_Control_L]);
        await this._tap(keyboard, Clutter.KEY_BackSpace);
        await this._tap(keyboard, Clutter.KEY_v, [Clutter.KEY_Control_L]);
        await wait(300);
        await this._tap(keyboard, Clutter.KEY_Return);
        await wait(1500);
        const stored = await keyring.lookupApiKey(null);
        this._check('prefs: pasted key and Enter land in the keyring', stored === typedKey, stored);
        // Let the "API key saved" toast go; its close button sits in the focus order.
        await wait(6000);

        // The first Shift+Tab from the key row wraps to the last stop of the page,
        // the About links; Check usage comes before them. Enter on a link opens it
        // in the stand-in browser, which only records the URI.
        for (let step = 0; step < 10 && usageCalls.length === 0; step++) {
            await shiftTab();
            await this._tap(keyboard, Clutter.KEY_Return);
            await wait(800);
        }
        this._check('prefs: Check usage asks DeepL with the key just saved',
            usageCalls.length === 1 && usageCalls[0] === `DeepL-Auth-Key ${typedKey}`, JSON.stringify(usageCalls));
        const ext = Main.extensionManager.lookup(UUID);
        const opened = GLib.file_test(`${this._out}.uris`, GLib.FileTest.EXISTS)
            ? new TextDecoder().decode(GLib.file_get_contents(`${this._out}.uris`)[1]).trim().split('\n') : [];
        const links = [ISSUES, ext.metadata.url, WEBSITE];
        this._check('prefs: About links open the issues, the source and the website, once each, on Enter',
            JSON.stringify(opened) === JSON.stringify(links), JSON.stringify(opened));
        await shot('prefs-general-bottom');

        // Walk back to the shortcut button: Enter on it starts capture, Ctrl+Alt+Y sets
        // the shortcut. Enter on the stops before it (usage row) is harmless.
        const shortcut = () => JSON.stringify(settings.get_strv('ctt-translate-shortcut'));
        for (let step = 0; step < 5 && shortcut() === '[]'; step++) {
            await shiftTab();
            await this._tap(keyboard, Clutter.KEY_Return);
            await wait(200);
            await this._tap(keyboard, Clutter.KEY_y, [Clutter.KEY_Control_L, Clutter.KEY_Alt_L]);
            await wait(300);
        }
        this._check('prefs: captured shortcut lands in settings', shortcut() === '["<Control><Alt>y"]', shortcut());
        await shot('prefs-general-middle');

        // Alt+S, the page title's mnemonic, opens the Style notes page. A virtual
        // pointer click on the page tab was lost on GNOME 50.
        await this._tap(keyboard, Clutter.KEY_s, [Clutter.KEY_Alt_L]);
        await wait(1200);
        await shot('prefs-style-notes');
        // The page switch may already focus the "All languages" row, the first of the
        // page, so probe before each Tab. Focus there selects its text, so a typed
        // letter replaces it; a letter is a safe probe on any other stop, where a
        // space would press a button.
        const allNote = () => settings.get_string('style-note-all');
        for (let step = 0; step < 8 && allNote() === ''; step++) {
            if (step > 0)
                await this._tap(keyboard, Clutter.KEY_Tab);
            await this._tap(keyboard, Clutter.KEY_T);
            await wait(200);
        }
        const typedAll = 'Typed for all languages by the smoke test';
        await this._type(keyboard, typedAll.slice(1));
        await wait(500);
        this._check('prefs: typed "All languages" note lands in settings', allNote() === typedAll, allNote());

        // Tab on to the last language row; a letter on the rows between replaces
        // their notes, which nothing below reads.
        const notes = () => settings.get_value('style-notes').deepUnpack();
        const note = 'Style note typed by the smoke test';
        for (let step = 0; step < 6 && notes()[LAST_NOTE] === `note ${LAST_NOTE}`; step++) {
            await this._tap(keyboard, Clutter.KEY_Tab);
            await this._tap(keyboard, Clutter.KEY_S);
            await wait(200);
        }
        await this._type(keyboard, note.slice(1));
        await wait(500);
        this._check('prefs: typed style note lands in settings for the last language', notes()[LAST_NOTE] === note,
            JSON.stringify(notes()));
        await shot('prefs-style-notes-typed');
        settings.set_strv('ctt-translate-shortcut', []);
    }

    /* eslint-enable no-await-in-loop */

    /**
     * Serve a fake DeepL /v2/translate on 127.0.0.1. It records each JSON
     * body with its Authorization header, answers 400 to a French request
     * with a style note (the note-too-long message) and 400 to a German one
     * (the bad-target message), and echoes long text unchanged. The bodies
     * are DeepL's `{"message": ...}` shape and wording.
     *
     * @param {object[]} payloads - receives each request body
     * @param {object[]} usageCalls - receives the Authorization header of each /v2/usage request
     * @returns {Soup.Server}
     */
    _startFakeDeepL(payloads, usageCalls) {
        const server = new Soup.Server();
        const encoder = new TextEncoder();
        server.add_handler('/v2/translate', (_server, msg) => {
            const payload = JSON.parse(new TextDecoder().decode(msg.get_request_body().flatten().get_data()));
            payload.auth = msg.get_request_headers().get_one('Authorization');
            payloads.push(payload);
            const refuse = message => {
                msg.set_status(400, null);
                msg.set_response('application/json', Soup.MemoryUse.COPY, encoder.encode(JSON.stringify({message})));
            };
            if (payload.custom_instructions && payload.target_lang === 'FR') {
                refuse(NOTE_TOO_LONG);
                return;
            }
            if (payload.custom_instructions && payload.target_lang === 'DE') {
                refuse(BAD_TARGET);
                return;
            }
            const source = payload.text[0];
            const out = source === LONG_TEXT ? LONG_TEXT : `[${payload.target_lang}] ${source}`;
            const body = {translations: [{text: out, detected_source_language: source.startsWith('Hello') ? 'EN' : 'ES'}]};
            msg.set_status(200, null);
            msg.set_response('application/json', Soup.MemoryUse.COPY, encoder.encode(JSON.stringify(body)));
        });
        server.add_handler('/v2/usage', (_server, msg) => {
            usageCalls.push(msg.get_request_headers().get_one('Authorization'));
            msg.set_status(200, null);
            msg.set_response('application/json', Soup.MemoryUse.COPY,
                encoder.encode(JSON.stringify({character_count: 7365, character_limit: 500000})));
        });
        server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
        return server;
    }

    /**
     * Check the theme icons the popup names exist in this GNOME version's theme.
     */
    _checkIcons() {
        const theme = new St.IconTheme();
        // The gear asks for emblem-system-symbolic first and falls back to preferences-system-symbolic.
        for (const name of ['preferences-system-symbolic', 'edit-copy-symbolic',
            'object-select-symbolic', 'dialog-warning-symbolic', 'send-to-symbolic', 'input-mouse-symbolic'])
            this._check(`theme has icon ${name}`, theme.lookup_icon(name, 16, 0) !== null);
    }

    /**
     * Check the panel icon is the extension's own file and that it drew.
     *
     * @param {Clutter.Actor} indicator - the panel button
     */
    _checkPanelIcon(indicator) {
        const icon = find(indicator, a => a instanceof St.Icon);
        const file = icon?.gicon instanceof Gio.FileIcon ? icon.gicon.get_file() : null;
        this._check('panel icon is a file in the extension folder',
            file?.query_exists(null) && file.get_path().endsWith('/icons/automagic-translate-symbolic.svg'),
            file ? file.get_path() : String(icon?.gicon));
        this._check('panel icon has a size', icon && icon.width > 0 && icon.height > 0,
            `${icon?.width}x${icon?.height}`);
    }

    async _screenshot(path, actor) {
        const shot = new Shell.Screenshot();
        const stream = Gio.File.new_for_path(path).replace(null, false, Gio.FileCreateFlags.NONE, null);
        await new Promise((resolve, reject) => {
            const done = (_shot, result) => {
                try {
                    resolve(actor ? shot.screenshot_area_finish(result) : shot.screenshot_finish(result));
                } catch (error) {
                    reject(error);
                }
            };
            if (actor) {
                const [x, y] = actor.get_transformed_position();
                const [w, h] = actor.get_transformed_size();
                const x0 = Math.max(0, Math.floor(x - 16));
                const width = Math.min(Math.ceil(w + 32), global.stage.width - x0);
                shot.screenshot_area(x0, 0, width, Math.min(Math.ceil(y + h + 16), global.stage.height), stream, done);
            } else {
                shot.screenshot(false, stream, done);
            }
        });
        stream.close(null);
        this._check(`screenshot ${path.split('/').pop()}`, true);
    }
}
