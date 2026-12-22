/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Switches the drawing tool with a held key and the mouse: moving the mouse while the key is held
 * opens a bar of tools, the tool nearest to the pointer is highlighted, and releasing the key
 * (or clicking) selects it. Escape closes the bar without a change.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

const OPEN_DISTANCE = 30; // px, so that Ctrl+letter shortcuts don't open the bar
const CELL_SIZE = 56;
const ICON_SIZE = 28;
const RELEASE_CHECK_INTERVAL = 40; // ms
const BAR_OFFSET = 40; // from the pointer to the bar

const { CONTROL_MASK, SHIFT_MASK, MOD1_MASK } = Clutter.ModifierType;
const ALL_MASKS = CONTROL_MASK | SHIFT_MASK | MOD1_MASK;
const BUTTON_MASKS = Clutter.ModifierType.BUTTON1_MASK | Clutter.ModifierType.BUTTON2_MASK | Clutter.ModifierType.BUTTON3_MASK;
const MASKS = {
    'disabled': 0,
    'ctrl': CONTROL_MASK,
    'shift': SHIFT_MASK,
    'alt': MOD1_MASK,
    'ctrl-shift': CONTROL_MASK | SHIFT_MASK,
    'ctrl-alt': CONTROL_MASK | MOD1_MASK,
    'shift-alt': SHIFT_MASK | MOD1_MASK,
};
const KEY_MASKS = {
    [Clutter.KEY_Control_L]: CONTROL_MASK, [Clutter.KEY_Control_R]: CONTROL_MASK,
    [Clutter.KEY_Shift_L]: SHIFT_MASK, [Clutter.KEY_Shift_R]: SHIFT_MASK,
    [Clutter.KEY_Alt_L]: MOD1_MASK, [Clutter.KEY_Meta_L]: MOD1_MASK, [Clutter.KEY_Meta_R]: MOD1_MASK,
};

export class ToolSwitcher {
    constructor(area, Tool, displayStrings) {
        this._area = area;
        this._displayStrings = displayStrings;
        this._tools = [
            Tool.NONE, Tool.HIGHLIGHTER, Tool.LINE, Tool.ARROW, Tool.RECTANGLE, Tool.ELLIPSE, Tool.POLYGON,
            Tool.POLYLINE, Tool.TEXT, Tool.IMAGE, Tool.LASER, Tool.MOVE, Tool.RESIZE, Tool.MIRROR,
        ];
        this._mask = 0;
        this._origin = null;
        this._suppressed = false;
    }

    get isOpen() {
        return !!this._bar;
    }

    setModifier(name) {
        this.cancel();
        this._mask = MASKS[name] ?? 0;
    }

    // Ignore the mouse until the key is pressed again.
    suppress() {
        this._close();
        this._suppressed = true;
    }

    // Returns whether the motion belongs to the switcher.
    handleMotion(event) {
        let state = event.get_state();
        let held = this._mask && (state & ALL_MASKS) == this._mask;

        if (this.isOpen) {
            if (held)
                this._highlightAt(event.get_coords()[0]);
            else
                this.commit();
            return true;
        }

        if (!held) {
            this._origin = null;
            this._suppressed = false;
            return false;
        }

        let area = this._area;
        // The keys have other meanings while drawing, transforming or writing.
        if ((state & BUTTON_MASKS) || area.motionHandler || area.currentElement || area.isWriting ||
            area.grabbedElementLocked || area.laserKeyPressed || area.helper.visible)
            this._suppressed = true;
        if (this._suppressed)
            return false;

        let [x, y] = event.get_coords();
        this._origin ??= [x, y];
        if (Math.hypot(x - this._origin[0], y - this._origin[1]) < OPEN_DISTANCE)
            return false;

        this._open(x, y);
        return true;
    }

    // Returns whether the key was used by the switcher.
    handleKeyPress(event) {
        let symbol = event.get_key_symbol();
        if (this.isOpen && symbol == Clutter.KEY_Escape) {
            this.suppress();
            this._area.updatePointerCursor();
            return true;
        }
        if (KEY_MASKS[symbol])
            this._origin = null;
        else
            this.suppress();
        return false;
    }

    handleKeyRelease(event) {
        if (!(KEY_MASKS[event.get_key_symbol()] & this._mask))
            return;
        if (this.isOpen)
            this.commit();
        this._origin = null;
        this._suppressed = false;
    }

    commit() {
        let tool = this._tools[this._index];
        // Until the key is released, the mouse is for drawing again.
        this.suppress();
        if (tool != this._area.currentTool)
            this._area.selectTool(tool);
        this._area.updatePointerCursor();
    }

    cancel() {
        this._close();
        this._origin = null;
        this._suppressed = false;
    }

    _open(stageX, stageY) {
        let area = this._area;
        let [, x, y] = area.transform_stage_point(stageX, stageY);
        let scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._cell = Math.floor(Math.min(CELL_SIZE * scale, area.width / (this._tools.length + 1)));

        this._bar = new St.Widget({ style_class: 'draw-on-gnome-tool-switcher', reactive: false });
        this._cells = this._tools.map((tool, i) => {
            let cell = new St.Bin({
                style_class: 'draw-on-gnome-tool-switcher-item',
                child: new St.Icon({ gicon: area.getToolIcon(tool), icon_size: ICON_SIZE }),
                x: i * this._cell, y: 0, width: this._cell, height: this._cell,
            });
            this._bar.add_child(cell);
            return cell;
        });
        this._label = new St.Label({ style_class: 'draw-on-gnome-tool-switcher-label' });
        this._bar.set_size(this._cell * this._tools.length, this._cell);
        area.add_child(this._bar);
        area.add_child(this._label);

        // Start with the current tool under the pointer.
        let current = Math.max(0, this._tools.indexOf(area.currentTool));
        let barX = x - (current + 0.5) * this._cell;
        this._barX = Math.round(Math.max(0, Math.min(barX, area.width - this._bar.width)));
        let above = y - BAR_OFFSET * scale - this._cell;
        // The label needs another cell above the bar.
        let barY = above > this._cell ? above : y + BAR_OFFSET * scale + this._cell;
        this._bar.set_position(this._barX, Math.round(barY));
        this._index = -1;
        this._highlightAt(stageX);

        // GNOME Shell doesn't always pass on the release of a modifier key (e.g. of the "locate
        // pointer" key, Ctrl), so look at the state of the keyboard as well.
        this._releaseCheckId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RELEASE_CHECK_INTERVAL, () => {
            let [, , state] = global.get_pointer();
            if ((state & this._mask) == this._mask)
                return GLib.SOURCE_CONTINUE;
            this._releaseCheckId = null;
            this.commit();
            return GLib.SOURCE_REMOVE;
        });
    }

    _highlightAt(stageX) {
        let [, x] = this._area.transform_stage_point(stageX, 0);
        let index = Math.floor((x - this._barX) / this._cell);
        index = Math.max(0, Math.min(index, this._tools.length - 1));
        if (index == this._index)
            return;
        this._cells[this._index]?.remove_style_pseudo_class('selected');
        this._cells[index].add_style_pseudo_class('selected');
        this._index = index;

        this._label.text = this._displayStrings.Tool[this._tools[index]];
        let [, width] = this._label.get_preferred_width(-1);
        let [, height] = this._label.get_preferred_height(-1);
        let labelX = this._barX + (index + 0.5) * this._cell - width / 2;
        this._label.set_position(Math.round(Math.max(0, Math.min(labelX, this._area.width - width))),
            Math.round(this._bar.y - height - 6));
    }

    _close() {
        if (this._releaseCheckId) {
            GLib.source_remove(this._releaseCheckId);
            this._releaseCheckId = null;
        }
        this._bar?.destroy();
        this._label?.destroy();
        this._bar = this._label = this._cells = null;
    }

    destroy() {
        this._close();
        this._area = null;
    }
}
