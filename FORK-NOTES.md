# Fork notes

Fork of [daveprowse/Draw-On-Gnome](https://github.com/daveprowse/Draw-On-Gnome) (version 12, GNOME 50 and 51).
The changes are on the branch `painting-cursors`; `main` follows upstream.

## Changes

- **Painting cursors** (`cursor.js`, `data/cursors/`): pencil, fountain pen, paintbrush, marker, highlighter or
  crayon, with the tip in the current drawing colour. "Show the selected tool" (the default) shows a pencil for free
  drawing, a highlighter for the highlighter tool, and a small cross with the tool's icon for the other tools.
  GNOME 50 has no API for custom cursor images, so the cursor is an actor that follows the pointer while the system
  cursor is hidden.
- **System cursors work again on GNOME 50**: hand, cross, move and text cursors are set with
  `Clutter.Actor.set_cursor_type()`, which replaces the removed `display.set_cursor()`.
- **Tool switching with a key and the mouse** (`toolswitcher.js`): in drawing mode, hold the key (Ctrl by default) and
  move the mouse. A bar of tools opens; move to a tool and release the key, or click, to select it. Escape closes
  the bar. It doesn't open while you draw, transform or write, or after a shortcut such as Ctrl+E.
- **Live reload**: GObject type names are new on every load, so changed code can be loaded without logging out.
- Choosing another tool while the laser pointer is on turns the laser pointer off.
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
