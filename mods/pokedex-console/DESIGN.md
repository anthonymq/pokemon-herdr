# Pokedex coding workspace (Kanto MK-I)

## Brief
An instrument for supervising coding agents dressed in the spirit of a 1st Generation Kanto Pokedex.
The primary action is selecting the agent that needs attention. Projects,
agent identity and truthful status precede decorative device details.
OMP, OMO, Codex, Claude and other programs use Herdr's shared program and
agent model; no tool-specific filter or launcher is introduced.

## Visual system
Tactile 1996 handheld hardware materials paired with crisp modern dark-mode contrast:

| Role | Value |
|---|---|
| Chassis crimson | `#c41e3a` -> `#9c142b` (vertical gradient) |
| Work tray crimson | `#8c1126` -> `#6d0c1d` (165 deg gradient) |
| Deep seams / crevices | `#4d0815` / `#7a0e22` |
| Lacquer rim highlight | `#e8475f` |
| Titanium-ivory screen bezel | `#e6e0d0` (`#f6f2e7` top, `#ada694` shade) |
| Charcoal hardware keycaps | `#252a30` (`#3b424b` hover, `#14171b` edge) |
| Backlit sage LCD | `#d6ecb6` (`#eaf7d5` highlight, `#173026` ink) |
| Dark phosphor screen | `#0e1a15` (`#13221c` base, `#192e25` panel, `#2b4d3e` hairline) |
| Scanner dome lens | `#2cc8ff` (`#0c6ba3` sapphire bowl, `#e8fbff` glint) |
| Jewel LEDs | Red `#ff4757`, Amber `#ffc845`, Green `#4ce68a` |
| Warm silkscreen cream | `#f8f2e4` |
| Quiet UI | Geist, 11-13px |
| Instrument labels | PxPlus IBM VGA 8x16, 12-24px |
| Rhythm | 4, 6, 8, 10, 12px |

Use the installed pixel font only for short instrument labels and counters,
not long task descriptions. Keep the user's terminal font and size.
Multi-ring scanner optics, a stepped diagonal top lid, an ivory-bezeled project
screen with twin red micro-LEDs and speaker vents, charcoal hardware buttons,
and crimson hardware overlay lids evoke a Gen 1 Pokedex without fake telemetry.

## Layout
Layout: coding workspace - fixed device controls beside bounded working
regions -> native open-clamshell Pokedex shell; scroll owners: spaces list and
agent list independently; the terminal owns its own history. No scrolling
ancestor around the complete workspace.

Sidebar: 308px default, 76px compact spine (`< 115px`), slim tier (`115–219px`),
draggable to 440px. Brand visor (122px) at top, Projects (weight 1.05, min 140)
above Agents (weight 1.35, min 180), a 50px Trainer + Settings control footer at
bottom. Center: 14px cylindrical 3D barrel hinge (`pokedex-console`, role `hinge`).
Right flap: fixed cartridge tab bar (48px), recessed optical Silph OS screen
housing (`work-bezel` -> `work-screen-frame` -> `screen` stack hosting `work-body`
with terminal panes + `pokedex-files`/`pokedex-changes`, `trainer-screen`,
`collection-screen`, and `encounter-screen`), bottom crimson hardware control
deck (34px), and an auto-hiding bottom-right Kanto Field HUD (`pokedex-alerts`)
that appears only on `work-body`. Preserve `files` and `changes` stack IDs for
existing panel logic and keyboard commands.

## Components and states
- Brand visor: multi-ring cobalt/cyan scanner dome (opens command palette; pulses
  while any agent works), 3 Gen 1 jewel LEDs (blocked red, working amber, online
  green), `MK-I` stamp, live `ACTIVE`/`READY`/`ALERT`/`STANDBY` micro-pill,
  pixel-aligned 3-part stepped diagonal lid contour, and macOS traffic-light clearance.
- Spaces screen: titanium-ivory Gen 1 bezel with twin red top micro-LEDs, recessed
  dark-emerald screen, non-clipping machine header, backlit sage-LCD active row
  with cyan left laser bar, red bottom power LED, and 3 speaker vents.
- Agents deck: obsidian-emerald `KANTO DEX` cartridge bar with Pokeball icon and
  live progress meter; beveled sage-LCD monitor tiles (up to 12 idle agents stay
  as full 3-column tiles before collapsing to compact micro-cartridges) with
  Pokeball watermarks, top focus/alert accent strips, floating status jewels,
  and dark-emerald nameplates. Preserve agent ordering, subagents, pinning,
  sort/view popup, and 76px compact spine.
- Tabs & pane visor: warm-ivory optical active cartridge tabs with top cyan accent
  bar (plus active Silph OS screen indicator pill when viewing Trainer, Kanto Dex,
  or Encounter), charcoal hardware `+` / `FILES` / `CHANGES` / window buttons;
  dark-emerald pane headers with normalized `~` folders (POSIX and Windows `\`),
  mascot micro-sockets, sage-LCD program badges, animated status pills, and hover actions.
- Kanto Field HUD & Screens: bottom-right floating HUD hides completely (0x0) when
  all agents are clear and the tall grass is empty, and hides automatically when
  viewing embedded Silph OS screens; surfaces bobbing wild Pokemon radar cards and
  blocked/done agent chips on `work-body`. Trainer License (`pokedex-trainer`),
  Kanto Pokedex (`pokedex-collection`), and Wild Encounter Battle Arena
  (`pokedex-encounter`) render natively inside the right-flap Silph OS display
  with optical reticles, Gen 1 type pills, SVG streak flames, and crimson-trimmed
  Quick Scan picker (`pokedex-picker`) and arrival toast (`pokedex-toast`).
- No render timers for decorative motion; use native GPUI `.loop(...)` and `.spin(...)`.

## Verification
Run `herdr-app check` across all 11 `pokedex-*` mods and confirm `herdr-app status`
reports `"errors": []`. Inspect live captures at full width, compact 76px sidebar
rail, Files panel open, and every interactive overlay. Confirm `game.js`,
`pokemon.js`, and `server.js` remain unmodified across all mods.
