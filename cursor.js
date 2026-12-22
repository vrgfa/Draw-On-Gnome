/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * The painting cursors of drawing mode.
 *
 * GNOME 50 lets an extension choose among the system cursors only (Clutter.Actor.set_cursor_type),
 * so a painting cursor is an actor that follows the pointer while the system cursor is hidden.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { Shape } from './elements.js';

const SVG_SIZE = 48;
const INK_PLACEHOLDER = /#ff00fe/g;
const PAINT_HOT_SPOT = [3, 45];
const PRECISE_HOT_SPOT = [12, 12];
// Tools that have a painting cursor of their own in "show the selected tool" mode.
const TOOL_CURSORS = { [Shape.NONE]: 'pencil', [Shape.HIGHLIGHTER]: 'highlighter' };

const decoder = new TextDecoder();

export class DrawingCursor {
    constructor(area) {
        this._area = area;
        this._style = 'system';
        this._size = 40;
        this._svgs = {};

        this._actor = new St.Widget({ visible: false, reactive: false });
        this._image = new St.Icon();
        this._badge = new St.Icon({ style_class: 'draw-on-gnome-cursor-badge' });
        this._actor.add_child(this._image);
        this._actor.add_child(this._badge);
        area.add_child(this._actor);
    }

    configure(style, size) {
        this._style = style;
        this._size = size;
        this._lookKey = null;
    }

    // Returns whether the painting cursor is shown, so that the system one has to be hidden.
    sync(cursorName) {
        let area = this._area;
        let visible = this._style != 'system' && area.reactive && !area.toolSwitcher?.isOpen && this._appliesTo(cursorName);

        if (visible) {
            if (!this._actor.visible)
                this.moveTo(...global.get_pointer());
            visible = this._inside;
        }

        if (visible) {
            this._updateLook();
            if (area.get_last_child() != this._actor)
                area.set_child_above_sibling(this._actor, null);
        }
        this._actor.visible = visible;
        return visible;
    }

    _appliesTo(cursorName) {
        // The system cursor is easier to use in the menu.
        if (this._area._menu?.menu.isOpen)
            return false;
        if (this._area.hasManipulationTool)
            return this._style == 'tool';
        return cursorName == 'POINTER' || cursorName == 'CROSSHAIR';
    }

    moveTo(stageX, stageY) {
        let [ok, x, y] = this._area.transform_stage_point(stageX, stageY);
        // The pointer may be on another monitor.
        this._inside = ok && x >= 0 && y >= 0 && x < this._area.width && y < this._area.height;
        this._pointer = [x, y];
        this._place();
    }

    _place() {
        if (!this._pointer || !this._hotSpot)
            return;
        this._actor.set_position(Math.round(this._pointer[0] - this._hotSpot[0]),
            Math.round(this._pointer[1] - this._hotSpot[1]));
    }

    _updateLook() {
        let tool = this._area.currentTool;
        // The highlighter tool always paints yellow.
        let ink = tool == Shape.HIGHLIGHTER ? '#ffff00' : this._area.currentColor?.to_string().slice(0, 7) ?? '#ffffff';
        let name = this._style == 'tool' ? TOOL_CURSORS[tool] ?? 'precise' : this._style;
        let scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        let lookKey = [name, name == 'precise' ? tool : '', ink, this._size, scale].join();
        if (lookKey == this._lookKey)
            return;
        this._lookKey = lookKey;

        let precise = name == 'precise';
        this._image.icon_size = this._size;
        this._image.gicon = this._getImage(name, ink);
        this._badge.visible = precise;
        if (precise) {
            this._badge.icon_size = Math.round(this._size * 0.45);
            this._badge.gicon = this._area.getToolIcon(tool);
            this._badge.set_position(this._size * scale * 0.45, this._size * scale * 0.45);
        }

        this._hotSpot = (precise ? PRECISE_HOT_SPOT : PAINT_HOT_SPOT).map(v => v * this._size * scale / SVG_SIZE);
        this._place();
    }

    _getImage(name, ink) {
        if (!this._svgs[name]) {
            let file = this._area._extension.dir.resolve_relative_path(`data/cursors/${name}.svg`);
            let [, contents] = file.load_contents(null);
            this._svgs[name] = decoder.decode(contents);
        }
        let svg = this._svgs[name].replace(INK_PLACEHOLDER, ink);
        return Gio.BytesIcon.new(new GLib.Bytes(new TextEncoder().encode(svg)));
    }

    hide() {
        this._actor.visible = false;
    }

    destroy() {
        this._actor.destroy();
        this._area = null;
    }
}
