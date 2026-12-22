// Smoke test: painting cursors and switching the tool with a held key and the mouse.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const UUID = 'draw-on-gnome@daveprowse.github.io';

export async function paintingTest(t) {
    const manager = () => Main.extensionManager.lookup(UUID)?.stateObj?.areaManager;
    const ctrl = state => t._keyboard.notify_keyval(
        GLib.get_monotonic_time(), Clutter.KEY_Control_L, state);

    t.check(await t.until(() => manager()), 'extension is running');
    await t.move(400, 400);
    manager().toggleDrawing();
    t.check(await t.until(() => manager().activeArea), 'drawing mode starts');
    const area = manager().activeArea;
    if (area.helper.visible)
        await t.key(Clutter.KEY_Escape);

    await t.move(420, 420);
    t.check(await t.until(() => area.drawingCursor?._actor?.visible), 'painting cursor is shown');
    await t.screenshot('cursor');

    const switcher = area.toolSwitcher;
    const before = area.currentTool;
    ctrl(Clutter.KeyState.PRESSED);
    try {
        await t.move(425, 420);
        await t.move(470, 420);
        t.check(await t.until(() => switcher.isOpen), 'Ctrl + mouse move opens the tool bar');
        const [x, y] = global.get_pointer();
        await t.move(x + switcher._cell, y);
        await t.wait(200);
        await t.screenshot('tool-bar');
    } finally {
        ctrl(Clutter.KeyState.RELEASED);
    }
    t.check(await t.until(() => !switcher.isOpen), 'releasing Ctrl closes the tool bar');
    t.check(area.currentTool !== before, `the tool changed (${before} -> ${area.currentTool})`);
    await t.move(600, 450);
    t.check(await t.until(() => area.drawingCursor?._actor?.visible), 'the cursor is back');
    await t.screenshot('after-switch');

    manager().toggleDrawing();
    t.check(await t.until(() => !manager().activeArea), 'drawing mode ends');
}

export default async function (t) {
    await t.profileMark('start');
    await paintingTest(t);
    await t.profileMark('end');
}
