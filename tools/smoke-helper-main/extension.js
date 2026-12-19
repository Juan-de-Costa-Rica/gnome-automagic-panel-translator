// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * Test helper for the main edition, never shipped: tools/package.sh leaves
 * tools/ out. tools/smoke-headless.sh picks it for any uuid but "-ctt@".
 *
 * It drives the real popup of the main edition the way a user would and records each check
 * in APT_SMOKE_OUT (JSON): translate on open, reuse on reopen, auto-copy per
 * direction, the language cycle resend, the clipboard fallback, Super+T by
 * default and close after the shortcut copies. DeepL is faked by a
 * Soup.Server on 127.0.0.1 and the key goes through the real keyring code
 * into the private secret service. When the CTT Edition is enabled too
 * (--with), it checks that both run side by side: two indicators, separate
 * shortcuts, one shared key, and the CTT popup still reads nothing on open.
 * Its DeepL client is pointed at the fake too, so no text leaves the machine.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import Soup from 'gi://Soup';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const UUID = GLib.getenv('APT_SMOKE_UUID') ?? 'automagic-panel-translator@juan-de-costa-rica';
const CTT_UUID = 'automagic-panel-translator-ctt@juan-de-costa-rica';
const ACTIVE = 1;
// The two 400 bodies below are DeepL's real wording, seen from the real API 2026-12-18.
const NOTE_TOO_LONG = 'Each custom_instruction can only be 300 characters long.';
const BAD_TARGET = 'Bad request. Reason: Value for \'target_lang\' not supported.';
const WEBSITE = 'https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/';
const ISSUES = 'https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/issues';
// The language whose style-note row is last on the Style notes page in this run.
const LAST_NOTE = 'FR';
// Preferences window width for the test.
const PREFS_WIDTH = 720;
// How long the fake holds a "Hello slow" answer into a secondary language.
const SLOW_MS = 1500;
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
 * Drives the main edition's popup and records checks.
 */
export default class SmokeHelperMain extends Extension {
    /**
     * Start the run once the shell is up.
     */
    enable() {
        this._out = GLib.getenv('APT_SMOKE_OUT');
        // Disabling an extension makes the shell disable and re-enable every
        // extension enabled after it, this helper included: run once.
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

    /**
     * Send every DeepL request of one extension's translator module to the
     * fake server, and note the real endpoint it would have used.
     *
     * @param {string} path - the extension's folder
     * @param {number} port - the fake server's port
     * @param {Set<string>} endpoints - receives the real endpoints
     * @returns {Promise<Function>} restores the real request method
     */
    async _redirect(path, port, endpoints) {
        const {DeepLTranslator} = await import(`file://${path}/lib/translator.js`);
        const realRequest = DeepLTranslator.prototype._request;
        DeepLTranslator.prototype._request = function (...args) {
            if (!this._baseUrl.startsWith('http://127.0.0.1'))
                endpoints.add(this._baseUrl);
            this._baseUrl = `http://127.0.0.1:${port}/v2`;
            return realRequest.apply(this, args);
        };
        return () => {
            DeepLTranslator.prototype._request = realRequest;
        };
    }

    async _run() {
        const indicator = await this._waitFor(() => Main.panel.statusArea[UUID]);
        this._check('indicator in panel', indicator);
        Main.overview.hide();
        await wait(1000);
        const ext = Main.extensionManager.lookup(UUID);
        const settings = ext.stateObj.getSettings();
        const ctt = Main.extensionManager.lookup(CTT_UUID);
        const withCtt = ctt?.state === ACTIVE;
        this._check('Super+T is the default shortcut',
            JSON.stringify(settings.get_strv('translate-shortcut')) === '["<Super>t"]',
            JSON.stringify(settings.get_strv('translate-shortcut')));
        const defaults = {
            'available-languages': settings.get_string('available-languages'),
            'formality': settings.get_string('formality'),
            'auto-copy-to-main': settings.get_boolean('auto-copy-to-main'),
            'auto-copy-to-secondary': settings.get_boolean('auto-copy-to-secondary'),
            'clipboard-fallback': settings.get_boolean('clipboard-fallback'),
            'close-after-shortcut-copy': settings.get_boolean('close-after-shortcut-copy'),
        };
        this._check('defaults: ES, informal, copy to secondary only, no fallback, no close',
            JSON.stringify(defaults) === JSON.stringify({
                'available-languages': 'ES', 'formality': 'prefer_less', 'auto-copy-to-main': false,
                'auto-copy-to-secondary': true, 'clipboard-fallback': false, 'close-after-shortcut-copy': false,
            }), JSON.stringify(defaults));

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
        const output = () => find(box, byClass('automagic-scroll-view'));
        // Clicks the chip after the checked one, as the 1.5.0 pill cycled.
        const clickPill = async (ms = 1500) => {
            const all = chips();
            all[(all.indexOf(checkedChip()) + 1) % all.length].emit('clicked', 1);
            await wait(ms);
        };
        const translatorBox = find(box, byClass('automagic-translator-box'));
        this._checkIcons();
        const reopen = async (ms = 1500) => {
            indicator.menu.close();
            await wait(400);
            indicator.menu.open();
            await wait(ms);
        };

        select('Hola mundo, ¿cómo estás?');
        indicator.menu.open();
        await wait(1500);
        this._check('menu open and on screen', indicator.menu.isOpen && box.mapped);
        this._check('no title row; the Preferences button sits in the footer',
            !find(box, byClass('automagic-header-title')) &&
            find(box, byClass('automagic-settings-button'))?.get_parent() === find(box, byClass('automagic-footer')));
        this._checkPanelIcon(indicator);
        this._check('opening the menu reads the primary selection once',
            reads.length === 1 && reads[0] === St.ClipboardType.PRIMARY, JSON.stringify(reads));
        this._check('no Translate button and no hint line in the popup',
            !button('Translate selected text') && !find(box, byClass('automagic-hint-label')));
        this._check('one secondary language (default): no language pill', !pill.visible);
        // The private bus has a fresh, empty secret service.
        this._check('no key: asks for one, as an error, with Open Preferences',
            text('automagic-result-label') === 'Set your DeepL API key in Preferences.' &&
            output().has_style_class_name('automagic-error') && button('Open Preferences')?.mapped,
            text('automagic-result-label'));

        const keyring = await import(`file://${ext.path}/lib/keyring.js`);
        await keyring.storeApiKey('fake-key:fx');
        this._check('keyring: stored key reads back', await keyring.lookupApiKey(null) === 'fake-key:fx');

        const payloads = [];
        const usageCalls = [];
        const server = this._startFakeDeepL(payloads, usageCalls);
        const port = server.get_uris()[0].get_port();
        GLib.file_set_contents(`${this._out}.port`, String(port));
        const endpoints = new Set();
        const restores = [await this._redirect(ext.path, port, endpoints)];
        if (withCtt)
            restores.push(await this._redirect(ctt.path, port, endpoints));

        settings.set_string('main-language', 'EN');
        settings.set_string('available-languages', 'ES,FR');
        settings.set_string('last-used-language', 'ES');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {
            ES: 'Costa Rican Spanish, casual but professional',
            FR: 'note FR',
        }));
        await wait(300);
        this._check('no result yet: no language pill', !pill.visible);

        reads.length = 0;
        await reopen();
        this._check('open translates: one request to main language, no note',
            payloads.length === 1 && payloads[0].target_lang === 'EN' && !payloads[0].custom_instructions,
            JSON.stringify(payloads));
        this._check('direction Spanish → English', text('automagic-direction-label') === 'Spanish → English',
            text('automagic-direction-label'));
        this._check('direction row right above the result card',
            find(box, byClass('automagic-direction-label')).mapped &&
            find(box, byClass('automagic-direction-label')).get_parent().get_parent() === output().get_parent());
        this._check('foreign text: no auto-copy by default', writes.length === 0, JSON.stringify(writes));
        this._check('copy button offered', button('Copy')?.mapped);
        this._check('result in the main language: no language pill', !pill.visible);
        const shortWidth = translatorBox.width;

        await reopen(1000);
        this._check('reopen on the same selection: reads, sends nothing, keeps the result',
            reads.length === 2 && payloads.length === 1 && text('automagic-result-label') === '[EN] Hola mundo, ¿cómo estás?',
            `reads=${reads.length} ${JSON.stringify(payloads)} ${text('automagic-result-label')}`);

        select('Hello there, friend');
        payloads.length = 0;
        await reopen();
        this._check('main-language text: second request to secondary with style note',
            payloads.length === 2 && payloads[1].target_lang === 'ES' &&
            payloads[1].custom_instructions?.[0] === 'Costa Rican Spanish, casual but professional',
            JSON.stringify(payloads));
        this._check('main-language text: result auto-copied to CLIPBOARD',
            writes.length === 1 && writes[0].type === St.ClipboardType.CLIPBOARD && writes[0].text === '[ES] Hello there, friend',
            JSON.stringify(writes));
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
        this._check('copy button says Copied after auto-copy, with a check icon', button('Copied')?.mapped &&
            find(button('Copied'), a => a instanceof St.Icon && a.icon_name === 'object-select-symbolic')?.visible);

        payloads.length = 0;
        await clickPill();
        this._check('cycle resends the shown text to French, no detection request',
            payloads.length === 2 && payloads[0].target_lang === 'FR' && payloads[0].text[0] === 'Hello there, friend' &&
            payloads[0].custom_instructions?.[0] === 'note FR' && !payloads[1].custom_instructions &&
            pillShows('French'), JSON.stringify(payloads));
        const hint = find(box, byClass('automagic-note-hint'));
        this._check('note-not-supported hint shown', hint.visible &&
            hint.text === `Style note not used for French (DeepL: ${NOTE_TOO_LONG}). Translated without it.`, hint.text);
        this._check('cycle result auto-copied', writes.length === 2 && writes[1].text === '[FR] Hello there, friend',
            JSON.stringify(writes));

        await click('Copied', 500);
        this._check('Copy click writes the result to CLIPBOARD',
            writes.length === 3 && writes[2].type === St.ClipboardType.CLIPBOARD &&
            writes[2].text === '[FR] Hello there, friend', JSON.stringify(writes));

        // The fake holds a "Hello slow" answer into a secondary language for SLOW_MS,
        // so the pill is clicked while the request into French still runs.
        select('Hello slow pill');
        payloads.length = 0;
        await reopen(700);
        const pillDuringRequest = pill.visible;
        await clickPill(SLOW_MS * 3);
        this._check('pill during a request: cancels and resends to the new language',
            pillDuringRequest && payloads.at(-1)?.target_lang === 'ES' && payloads.at(-1)?.text[0] === 'Hello slow pill' &&
            text('automagic-result-label') === '[ES] Hello slow pill' && pillShows('Spanish') &&
            text('automagic-direction-label') === 'English → Spanish',
            `pill=${pillDuringRequest} ${JSON.stringify(payloads.map(p => p.target_lang))} ${text('automagic-result-label')} ${checkedChip()?.accessible_name}`);
        settings.set_string('last-used-language', 'FR');
        await wait(300);

        select('Hola mundo, ¿cómo estás?');
        await reopen();
        payloads.length = 0;
        await clickPill();
        this._check('result in the main language: no chips, and a chip click sends nothing',
            payloads.length === 0 && !pill.visible && checkedChip()?.accessible_name === 'Spanish',
            JSON.stringify(payloads));

        select('');
        realSet(St.ClipboardType.CLIPBOARD, 'Bonjour tout le monde');
        reads.length = 0;
        await reopen();
        this._check('empty selection, fallback off: clipboard not read, nothing sent',
            payloads.length === 0 && !reads.includes(St.ClipboardType.CLIPBOARD) &&
            text('automagic-empty-caption') === 'Select text, then press Super+T.',
            `reads=${JSON.stringify(reads)} ${JSON.stringify(payloads)}`);
        settings.set_boolean('clipboard-fallback', true);
        await reopen();
        this._check('empty selection, fallback on: clipboard text sent',
            reads.includes(St.ClipboardType.CLIPBOARD) && payloads.some(p => p.text[0] === 'Bonjour tout le monde'),
            `reads=${JSON.stringify(reads)} ${JSON.stringify(payloads)}`);
        await click('Copy', 500);
        payloads.length = 0;
        await reopen();
        this._check('fallback skips the result copied with the Copy button',
            payloads.length === 0 && text('automagic-empty-caption') === 'Select text, then press Super+T.',
            `${JSON.stringify(payloads)} ${text('automagic-empty-caption')}`);
        // A result of several paragraphs, auto-copied, must not go back to DeepL on later opens.
        select('Hello first paragraph.\n\nHello second paragraph.');
        await reopen();
        const written = writes.at(-1)?.text ?? '';
        select('');
        payloads.length = 0;
        reads.length = 0;
        await reopen();
        await reopen();
        this._check('fallback skips a copied multi-paragraph result on two later opens',
            written.includes('\n\n') && reads.filter(r => r === St.ClipboardType.CLIPBOARD).length === 2 && payloads.length === 0,
            `written=${JSON.stringify(written)} reads=${JSON.stringify(reads)} ${JSON.stringify(payloads)}`);
        settings.set_boolean('clipboard-fallback', false);
        this._check('nothing selected: an icon and one caption, no card, source, direction or copy',
            find(box, byClass('automagic-empty-caption')).mapped && !output().mapped &&
            !find(box, byClass('automagic-source-text')).visible && !find(box, byClass('automagic-direction-label')).visible &&
            !button('Copy')?.visible && !button('Copied')?.visible);
        settings.set_strv('translate-shortcut', []);
        await reopen();
        this._check('nothing selected, no shortcut set: message leaves the shortcut out',
            text('automagic-empty-caption') === 'Select text, then open this menu.', text('automagic-empty-caption'));
        settings.reset('translate-shortcut');

        select(LONG_TEXT.repeat(2));
        await reopen();
        this._check('text over 5000 characters: error, nothing sent',
            /Text too long/.test(text('automagic-result-label')) && payloads.length === 0, text('automagic-result-label'));

        select(LONG_TEXT);
        await reopen(2500);
        const scroll = find(box, byClass('automagic-scroll-view'));
        const label = find(box, byClass('automagic-result-label'));
        const adjustment = scroll.get_child().vadjustment;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._check('long result: scroll view capped at 300px',
            scroll.height > 0 && scroll.height <= 300 * scale + 1, `height=${scroll.height} scale=${scale}`);
        this._check('long result: content taller than view, so it scrolls',
            adjustment.upper > adjustment.page_size + 1, `upper=${adjustment.upper} page=${adjustment.page_size}`);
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
        select('Hello there, friend');
        await reopen();
        await this._screenshot(`${this._out}.popup.png`, indicator.menu.actor);
        await this._checkTextScaling(indicator, settings, select, reopen, translatorBox, shortWidth);
        indicator.menu.close();
        await wait(400);

        // A 400 that does not name the custom instructions is a real error: no retry, DeepL's words shown.
        const savedNotes = settings.get_value('style-notes');
        const savedAvailable = settings.get_string('available-languages');
        const savedLast = settings.get_string('last-used-language');
        settings.set_string('available-languages', 'ES,FR,DE');
        settings.set_string('last-used-language', 'DE');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {DE: 'note DE'}));
        await wait(300);
        select('Hello again, friend');
        payloads.length = 0;
        await reopen();
        this._check('400 not about the note: not retried, the same note sent once',
            payloads.length === 2 && payloads[1].target_lang === 'DE' && payloads[1].custom_instructions?.[0] === 'note DE',
            JSON.stringify(payloads));
        this._check('400 not about the note: DeepL message shown once, with a warning icon',
            text('automagic-result-label') === `DeepL says: ${BAD_TARGET}` &&
            find(box, byClass('automagic-error-icon')).mapped, text('automagic-result-label'));
        this._check('400 not about the note: no "translated without it" hint', !find(box, byClass('automagic-note-hint')).visible);
        // The note for all languages goes first, with empty notes left out, and a refusal drops both.
        // Changing only that note must send again: the shown result is not reused.
        const ALL_NOTE = 'casual, never stiff';
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        settings.set_string('last-used-language', 'ES');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {}));
        settings.set_string('style-note-all', ALL_NOTE);
        await wait(300);
        select('Hello once more');
        payloads.length = 0;
        await reopen();
        this._check('all-languages note only: sent alone to both targets',
            payloads.length === 2 && payloads[0].target_lang === 'EN' && payloads[1].target_lang === 'ES' &&
            payloads.every(p => same(p.custom_instructions, [ALL_NOTE])), JSON.stringify(payloads));

        settings.set_string('style-note-all', 'formal');
        await wait(300);
        payloads.length = 0;
        await reopen();
        this._check('changing only the all-languages note sends again with the new note',
            payloads.length === 2 && payloads.every(p => same(p.custom_instructions, ['formal'])), JSON.stringify(payloads));

        settings.set_string('style-note-all', ALL_NOTE);
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {ES: 'Costa Rican Spanish'}));
        await wait(300);
        payloads.length = 0;
        await reopen();
        this._check('both notes: all-languages first, then the language note',
            payloads.length === 2 && same(payloads[0].custom_instructions, [ALL_NOTE]) &&
            same(payloads[1].custom_instructions, [ALL_NOTE, 'Costa Rican Spanish']), JSON.stringify(payloads));

        settings.set_string('last-used-language', 'FR');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {FR: 'note FR'}));
        await wait(300);
        payloads.length = 0;
        await reopen();
        this._check('400 about the notes: retry drops both',
            payloads.length === 3 && same(payloads[1].custom_instructions, [ALL_NOTE, 'note FR']) &&
            !('custom_instructions' in payloads[2]) && payloads[2].target_lang === 'FR', JSON.stringify(payloads));

        settings.set_string('style-note-all', '');
        settings.set_value('style-notes', new GLib.Variant('a{ss}', {}));
        settings.set_string('last-used-language', 'ES');
        await wait(300);
        payloads.length = 0;
        await reopen();
        this._check('neither note: no custom_instructions in the request',
            payloads.length === 2 && payloads.every(p => !('custom_instructions' in p)), JSON.stringify(payloads));

        indicator.menu.close();
        await wait(400);
        settings.set_string('available-languages', savedAvailable);
        settings.set_string('last-used-language', savedLast);
        settings.set_value('style-notes', savedNotes);
        await wait(300);

        const keyboard = global.stage.context.get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        const press = (keyval, state) => keyboard.notify_keyval(GLib.get_monotonic_time(), keyval, state);
        const superKey = async keyval => {
            press(Clutter.KEY_Super_L, Clutter.KeyState.PRESSED);
            press(keyval, Clutter.KeyState.PRESSED);
            press(keyval, Clutter.KeyState.RELEASED);
            press(Clutter.KEY_Super_L, Clutter.KeyState.RELEASED);
            await wait(2000);
        };

        select('Hello from the shortcut');
        payloads.length = 0;
        reads.length = 0;
        await superKey(Clutter.KEY_t);
        this._check('Super+T opens the popup and translates once',
            indicator.menu.isOpen && reads.length === 1 && payloads.length === 2 &&
            payloads.every(p => p.text[0] === 'Hello from the shortcut'),
            `open=${indicator.menu.isOpen} reads=${reads.length} ${JSON.stringify(payloads)}`);
        this._check('close-after off: popup stays open after the copy',
            indicator.menu.isOpen && writes.at(-1)?.text === '[ES] Hello from the shortcut', JSON.stringify(writes.at(-1)));
        indicator.menu.close();
        await wait(400);

        settings.set_boolean('close-after-shortcut-copy', true);
        select('Hello again, shortcut');
        await superKey(Clutter.KEY_t);
        this._check('close-after on: Super+T copies, then closes the popup',
            !indicator.menu.isOpen && writes.at(-1)?.text === '[ES] Hello again, shortcut',
            `open=${indicator.menu.isOpen} ${JSON.stringify(writes.at(-1))}`);
        select('Hola, cierre');
        await superKey(Clutter.KEY_t);
        this._check('close-after on: an uncopied result keeps the popup open',
            indicator.menu.isOpen && text('automagic-result-label') === '[EN] Hola, cierre', text('automagic-result-label'));
        settings.set_boolean('close-after-shortcut-copy', false);
        indicator.menu.close();
        await wait(400);

        settings.set_strv('translate-shortcut', ['<Super>u']);
        await wait(500);
        select('Hola por tercera vez');
        payloads.length = 0;
        await superKey(Clutter.KEY_u);
        this._check('shortcut changed while enabled takes effect',
            indicator.menu.isOpen && payloads.some(p => p.text[0] === 'Hola por tercera vez'),
            `open=${indicator.menu.isOpen} ${JSON.stringify(payloads)}`);
        indicator.menu.close();
        await wait(400);
        settings.reset('translate-shortcut');

        Main.extensionManager.disableExtension(UUID);
        await wait(800);
        this._check('disable removes the indicator', !Main.panel.statusArea[UUID]);
        Main.extensionManager.enableExtension(UUID);
        const again = await this._waitFor(() => Main.panel.statusArea[UUID], 4000);
        this._check('enable again', again);
        await wait(800);

        if (withCtt)
            await this._checkBesideCtt(again, ctt, superKey, reads, payloads);

        this._check('Free key used the Free endpoint, with header auth',
            [...endpoints].every(url => url === 'https://api-free.deepl.com/v2') &&
            payloads.every(p => p.auth === 'DeepL-Auth-Key fake-key:fx'), [...endpoints].join(' '));
        restores.forEach(restore => restore());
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

    /**
     * Checks for both editions enabled at once.
     *
     * @param {PanelMenu.Button} main - the main edition's indicator
     * @param {object} ctt - the CTT Edition's extension object
     * @param {Function} superKey - presses Super plus a key
     * @param {number[]} reads - clipboard reads so far
     * @param {object[]} payloads - fake DeepL requests so far
     */
    async _checkBesideCtt(main, ctt, superKey, reads, payloads) {
        const cttIndicator = await this._waitFor(() => Main.panel.statusArea[CTT_UUID], 4000);
        this._check('both editions: two indicators in the panel', cttIndicator && cttIndicator !== main);
        const cttSettings = ctt.stateObj.getSettings();
        const select = text => St.Clipboard.get_default().set_text(St.ClipboardType.PRIMARY, text);

        select('Hola desde la edición CTT');
        reads.length = 0;
        payloads.length = 0;
        cttIndicator.menu.open();
        await wait(1000);
        this._check('both editions: opening the CTT popup still reads and sends nothing',
            cttIndicator.menu.isOpen && reads.length === 0 && payloads.length === 0,
            `reads=${reads.length} ${JSON.stringify(payloads)}`);
        cttIndicator.menu.close();
        await wait(400);

        cttSettings.set_strv('ctt-translate-shortcut', ['<Super>y']);
        await wait(500);
        await superKey(Clutter.KEY_y);
        this._check('both editions: CTT shortcut opens only the CTT popup, with the shared key',
            cttIndicator.menu.isOpen && !main.menu.isOpen &&
            payloads.some(p => p.text[0] === 'Hola desde la edición CTT' && p.auth === 'DeepL-Auth-Key fake-key:fx'),
            `ctt=${cttIndicator.menu.isOpen} main=${main.menu.isOpen} ${JSON.stringify(payloads)}`);
        cttIndicator.menu.close();
        await wait(400);

        select('Hola desde la principal');
        payloads.length = 0;
        await superKey(Clutter.KEY_t);
        this._check('both editions: Super+T opens only the main popup',
            main.menu.isOpen && !cttIndicator.menu.isOpen && payloads.some(p => p.text[0] === 'Hola desde la principal'),
            `main=${main.menu.isOpen} ctt=${cttIndicator.menu.isOpen} ${JSON.stringify(payloads)}`);
        main.menu.close();
        await wait(400);

        // The main edition was re-enabled after the CTT Edition, so disabling the
        // CTT Edition re-creates the main indicator: look it up again.
        Main.extensionManager.disableExtension(CTT_UUID);
        await wait(800);
        const mainNow = Main.panel.statusArea[UUID];
        select('Hola sin CTT');
        payloads.length = 0;
        await superKey(Clutter.KEY_t);
        this._check('both editions: main shortcut survives disabling the CTT Edition',
            !Main.panel.statusArea[CTT_UUID] && mainNow?.menu.isOpen && payloads.some(p => p.text[0] === 'Hola sin CTT'),
            `main=${mainNow?.menu.isOpen} ${JSON.stringify(payloads)}`);
        mainNow?.menu.close();
        await wait(400);
        cttSettings.set_strv('ctt-translate-shortcut', []);
        Main.extensionManager.enableExtension(CTT_UUID);
        await this._waitFor(() => Main.panel.statusArea[CTT_UUID], 4000);
        this._check('both editions: CTT Edition enabled again', Main.panel.statusArea[CTT_UUID]);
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
     * libadwaita versions. The four automatic-action switches sit between Check usage
     * and the shortcut buttons; the walk passes them without pressing
     * Enter, which would flip them. The Style notes page is opened with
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

        // Pass the usage row and the four switches, then walk back to the shortcut
        // button: Enter on it starts capture, Ctrl+Alt+Y sets the shortcut. Enter on
        // Clear before it is harmless.
        const shortcut = () => JSON.stringify(settings.get_strv('translate-shortcut'));
        for (let step = 0; step < 5; step++)
            await shiftTab();
        for (let step = 0; step < 5 && shortcut() !== '["<Control><Alt>y"]'; step++) {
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
        settings.reset('translate-shortcut');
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
            let out = source === LONG_TEXT ? LONG_TEXT : `[${payload.target_lang}] ${source}`;
            // The selection reaches DeepL without blank lines; a real answer may still hold some.
            if (source.startsWith('Hello first paragraph'))
                out = out.replace(/\n/g, '\n\n');
            const body = {translations: [{text: out, detected_source_language: source.startsWith('Hello') ? 'EN' : 'ES'}]};
            msg.set_status(200, null);
            msg.set_response('application/json', Soup.MemoryUse.COPY, encoder.encode(JSON.stringify(body)));
            if (source.startsWith('Hello slow') && payload.target_lang !== 'EN') {
                msg.pause();
                GLib.timeout_add(GLib.PRIORITY_DEFAULT, SLOW_MS, () => {
                    msg.unpause();
                    return GLib.SOURCE_REMOVE;
                });
            }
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

    /**
     * Check the popup at GNOME text scaling 1.25 and 1.5: no label is cut
     * off, the preview keeps at most two lines, the pill and the copy button
     * fit inside the popup, its width is the same for short and long text,
     * and it fits on the screen. Saves a screenshot at 1.5, then restores
     * the scaling and the language list.
     *
     * @param {PanelMenu.Button} indicator - the main indicator
     * @param {Gio.Settings} settings - the extension settings
     * @param {Function} select - puts text in the primary selection
     * @param {Function} reopen - closes and opens the popup
     * @param {St.BoxLayout} translatorBox - the popup's content box
     * @param {number} shortWidth - the content width for a short result at scale 1
     */
    async _checkTextScaling(indicator, settings, select, reopen, translatorBox, shortWidth) {
        const iface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        const box = indicator.menu.box;
        const byCls = cls => find(box, byClass(cls));
        const savedLanguages = settings.get_string('available-languages');
        settings.set_string('available-languages', 'ES,FR,DE');
        settings.set_string('last-used-language', 'ES');
        // Content inside the popup's box, with a pixel of rounding.
        const inside = actor => {
            const [x] = actor.get_transformed_position();
            const [w] = actor.get_transformed_size();
            const [bx] = translatorBox.get_transformed_position();
            const [bw] = translatorBox.get_transformed_size();
            return actor.mapped && w > 0 && x >= bx - 1 && x + w <= bx + bw + 1;
        };
        const fullLabel = label => label && !label.clutter_text.get_layout().is_ellipsized();
        // The helper polls the shell: each wait must finish before the next check.
        /* eslint-disable no-await-in-loop */
        for (const factor of [1.25, 1.5]) {
            iface.set_double('text-scaling-factor', factor);
            select('Hello there, friend');
            // Let the shell apply the new font size before the popup opens.
            await wait(800);
            await reopen(2000);
            // The last chip is the rightmost, the first to leave the popup if the row grew too wide.
            const pillButton = byCls('automagic-lang-chips').get_children().at(-1);
            const copyButton = byCls('automagic-copy-button');
            const source = byCls('automagic-source-text');
            const labels = [byCls('automagic-direction-label'), find(copyButton, a => a instanceof St.Label)];
            // A chip draws its code with no St.Label to inspect; it is whole when it got its natural width.
            const chipWhole = pillButton.width >= pillButton.get_preferred_width(-1)[1] - 1;
            const sourceLines = source.clutter_text.get_layout().get_line_count();
            this._check(`text scaling ${factor}: direction, chip and copy labels not cut off`,
                labels.every(fullLabel) && chipWhole,
                `${labels.map(l => `${l?.text}:${fullLabel(l)}`).join(' | ')} chip=${pillButton.width}/${pillButton.get_preferred_width(-1)[1]}`);
            this._check(`text scaling ${factor}: last chip and copy button inside the popup`,
                inside(pillButton) && inside(copyButton), `pill=${inside(pillButton)} copy=${inside(copyButton)} box=${translatorBox.width}`);
            const shortScaled = translatorBox.width;
            select(LONG_TEXT);
            await reopen(2500);
            const longLines = source.clutter_text.get_layout().get_line_count();
            const [, menuY] = indicator.menu.actor.get_transformed_position();
            const [, menuH] = indicator.menu.actor.get_transformed_size();
            this._check(`text scaling ${factor}: preview at most 2 lines, same width for long text, fits on screen`,
                sourceLines <= 2 && longLines <= 2 && Math.abs(translatorBox.width - shortScaled) < 1 &&
                menuY + menuH <= global.stage.height,
                `lines=${sourceLines}/${longLines} width=${shortScaled}/${translatorBox.width} base=${shortWidth} bottom=${menuY + menuH}`);
            if (factor === 1.5) {
                select('Hello there, friend');
                await reopen(2000);
                await this._screenshot(`${this._out}.popup-text-1.5.png`, indicator.menu.actor);
            }
        }
        /* eslint-enable no-await-in-loop */
        iface.reset('text-scaling-factor');
        settings.set_string('available-languages', savedLanguages);
        await wait(800);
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
