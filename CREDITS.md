# Credits

Everything under `src/`, `tests/` and `tools/` was written for this project, except the user-interface files below
(picked by a recorded decision, self-hosted so the app runs offline, no build step):

| What | Version | Licence | Where | Source |
|---|---|---|---|---|
| Open Props (CSS design tokens) | 1.7.23 | MIT | `src/ui/vendor/open-props/` (licence text beside it) | https://open-props.style |
| Be Vietnam Pro (font, weights 400 and 600, latin / latin-ext / vietnamese subsets) | @fontsource/be-vietnam-pro 5.3.1 | SIL OFL 1.1 | `src/ui/vendor/be-vietnam-pro/` (`OFL.txt` beside it) | https://github.com/bettergui/BeVietnamPro |
| Lucide icons (31 icons, unchanged, in one sprite) | lucide-static 1.89.0 | ISC (portions MIT, Feather) | `src/ui/icons.js`, text in `LICENSES/Lucide-ISC.txt` | https://lucide.dev/license |

Ideas and published numbers it relies on (no code copied) are listed with their sources in `src/devices/catalog.js`
and in the project's architecture document. Projects whose *approach* informed the design (not their code):
Webots (sonar incidence rule, distance-sensor lookup tables), Open Roberta (2D kinematic simulation), Wokwi / avr8js
(pin-level virtual board, simulated-cycle clock), MakeCode (one API, two implementations), GEARS and Erebus
(robot configuration as flat JSON, part budget). GEARS is GPL-3.0: ideas only.

Planned dependency (not included yet, needs a recorded decision): avr8js (MIT) and an avr-gcc WebAssembly build
(GPL-3.0, shipped as a separate program with its source).

Licences of this project: software under MPL-2.0 (`LICENSE`), lesson material under CC BY-SA 4.0 and robot hardware
designs under CERN-OHL-W v2 (texts in `LICENSES/`). Third-party code keeps its own licence, listed here.
