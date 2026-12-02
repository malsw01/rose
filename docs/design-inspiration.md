# What the screen is aiming at

The idle view is a stage. One core, a clock, and a short status line. Everything else stays off until you ask for it.

The dense board (agents, timeline, feed, rings) is the reference layout from the cyan mock, redrawn in near-black with red reserved for the core and for live status. It is a page you open, not the thing that sits on the desktop all night.

## What to borrow

- Jayse Hansen's Iron Man FUI: one reactor, hairline ticks, slow orbits. Glow is light on the core, not a shadow on every box.
- Territory / gmunk: motion has a job. Panels assemble when called and leave when dismissed. Nothing loops just to look busy.
- Open JARVIS dashboards: the left rail, the center reactor, and the side cards are a useful map for the full board. They are a poor map for the idle screen, which those dashboards fill edge to edge.

## Rules that stay

- Type has to be readable. A temperature is `18°`, a time is `3:00 AM`, a date is `Wed`. Never glue a date fragment onto a number.
- When the globe goes to a place, that globe is the core, and the pin carries the place name, local time with seconds, the zone abbreviation, and the offset from home.
- Workers that are running show a pulse on the Agents page. The pulse stops when the window is hidden, so a tray icon does not spend CPU on animation.
- Red is the core and the live state. Panels stay thin lines on black.
