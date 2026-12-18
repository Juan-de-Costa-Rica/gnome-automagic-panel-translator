/**
 * Development helper, not part of any release zip.
 *
 * Loaded by tools/screenshot.sh into a throwaway headless GNOME Shell next to
 * the translator extension. It waits for the translator's panel button, opens
 * its menu, writes demo text into the popup labels, and saves a PNG of the
 * popup area with Shell.Screenshot. It reads its settings from environment
 * variables set by the launcher (APT_SHOT_*), and writes `<out>.done` or
 * `<out>.failed` so the launcher knows when to stop the shell.
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const env = name => GLib.getenv(name) ?? '';

/**
 * Find the first St.Label under `actor` whose style class contains `cls`.
 *
 * @param {Clutter.Actor} actor - Root of the search.
 * @param {string} cls - Style class fragment.
 * @returns {St.Label|null}
 */
function findLabel(actor, cls) {
    return findActor(actor, cls, St.Label);
}

/**
 * Find the first actor of `type` under `actor` whose style class contains `cls`.
 *
 * @param {Clutter.Actor} actor - Root of the search.
 * @param {string} cls - Style class fragment.
 * @param {Function} [type] - Actor class to match, any actor by default.
 * @returns {Clutter.Actor|null}
 */
function findActor(actor, cls, type = Object) {
    if (actor instanceof type && (actor.style_class ?? '').includes(cls))
        return actor;
    for (const child of actor.get_children()) {
        const hit = findActor(child, cls, type);
        if (hit)
            return hit;
    }
    return null;
}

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
        indicator.menu.open(false);
        await new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 800, () => {
            r();
            return GLib.SOURCE_REMOVE;
        }));

        const box = indicator.menu.box;
        const set = (cls, text) => {
            const label = findLabel(box, cls);
            if (label && text) {
                label.set_text(text);
                // The popup hides these until a translation ran, so show the one we filled.
                label.visible = true;
            }
            return label !== null;
        };
        const found = {
            source: set('automagic-source-text', env('APT_SHOT_SOURCE')),
            direction: set('automagic-direction-label', env('APT_SHOT_DIRECTION')),
            result: set('automagic-result-label', env('APT_SHOT_RESULT')),
        };
        const copy = findActor(box, 'automagic-copy-button');
        if (copy && env('APT_SHOT_RESULT'))
            copy.visible = true;
        console.log(`apt-shot: labels found ${JSON.stringify(found)}`);

        await new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1200, () => {
            r();
            return GLib.SOURCE_REMOVE;
        }));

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
