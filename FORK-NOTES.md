# Fork notes

Fork of [daveprowse/Draw-On-Gnome](https://github.com/daveprowse/Draw-On-Gnome) (version 12, GNOME 50 and 51).
The changes are on the branch `painting-cursors`; `main` follows upstream. The installed branch is `painting-cursors`:
`~/.local/share/gnome-shell/extensions/draw-on-gnome@daveprowse.github.io` is a symlink to this folder.

## Changes

- **Painting cursors** (`cursor.js`, `data/cursors/`): "Show the selected tool" (the default) is a small cross
  with the tool's own icon, for every tool. The others are a pencil, fountain pen, paintbrush, marker, highlighter or
  crayon with the tip in the current drawing colour.
  GNOME 50 has no API for custom cursor images, so the cursor is an actor that follows the pointer while the system
  cursor is hidden.
- **Pencil icon** (`data/icons/tool-none-symbolic.svg`): now from the Papirus set, like most of the other tool icons.
- **System cursors work again on GNOME 50**: hand, cross, move and text cursors are set with
  `Clutter.Actor.set_cursor_type()`, which replaces the removed `display.set_cursor()`.
- **Tool switching with a key and the mouse wheel** (`toolswitcher.js`): in drawing mode, hold the key (Ctrl by default) and
  turn the mouse wheel. A bar of tools opens and each step highlights the next tool; release the key, or click, to
  select it. While the bar is open, pointing at a tool highlights it and clicking it selects it. Escape closes the bar. It doesn't open while you draw, transform or write. Without the key, the wheel
  changes the line width as before; the width is shown on screen unless `osd-disabled` is on.
- **Live reload**: GObject type names are new on every load, so changed code can be loaded without logging out.
- Choosing another tool while the laser pointer is on turns the laser pointer off.
- **Image tool without an image**: a click used to leave an unusable element behind, which could lock the desktop. It now
  only shows "No image found". Leaving drawing mode always releases the keyboard and the pointer, whatever fails.
- **Laser pointer**: it repainted a layer as large as the monitor all the time, which stopped the screen from being redrawn
  on large monitors. The layer now covers only the trail and is repainted when it changes. On other monitors the normal
  pointer is shown.
- `version` in `metadata.json` is 9012, so that an update from extensions.gnome.org doesn't replace the fork.

## Settings

In the settings window, page "Drawing Page", group "Mouse" (schema `org.gnome.shell.extensions.draw-on-gnome.drawing`):

| Key | Default | Meaning |
|---|---|---|
| `drawing-cursor` | `tool` | `tool`, `pencil`, `pen`, `brush`, `marker`, `highlighter`, `crayon` or `system` |
| `drawing-cursor-size` | `40` | Size in pixels, 24 to 128 |
| `tool-switch-modifier` | `ctrl` | `ctrl`, `shift`, `alt`, `ctrl-shift`, `ctrl-alt`, `shift-alt` or `disabled` |

## Tested

Smoke test in a headless GNOME Shell 50.1 with simulated mouse and keyboard. Not tested on GNOME 51, with several
monitors, with fractional scaling, or with a pen tablet.

Run the smoke test with `tests/run.sh` (needs a nested-shell test runner, path in `NESTED_TEST`). It checks that the
painting cursor is shown, that Ctrl + mouse wheel opens the tool bar and selects a tool, that pointing at a tool in the
bar highlights it and a click selects it, that the wheel alone shows the line width on screen, that a
click with the image tool and no image inserts nothing, that the screen is still redrawn
with the laser pointer on, and that the keyboard and the pointer are released when leaving
drawing mode fails. The laser pointer blocked the screen at 5120x2880 but not at the default test size of 1920x1200, where
the test checks the size of the layer instead.

## Development

After a change, load the code with `swap-code.sh draw-on-gnome@daveprowse.github.io`. The shared development loader
isn't used: it runs the code from a folder whose path doesn't contain `/gnome-shell/extensions/`, and there the
shell's `gettext()` and `pgettext()`, which this extension imports, throw "can only be called from extensions".
