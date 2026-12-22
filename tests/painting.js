// Smoke test: painting cursors and switching the tool with a held key and the mouse wheel, line width with the wheel.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const UUID = 'draw-on-gnome@daveprowse.github.io';

export async function paintingTest(t) {
    const manager = () => Main.extensionManager.lookup(UUID)?.stateObj?.areaManager;
    const ctrl = state => t._keyboard.notify_keyval(
        GLib.get_monotonic_time(), Clutter.KEY_Control_L, state);

    const wheel = async direction => {
        t._pointer.notify_discrete_scroll(GLib.get_monotonic_time(), direction, Clutter.ScrollSource.WHEEL);
        await t.wait(150);
    };

    t.check(await t.until(() => manager()), 'extension is running');
    await t.move(400, 400);
    manager().toggleDrawing();
    t.check(await t.until(() => manager().activeArea), 'drawing mode starts');
    const area = manager().activeArea;
    if (area.helper.visible)
        await t.key(Clutter.KEY_Escape);

    await t.move(420, 420);
    t.check(await t.until(() => area.drawingCursor?._actor?.visible), 'painting cursor is shown');
    const cursor = area.drawingCursor;
    t.check(cursor._badge.visible && cursor._badge.gicon === area.getToolIcon(area.currentTool),
        'the free drawing cursor is the cross with the tool\'s own icon');
    await t.screenshot('cursor');

    const switcher = area.toolSwitcher;
    const before = area.currentTool;
    const widthBefore = area.currentLineWidth;
    ctrl(Clutter.KeyState.PRESSED);
    try {
        await t.move(470, 420);
        t.check(!switcher.isOpen, 'Ctrl + mouse move does not open the tool bar');
        await wheel(Clutter.ScrollDirection.DOWN);
        t.check(await t.until(() => switcher.isOpen), 'Ctrl + mouse wheel opens the tool bar');
        await wheel(Clutter.ScrollDirection.DOWN);
        await wheel(Clutter.ScrollDirection.DOWN);
        await wheel(Clutter.ScrollDirection.UP);
        await t.screenshot('tool-bar');
    } finally {
        ctrl(Clutter.KeyState.RELEASED);
    }
    t.check(await t.until(() => !switcher.isOpen), 'releasing Ctrl closes the tool bar');
    const expected = switcher._tools[switcher._tools.indexOf(before) + 2];
    t.check(area.currentTool === expected, `two steps on is selected (${before} -> ${area.currentTool})`);
    t.check(area.currentLineWidth === widthBefore, 'Ctrl + mouse wheel leaves the line width alone');

    // pointing at a tool highlights it, clicking it selects it
    const elements = area.elements.length;
    ctrl(Clutter.KeyState.PRESSED);
    try {
        await wheel(Clutter.ScrollDirection.DOWN);
        await t.until(() => switcher.isOpen);
        const [first, second] = [switcher._tools.indexOf(expected) + 3, switcher._tools.indexOf(expected) + 4];
        await t.hover(switcher._cells[first], 150);
        t.check(switcher._index === first && switcher._cells[first].has_style_pseudo_class('selected'),
            'pointing at a tool highlights it');
        await wheel(Clutter.ScrollDirection.UP);
        t.check(switcher._index === first - 1, 'the wheel goes on from the tool pointed at');
        await t.hover(switcher._cells[second], 150);
        t.check(switcher._index === second && switcher._cells.filter(c => c.has_style_pseudo_class('selected')).length === 1,
            'only the tool under the pointer is highlighted');
        await t.screenshot('tool-bar-hover');
        const wanted = switcher._tools[second];
        await t.click(switcher._cells[second]);
        t.check(!switcher.isOpen && area.currentTool === wanted, `clicking a tool selects it (${area.currentTool})`);
        await t.move(700, 500);
        t.check(area.elements.length === elements && !area.currentElement && !switcher.isOpen,
            'the click draws nothing');
    } finally {
        ctrl(Clutter.KeyState.RELEASED);
    }

    await t.move(600, 450);
    t.check(await t.until(() => area.drawingCursor?._actor?.visible), 'the cursor is back');
    await t.screenshot('after-switch');

    // the tool's own message must be gone first
    const osd = () => Main.osdWindowManager._osdWindows.find(w => w.visible);
    await t.until(() => !osd());
    await wheel(Clutter.ScrollDirection.UP);
    const shown = await t.until(() => osd());
    t.check(shown && shown._label.text.includes(`${widthBefore + 1}`) && area.currentLineWidth === widthBefore + 1,
        `the wheel alone shows the line width (${shown?._label.text})`);
    await t.screenshot('line-width');

    manager().toggleDrawing();
    t.check(await t.until(() => !manager().activeArea), 'drawing mode ends');
}

export default async function (t) {
    await t.profileMark('start');
    await paintingTest(t);
    await t.profileMark('end');
}
