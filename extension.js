// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * Entry point of Automagic Panel Translator.
 *
 * enable() adds the panel indicator from indicator.js; disable() destroys
 * it, which removes its keybinding and cancels any DeepL request. Nothing
 * is created at import time.
 */

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {TranslatorIndicator} from './indicator.js';

/**
 * The extension: one panel indicator while enabled.
 */
export default class AutomagicPanelTranslatorExtension extends Extension {
    /**
     * Add the indicator to the panel.
     */
    enable() {
        this._indicator = new TranslatorIndicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    /**
     * Destroy the indicator and everything it owns.
     */
    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
