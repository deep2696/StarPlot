# StarPlot

**[Play StarPlot](https://deep2696.github.io/StarPlot/)** · [Play offline](#play-offline) · [Project map](#project-map)

Draw a ramp with an equation. Cut it short to launch a marble across a gap, then catch it with another curve. The goal is to **collect every star in a single run**. You choose the equations and how many to use.

![A player draws two tracks, adjusts their limits, and launches the marbles to collect the stars.](assets/tutorial/walkthrough.gif)

## Choose a mode

| Mode | Challenge |
| --- | --- |
| **Marble Run** | Clear 50 levels. Each launch releases 20 marbles from one point. Different marbles can collect different stars on the same run. |
| **Endless** | Play a fresh marble puzzle without unlocking campaign levels. Watch for fixed guides and striped bumpers. |
| **Star Sweep** | Skip gravity. Draw curves through a constellation of 3, 5, 7, 9, or 12 stars, then sweep the graph. |

Marble Run and Endless boards have **3–5 stars** on whole or half grid coordinates. If the stars are on both sides of the launch point, a short fixed guide splits the marbles for you. Build a track for each side, or find another way to reach them all.

## Build a track

Turn on **Coordinates** to see where the stars are. Type in an equation row to plot immediately. Press **Enter** for another row, or paste several lines at once.

Try pasting this two-piece ramp into an empty row:

```text
y = 1 - x/2 {-6 <= x <= 0}
y = (x - 2)^2 / 8 + 0.5 {0 <= x <= 5}
```

The pieces meet at `(0, 1)` with the same slope. The second piece turns upward. Change its upper bound from `5` to `4` to see how the takeoff angle changes. You can also set the bounds with **Limits** instead of typing braces.

Each row's colored dot hides or restores its track. **Launch** keeps the same board for another attempt; **Shuffle** replaces the board and starts with a blank editor.

### Equation examples

| Try | What it draws |
| --- | --- |
| `y = a sin(x) + b` | A wave with sliders for height and vertical offset |
| `y = abs(x) - 3` | A V-shaped track |
| `y = log2x` | A base-two logarithm |
| `x2 + y2 = 9` | A circle. `x2` means `x^2`, while `2x` means `2 * x`. |
| `(3 cos(t), 2 sin(t))` | A parametric ellipse |
| `r = 4 cos(3t)` | A polar rose |

Open **Math keys** for more functions and symbols. Trigonometric functions use radians.

### Controls

| Action | Keyboard, mouse, or touch |
| --- | --- |
| Launch or sweep | **Ctrl / Cmd + Enter** |
| Stop a run | **Esc** |
| Undo / redo | **Ctrl / Cmd + Z** / **Ctrl / Cmd + Shift + Z** |
| Pan | Drag, or focus the graph and use the arrow keys |
| Zoom | Wheel, pinch, or **+** / **-** on the graph |
| Fit the graph | Double-click the graph or press **0** with it focused |

## Play offline

Download and extract the entire project, then open **[index.html](index.html)** in a modern browser. Keep `assets/`, `src/`, and `styles/` beside it. There is no package installation, build step, or server to run.

Progress, settings, and drafts live in your browser. Return to the same address and browser profile to resume. The hosted game and a local copy do not share saves.

## Project map

| Location | Responsibility |
| --- | --- |
| [index.html](index.html) | Menu, board, dialogs, shared SVG symbols, and script loading order |
| [src/main.js](src/main.js) | Game modes, navigation, launches, scoring, sound, and dialogs |
| [src/progress.js](src/progress.js) | Browser saves and migration of older progress |
| [src/engine/](src/engine/) | [Equation parsing and plotting](src/engine/plotter.js), [marble physics](src/engine/physics.js), and [board generation](src/engine/levels.js) |
| [src/editor/](src/editor/) | Equation rows, bracket pairing, typesetting, limits, sliders, and edit history |
| [src/render/](src/render/) | Canvas artwork, graph controls, animation, and replay |
| [styles/](styles/) | Game layout, menu, editor, dialogs, and responsive styling |
| [assets/](assets/) | Favicon, animated walkthrough, and still preview for reduced motion |

Scripts load in order with `defer` so the same files work from disk and under the `/StarPlot/` site path. Keep asset paths relative to `index.html`. The [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch) is the root of `main`.
