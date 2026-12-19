# Astra redesign proposal: ride first

A proposal, not yet built. The mockups are static HTML in `mockups/` (open in a browser; they use Astra's own
scenery and icon from `fitness/`). Riders, friends and figures are made up, and the scenery photo stands in for the 3D
world.

## Principles

- **One primary action per screen.** Only Ride now, Start ride and Save ride are mint; everything else is secondary.
- **Solid surfaces over glass.** Panels are opaque and legible over scenery. One accent (mint); sunset orange marks
  climbs and personal bests only.
- **Plain navigation.** A tab bar on the web and a sidebar on the Mac replace the row of header pills. Download for Mac
  and Contact support move into the account menu.
- **Say what the browser can do.** Safari and Firefox can't pair trainers over Bluetooth: say so on Home and in setup,
  not after the ride starts.

## Screens

| Web, desktop | |
| --- | --- |
| ![Home](screens/web-home.webp) | **Home:** next ride with map, distance, ascent, time at your pace and today's workout; paired devices below; this week, friends live and Grand Crossing on the right. |
| ![Ride setup](screens/web-setup.webp) | **Ride setup:** full-height map, elevation profile with labelled climbs, one side panel (ride with, workout, live device readings, trainer feel, Companion) with Start ride pinned at its foot. |
| ![Finish](screens/web-finish.webp) | **Finish:** the ride name is the title, personal bests as a badge, power with intervals and time in zone. Save in its own panel with privacy switches; FIT, ride card and Keep for later in a list; Discard is a quiet link with a confirm. |

**Web, phone:** Home with the Safari warning, setup as a bottom sheet over the map, and Finish, with the primary
action within thumb reach.

![Phone screens](screens/web-mobile-board.webp)

**Mac:** a native window with a sidebar, live device readings at its foot and ⌘R to ride; the full-screen ride view
keeps the scene clear: next turn, speed/power/gear/heart rate, the interval and nearby riders, then map, elevation and
totals along the bottom, with a hideable shortcut strip.

![Mac home](screens/mac-home.webp)
![Mac ride](screens/mac-ride.webp)

## Suggested order

Finish screen, then setup, then Home, then the Mac sidebar.

To re-render: `node render.cjs <mockups dir> web-home:1440:900 m-home:390:844:2 …` with Playwright (each mockup is
written for the size shown in its `body` rule), then `python3 board.py` for the phone board.
