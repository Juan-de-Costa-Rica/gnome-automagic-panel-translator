/**
 * Development helper, not part of any release zip.
 *
 * Loaded by tools/screenshot.sh into a throwaway headless GNOME Shell next to
 * the translator extension (either edition). It waits for the translator's
 * panel button, puts demo text in the primary selection, swaps the DeepL
 * client for a fake that answers with demo text, and drives the real popup:
 * it opens the menu and, when asked, clicks "Translate selected text". The
 * popup code then lays itself out as it would for a real result. Nothing is
 * sent over the network and no keyring is read. It saves a PNG of the popup
 * area with Shell.Screenshot, reads its settings from environment variables
 * set by the launcher (APT_SHOT_*), and writes `<out>.done` or `<out>.failed`
 * so the launcher knows when to stop the shell.
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const env = name => GLib.getenv(name) ?? '';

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
 * Find the first actor under `actor`, depth first, that passes `test`.
 *
 * @param {Clutter.Actor} actor - Root of the search.
 * @param {Function} test - Predicate on an actor.
 * @returns {Clutter.Actor|null}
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

/**
 * A stand-in for DeepLTranslator: every request answers APT_SHOT_RESULT,
 * with APT_SHOT_DETECTED (default EN) as the detected source language, or
 * fails with APT_SHOT_ERROR, with APT_SHOT_ERROR_STATUS as its HTTP status,
 * when that is set.
 */
const fakeTranslator = {
    translate: () => env('APT_SHOT_ERROR')
        ? Promise.reject(Object.assign(new Error(env('APT_SHOT_ERROR')), {status: Number(env('APT_SHOT_ERROR_STATUS'))}))
        : Promise.resolve({
            text: env('APT_SHOT_RESULT'),
            detectedSourceLang: env('APT_SHOT_DETECTED') || 'EN',
            styleNoteSkipped: false,
            styleNoteReason: '',
        }),
};

export default class ScreenshotHelper extends Extension {
    enable() {
        this._out = env('APT_SHOT_OUT');
        this._tries = 0;
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => this._step());
    }

    disable() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
    }

    _fail(message) {
        console.error(`apt-shot: ${message}`);
        try {
            GLib.file_set_contents(`${this._out}.failed`, message);
        } catch (e) {
            console.error(`apt-shot: cannot write failed file: ${e.message}`);
        }
    }

    _step() {
        const indicator = Main.panel.statusArea[env('APT_SHOT_UUID')];
        if (!indicator) {
            if (++this._tries > 20) {
                this._timer = 0;
                this._fail('translator indicator never appeared');
                return GLib.SOURCE_REMOVE;
            }
            return GLib.SOURCE_CONTINUE;
        }
        this._timer = 0;
        this._capture(indicator).catch(e => this._fail(`${e.message}\n${e.stack}`));
        return GLib.SOURCE_REMOVE;
    }

    async _capture(indicator) {
        Main.overview.hide();
        const settings = Main.extensionManager.lookup(env('APT_SHOT_UUID')).stateObj.getSettings();
        if (env('APT_SHOT_LANGUAGES'))
            settings.set_string('available-languages', env('APT_SHOT_LANGUAGES'));
        St.Clipboard.get_default().set_text(St.ClipboardType.PRIMARY, env('APT_SHOT_SELECTION'));
        indicator._getTranslator = () => Promise.resolve(fakeTranslator);
        await wait(800);

        indicator.menu.open(false);
        await wait(800);
        const box = indicator.menu.box;
        if (env('APT_SHOT_TRANSLATE') === '1') {
            const button = find(box, a => a instanceof St.Button && a.label === 'Translate selected text');
            if (!button)
                throw new Error('no "Translate selected text" button in this edition');
            button.emit('clicked', 1);
        }
        await wait(1200);
        if (env('APT_SHOT_SCROLL') === '1') {
            const adjustment = find(box, a => (a.style_class ?? '').includes('automagic-scroll-view')).get_child().vadjustment;
            adjustment.value = (adjustment.upper - adjustment.page_size) / 2;
            await wait(500);
        }

        const [x, y, w, h] = this._extents(indicator.menu.actor);
        console.log(`apt-shot: popup extents ${x},${y} ${w}x${h}`);

        const shot = new Shell.Screenshot();
        const file = Gio.File.new_for_path(this._out);
        const stream = file.replace(null, false, Gio.FileCreateFlags.NONE, null);
        Gio._promisify(Shell.Screenshot.prototype, 'screenshot', 'screenshot_finish');
        Gio._promisify(Shell.Screenshot.prototype, 'screenshot_area', 'screenshot_area_finish');
        const pad = 8;
        if (w > 0 && h > 0) {
            // From the top of the screen so the panel bar shows above the popup.
            const x0 = Math.max(0, x - pad);
            const width = Math.min(w + pad * 2, global.stage.width - x0);
            await shot.screenshot_area(x0, 0, width, y + h + pad, stream);
        } else {
            await shot.screenshot(false, stream);
        }
        stream.close(null);
        GLib.file_set_contents(`${this._out}.done`, 'ok');
        console.log(`apt-shot: saved ${this._out}`);
    }

    _extents(actor) {
        const [x, y] = actor.get_transformed_position();
        const [w, h] = actor.get_transformed_size();
        return [Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h)];
    }
}
