// Smoke test: painting cursors and switching the tool with a held key and the mouse wheel, line width with the wheel.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const UUID = 'draw-on-gnome@daveprowse.github.io';

// Longest time in ms that a requested redraw of the stage has to wait, measured for `duration` ms.
async function longestFrameGap(t, duration) {
    const end = Date.now() + duration;
    let longest = 0;
    while (Date.now() < end) {
        const start = Date.now();
        let id;
        const painted = new Promise(resolve => (id = global.stage.connect('after-paint', resolve)));
        global.stage.queue_redraw();
        await Promise.race([painted, t.wait(3000)]);
        global.stage.disconnect(id);
        longest = Math.max(longest, Date.now() - start);
    }
    return longest;
}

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

    // every tool, picked in the tool bar with Ctrl and the wheel: the bar closes, the screen goes on being redrawn
    const start = area.currentTool;
    const bad = [];
    for (let i = 0; i < switcher._tools.length; i++) {
        const next = switcher._tools[(switcher._tools.indexOf(area.currentTool) + 1) % switcher._tools.length];
        ctrl(Clutter.KeyState.PRESSED);
        try {
            await wheel(Clutter.ScrollDirection.DOWN);
        } finally {
            ctrl(Clutter.KeyState.RELEASED);
        }
        await t.until(() => !switcher.isOpen);
        await t.move(640 + (i % 2) * 20, 500);
        const wait = await longestFrameGap(t, 400);
        const pointerShown = area.laserPointerActive || area.drawingCursor?._actor?.visible || global.backend.get_cursor_tracker().get_pointer_visible();
        if (switcher.isOpen || area.currentTool !== next || wait >= 500 || !pointerShown)
            bad.push(`tool ${next}: current ${area.currentTool}, gap ${wait} ms, pointer ${pointerShown}`);
        if (area.currentTool === 9 && !area.laserPointerActive)
            bad.push('the laser pointer is not on');
    }
    t.check(!bad.length && area.currentTool === start,
        `every tool picked with Ctrl + wheel keeps the screen and a pointer alive (${bad.join('; ') || switcher._tools.length + ' tools'})`);

    // laser pointer with the mouse kept still: the screen has to go on being redrawn
    const toolBefore = area.currentTool;
    area.selectTool(9);
    await t.move(700, 520);
    await t.move(720, 540);
    t.check(await t.until(() => area.laserPointerActive), 'the laser pointer is on');
    const gap = await longestFrameGap(t, 2000);
    await t.screenshot('laser');
    t.check(gap < 500, `the screen is still redrawn with the laser pointer on (longest gap ${gap} ms)`);
    t.check(area.laserLayer.width < 200 && area.laserLayer.height < 200,
        `the laser layer covers only the trail (${area.laserLayer.width}x${area.laserLayer.height})`);
    area._onLaserMotion(null, {get_coords: () => [-50, 300]});
    t.check(!area.laserPointerActive, 'the laser pointer turns off outside the monitor');
    await t.move(740, 560);
    t.check(await t.until(() => area.laserPointerActive), 'it comes back on the monitor');
    area.selectTool(toolBefore);
    t.check(!area.laserPointerActive, 'another tool turns the laser pointer off');

    // image tool without an image: nothing is inserted, and drawing mode can still be left
    const count = area.elements.length;
    const getNext = manager()._extension.FILES.IMAGES.getNext;
    manager()._extension.FILES.IMAGES.getNext = () => null;
    try {
        area.selectTool(7);
        area.currentImage = null;
        await t.move(800, 600);
        for (const state of [1, 0]) {
            t._pointer.notify_button(GLib.get_monotonic_time(), 0x110, state);
            await t.wait(150);
        }
        t.check(!area.currentElement && area.elements.length === count, 'a click with no image inserts nothing');
    } finally {
        manager()._extension.FILES.IMAGES.getNext = getNext;
    }

    // whatever fails while leaving, the keyboard and the pointer are released
    area.leaveDrawingMode = function (...args) {
        delete this.leaveDrawingMode;
        this.leaveDrawingMode(...args);
        throw new Error('expected by the test');
    };
    try {
        manager().toggleDrawing();
    } catch (e) {
        // before the fix
    }
    t.check(await t.until(() => !manager().activeArea), 'drawing mode ends');
    t.check(Main.modalActorFocusStack.length === 0, 'the keyboard and the pointer are released');
}

export default async function (t) {
    await t.profileMark('start');
    await paintingTest(t);
    await t.profileMark('end');
}
