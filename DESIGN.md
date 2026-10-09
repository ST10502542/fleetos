---
version: alpha
name: FleetOS - Night Yard
description: A dark, dense logistics control centre for a container-haulage dispatcher. Graphite surfaces, bone type, monochrome chrome; colour is reserved for operational state (five lifecycle statuses, Delayed, Exception). Signage-born Barlow for labels and numerals, JetBrains Mono for references, plates, containers and times. The live map is the hero.
colors:
  primary: "#E6E9E7"
  on-primary: "#0B0E10"
  background: "#0B0E10"
  foreground: "#E6E9E7"
  surface: "#13171A"
  surface-raised: "#1A1F23"
  surface-hover: "#222830"
  muted-foreground: "#9AA4AB"
  subtle: "#7D878F"
  border: "#262D33"
  border-strong: "#343C44"
  input: "#65707A"
  input-fill: "#2C3237"
  ring: "#E6E9E7"
  status-scheduled: "#A9B3BB"
  status-assigned: "#B9A8FF"
  status-in-transit: "#5CC8FF"
  status-arrived: "#33D1BF"
  status-delivered: "#86C99C"
  delayed: "#FFB547"
  exception: "#FF6F61"
  tint-scheduled: "#282D31"
  tint-assigned: "#2A2B3A"
  tint-in-transit: "#1D303A"
  tint-arrived: "#173131"
  tint-delivered: "#23302C"
  tint-delayed: "#342D20"
  tint-exception: "#342324"
  whatsapp-bubble: "#123A2D"
  whatsapp-border: "#1E5A44"
  whatsapp-meta: "#9FC7B5"
  map-background: "#0C0C0C"
typography:
  display:
    fontFamily: Barlow Condensed
    fontSize: 36px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.01em
  headline:
    fontFamily: Barlow Condensed
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0em
  title:
    fontFamily: Barlow Condensed
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0.01em
  kpi-numeral:
    fontFamily: Barlow Condensed
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1
    fontFeature: '"tnum" 1'
  label-caps:
    fontFamily: Barlow Condensed
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: 0.08em
  body:
    fontFamily: Barlow
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
  body-strong:
    fontFamily: Barlow
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.45
  body-lg:
    fontFamily: Barlow
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: Barlow
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.33
  data:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: '"tnum" 1, "zero" 1'
  data-sm:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.33
    fontFeature: '"tnum" 1'
rounded:
  none: 0px
  sm: 4px
  md: 6px
  lg: 8px
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  header: 48px
  rail: 360px
  gutter-mobile: 12px
  gutter-desktop: 16px
  row-dense: 40px
  target-min: 24px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 12px
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.foreground}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 12px
  button-ghost-hover:
    backgroundColor: "{colors.surface-hover}"
    textColor: "{colors.foreground}"
  input:
    backgroundColor: "{colors.input-fill}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: 36px
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: 16px
  popover:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 12px
  badge-scheduled:
    backgroundColor: "{colors.tint-scheduled}"
    textColor: "{colors.status-scheduled}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  badge-assigned:
    backgroundColor: "{colors.tint-assigned}"
    textColor: "{colors.status-assigned}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  badge-in-transit:
    backgroundColor: "{colors.tint-in-transit}"
    textColor: "{colors.status-in-transit}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  badge-arrived:
    backgroundColor: "{colors.tint-arrived}"
    textColor: "{colors.status-arrived}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  badge-delivered:
    backgroundColor: "{colors.tint-delivered}"
    textColor: "{colors.status-delivered}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  badge-delayed:
    backgroundColor: "{colors.tint-delayed}"
    textColor: "{colors.delayed}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  badge-exception:
    backgroundColor: "{colors.tint-exception}"
    textColor: "{colors.exception}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    height: 22px
  kpi-cell:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    typography: "{typography.kpi-numeral}"
    padding: 12px
  table-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    height: 40px
  table-row-hover:
    backgroundColor: "{colors.surface-hover}"
  reference-text:
    textColor: "{colors.foreground}"
    typography: "{typography.data}"
  marker-delivery:
    backgroundColor: "{colors.status-in-transit}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
    size: 22px
  marker-delayed:
    backgroundColor: "{colors.delayed}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
    size: 22px
  marker-exception:
    backgroundColor: "{colors.exception}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    size: 20px
  email-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 16px
  whatsapp-bubble:
    backgroundColor: "{colors.whatsapp-bubble}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 12px
  whatsapp-meta:
    backgroundColor: "{colors.whatsapp-bubble}"
    textColor: "{colors.whatsapp-meta}"
    typography: "{typography.data-sm}"
  table-header:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.label-caps}"
  timestamp-text:
    textColor: "{colors.subtle}"
    typography: "{typography.data-sm}"
  hairline:
    backgroundColor: "{colors.border}"
    height: 1px
  timeline-spine:
    backgroundColor: "{colors.border-strong}"
    width: 1px
  input-border:
    backgroundColor: "{colors.input}"
    width: 1px
  focus-ring:
    backgroundColor: "{colors.ring}"
    width: 2px
  whatsapp-bubble-border:
    backgroundColor: "{colors.whatsapp-border}"
    width: 1px
  map-canvas:
    backgroundColor: "{colors.map-background}"
    rounded: "{rounded.lg}"
---

# FleetOS - Night Yard

## Overview

FleetOS is a control centre for one dispatcher at a container haulier on the Durban port to Gauteng corridor. The dispatcher keeps it open all day and needs to answer three questions at a glance: what is moving, what is late, what is broken. The look is a port control room after dark. Graphite surfaces and bone-white type keep everything calm until a state changes, and then that state is the only colour on the screen.

Personality: precise, quiet, operational. Dense (taste VISUAL_DENSITY 8), low-variance layout (4), motion only where data actually moves (3). It should feel like a tool a logistics company paid for, not a template.

The central rule is **colour means state**. The UI chrome is monochrome: bone primary buttons, graphite panels, hairline borders. The five lifecycle colours plus Delayed amber and Exception coral are the only hues in the product. Each hue always comes with a text label and an icon, so colour is never the only cue (WCAG 1.4.1).

Tokens live in `src/styles/tokens.css`, which `src/app/globals.css` imports. That file is the only place a colour, font, radius, shadow or duration is defined. Dark theme only.

## Colors

- **Background (#0B0E10) "Night yard":** the page, and the colour behind the map. The OpenFreeMap `dark` style paints its land at #0C0C0C, so the map blends into the page.
- **Surface (#13171A) / Surface raised (#1A1F23) / Surface hover (#222830):** a three-step graphite ladder for panels, popovers and menus, and hover or selected rows. Depth comes from this ladder plus hairlines, not from shadows.
- **Foreground (#E6E9E7) "Bone":** all primary text. It doubles as the **primary action** colour (bone fill, ink text) and the **focus ring**. The product has no brand hue on purpose.
- **Muted foreground (#9AA4AB):** secondary text, labels, column headers, placeholders. 7.1:1 on surface.
- **Subtle (#7D878F):** tertiary text (timestamps in dense lists), map location markers and disabled icons. 4.9:1, so it is still text-safe.
- **Border (#262D33) / Border strong (#343C44):** hairlines between rows and panels. **Input (#65707A)** is the border of form controls and checkboxes, 3.5:1 for non-text contrast (WCAG 1.4.11).

Lifecycle, in order (cool to resolved):
- **Scheduled (#A9B3BB) "Steel":** planned, nobody committed yet. Icon `CalendarClock`.
- **Assigned (#B9A8FF) "Lilac":** driver and truck committed. Icon `UserCheck`.
- **In Transit (#5CC8FF) "Sky":** moving. The most common map marker colour. Icon `Truck`.
- **Arrived (#33D1BF) "Teal":** at the destination, unloading. Icon `MapPinCheck`.
- **Delivered (#86C99C) "Sage":** done. A deliberately soft green so finished work recedes. Icon `PackageCheck`.

Attention, which overrides the lifecycle colour wherever the two compete (map markers, row accents):
- **Delayed (#FFB547) "Amber":** late or waiting. Also used for the "Live updates paused, retrying" chip. Icon `ClockAlert`.
- **Exception (#FF6F61) "Coral":** broken or blocked. Also form validation errors and error toasts. Icons by type: Breakdown `Wrench`, Traffic incident `TrafficCone`, Customs hold `Stamp`, Failed collection `PackageX`. The generic exception icon is `TriangleAlert`.

Tints: each semantic colour has a tint (its colour at 12-14% over the surface) for badge and row backgrounds. In Tailwind, write `bg-status-in-transit/12 text-status-in-transit border-status-in-transit/30`. Every semantic colour passes 4.5:1 on its own tint (lowest is coral at 5.45).

Channels (outbox only): **WhatsApp bubble (#123A2D)** with border #1E5A44 and meta text #9FC7B5. This is a deep harbour green. It suggests a chat app without copying WhatsApp's brand green, and it stays clear of Delivered sage. Email uses the plain surface.

## Typography

Three free Google families, loaded with `next/font/google` in `src/app/layout.tsx`:
`Barlow_Condensed({ weight: ["500","600"], variable: "--font-barlow-condensed" })`, `Barlow({ weight: ["400","500","600"], variable: "--font-barlow" })`, `JetBrains_Mono({ weight: ["400","500"], variable: "--font-jetbrains-mono" })`.

- **Barlow Condensed** (display, headline, title, kpi-numeral, label-caps): page titles, panel titles, KPI numerals and short uppercase labels. Barlow comes from highway and transit signage, and the condensed width fits 10 KPIs in one strip. Tailwind: `font-heading`.
- **Barlow** (body, body-strong, body-lg, caption): everything people read. 14px is the working size for dense UI and 16px for form inputs on mobile, which prevents iOS zoom. Tailwind: `font-sans` (the default).
- **JetBrains Mono** (data, data-sm): machine identifiers and anything compared column to column. Delivery references `FOS-000123`, container numbers `MSKU1234567`, registrations `ND 123-456`, timeline times `08:32`, phone numbers. Use slashed zero and tabular figures. Tailwind: `font-mono`.

Scale: 12 / 13 / 14 / 16 / 18 / 24 / 30 / 36 px. Nothing smaller than 12px. All numbers that update live use tabular figures (`tabular-nums`), so the layout never jitters on a poll.

`label-caps` (uppercase, 0.08em tracking) is only for KPI labels, table column headers and the map legend. Never put it above section headings as an eyebrow.

## Layout

Spacing is a 4px grid using Tailwind steps 1, 2, 3, 4, 6, 8, 12. Panel padding is 16px (12px under 640px). The gap between panels is 12px on desktop and 8px on mobile. Table rows are 40px.

App shell: a 48px top bar on `background` with a bottom hairline. It holds the FleetOS wordmark (Barlow Condensed 600, 18px, plus a 10x10px bone square standing in for a container), the nav links (Dashboard, Deliveries, New delivery, Outbox), a live indicator, and "Demo Dispatcher" on the right. The active link is foreground text with a 2px bone underline on the bar's bottom edge. Inactive links are muted-foreground. Below 640px the links collapse to icon plus short label (`LayoutDashboard`, `List`, `Plus`, `Inbox`) and "Demo Dispatcher" hides. The nav never wraps to two lines.

**Dashboard (1440px)**, a cockpit rather than a hero:
1. **Lifecycle strip** (full width, one panel): five cells, Scheduled through Delivered, separated by hairlines with a small `ChevronRight` in subtle colour. Each cell has a 3px top bar in its status colour, a `label-caps` label with the status icon, and a `kpi-numeral`. Then a 12px gap and an **Attention** group: Delayed (amber) and Open exceptions (coral). Those numerals turn colour only when above 0. Zero is foreground "0". Then a **Fleet** group: Available / On delivery / Maintenance as numbers above one 4px stacked meter (bone / sky / subtle).
2. **Work area**, a grid of `minmax(0,1fr) 360px`: the map fills the left with height `calc(100dvh - 48px - strip - 24px)`, min 420px. The right rail stacks **Open exceptions** (first, because blocked beats late) and then **Delayed**. Each list scrolls inside itself.

Breakpoints: at 1024-1279px the rail narrows to 320px. At 768-1023px the map is full width at 60dvh and the two lists sit below it in two columns. Under 768px everything stacks: the strip becomes a 2-column grid of cells, Attention and Fleet sit as full-width rows, the map is 55dvh (min 320px), then the lists. The layout must work at 360px with no horizontal page scroll (`overflow-x: clip` on html and body). Wide tables may scroll inside their own `overflow-x-auto` wrapper, with the reference column sticky.

Delivery page: a header row with the reference in `display` type (Barlow Condensed 36px, tabular figures; the one place a reference is not mono, because it is the page title), then status badge, Delayed badge and lateness text. Under it sits the **lifecycle rail** (see Components). Then two columns, `minmax(0,1fr) 380px`: the left has a details panel (definition list, two columns of label/value) and the timeline; the right has the actions panel, the exceptions panel and the documents/messages links. It stacks under 1024px, with actions first.

Deliveries list: URL-driven filter links above a dense table. Row 1 is the status chips (All plus the five statuses, `aria-current` on the active one, which uses a bone fill with ink text). Under 640px the row scrolls sideways. Row 2 holds the Delayed and Exception toggle chips plus a "Clear filters" text link that shows only when a filter is set. Chips are radius sm, 36px tall, with a border-strong edge when off. Changing a filter resets to page 1. The table shows from lg up; below that, each delivery is a card. Outbox: a single centred column up to 760px wide. Email cards sit left and WhatsApp bubbles sit right, which reads like a message log.

## Elevation & Depth

Dark UIs show depth through lightness, not shadow. Order: background, then surface (panels), then surface-raised (popovers, menus, map popups, toasts), then surface-hover (hover and selected). Every panel has a 1px `border` hairline.

There is exactly one shadow token, `--shadow-overlay: 0 8px 24px -8px rgb(0 0 0 / 0.6), 0 0 0 1px var(--border-strong)`, used for popovers, map popups, select menus and toasts. Cards and panels have no shadow. No glassmorphism or backdrop blur, with one exception: the map attribution control may use `background/80`.

## Shapes

One radius scale: sm 4px (badges, chips, checkboxes, exception markers), md 6px (buttons, inputs, popovers), lg 8px (panels, email cards, chat bubbles). Only **round** things are full: delivery map pucks, status dots in the timeline, and the live indicator dot. Rectangles stay rectangles; no pill buttons.

Chat bubble: radius lg with the top-right corner at 2px, which forms the "tail" side for outgoing messages. Do not add an SVG tail.

## Components

**Status badge** (`status-badge.tsx`): inline-flex, 22px tall, 8px horizontal padding, radius sm, 6px gap. Icon 12px plus caption-weight label. Classes: `bg-status-{s}/12 text-status-{s} border border-status-{s}/30`. The label is always present (the `statusLabel` from the DTO). Delayed badge: same recipe in amber with `ClockAlert` and "Delayed". Exception badge: coral with `TriangleAlert` and "Exception". Badges never act as buttons.

**Lifecycle rail** (delivery header, and a compact form in the table status cell is optional): five equal segments, 4px tall, 2px gaps. Segments up to and including the current status fill with the current status colour; later ones use `border-strong`. Under it, at 1024px and up, the five status names appear in caption type, with the current one in foreground and the rest in subtle. It has `role="img"` and `aria-label="Status: In transit, step 3 of 5"`. This gives progress a second, non-colour reading.

**KPI cell**: no card chrome inside the strip. Cells are divided by hairlines. Numerals use `font-heading text-3xl tabular-nums`. A cell can be a link to the filtered deliveries list (`/deliveries?status=in_transit`, `?delayed=1`, `?exception=1`). If it is, its hover state is surface-hover and it has a visible focus ring.

**Buttons**: primary is bone fill with ink text (one per view: "Create delivery", "Dispatch", "Assign", "Mark delivered"). Secondary is surface-raised with a border. Ghost is used for toolbar and list actions such as "Resolve" (with coral text only when the action is destructive; Resolve is not, so it stays foreground). Height 36px, 32px inside the rail. Disabled: 50% opacity and `cursor-not-allowed`. Pending: keep the label and add a 14px `Loader2` spin before it, so the width never jumps.

**Inputs and selects**: keep shadcn base-nova as copied (`dark:bg-input/30` renders the `input-fill` #2C3237; foreground 10.6:1, placeholder muted 5.1:1), 1px `input` border, radius md, 36px tall. 16px text under 640px. Labels sit above in body-strong. The error message sits below in caption coral with a 12px `CircleAlert`; set `aria-invalid` and `aria-describedby`. The instructions counter is `data-sm`, right-aligned, and turns amber at 900 characters and coral at 1000.

**Tables** (deliveries): header with `label-caps` muted, sticky under the 48px top bar (`top-12`) wherever the table fits without its own horizontal scroll (an `overflow-x-auto` wrapper breaks viewport sticky, so drop the overflow at the breakpoint where the table fits), 40px rows, hairline separators, surface-hover on row hover. The reference cell is a mono link in foreground with an underline on hover. Container and registration are mono; the scheduled time is mono tabular. Delayed and exception badges sit in a trailing "Flags" column. Rows with an open exception get a 2px coral inset left border (`shadow-[inset_2px_0_0_var(--exception)]`), the only accent a row may carry.

**Rail lists** (open exceptions, delayed): each item is a link row with 12px padding and a hairline between rows. Exception rows: line 1 has the type icon (coral) and type label (body-strong) with the reference (data-sm, muted) pushed right; line 2 has the description (muted, single-line truncate) and the raised time. Delayed rows: the reference (mono) and customer, then the status badge with "+23 min" in amber `data` on the right. Order: exceptions newest first, delayed most overdue first.

**Timeline** (`timeline.tsx`): a vertical list with a 56px left column for the mono time (`08:32`, muted) and a 1px `border-strong` spine. Each event has a 9px dot on the spine. Lifecycle events use a filled dot in the colour of the status they enter (assigned lilac, departed and collected sky, arrived teal, delivered sage). Created is steel. Exception raised is a coral **square** dot; resolved is a hollow coral square. Notifications are a hollow subtle dot plus a 12px `Mail` or `MessageCircle` icon before the label. A `dateLabel` row is a full-width label-caps divider ("THU 9 OCT") that breaks the spine. The newest event comes last (chronological, like a log), and the list keeps a fixed order across polls.

**Outbox**: email card (surface, radius lg, padding 16px): a header grid with To (name plus mono address) and Subject (body-strong), a hairline, the body in body with `whitespace-pre-wrap`, and a footer with the mono reference link and the time. WhatsApp bubble: right-aligned, max-width 85% (420px), `whatsapp-bubble` fill with a `whatsapp-border` hairline. The top line is the recipient name and mono number in `whatsapp-meta`, then the body, then a bottom-right meta row with the time and a `CheckCheck` icon in `whatsapp-meta`. Channel filter chips: `Mail` "Email" and `MessageCircle` "WhatsApp".

**Map** (`fleet-map.tsx`):
- Style: `https://tiles.openfreemap.org/styles/dark`, used unmodified (no runtime layer edits). Container background is `--map-background`, so slow tiles never flash white. The panel is radius lg with a hairline border, and `overflow-hidden` clips the canvas.
- **Delivery marker** (`<button>` inside `<Marker>`): a 28px transparent hit area (meets the 24px target minimum) containing a 22px puck. The puck has a 2px `background`-coloured ring and an outer 1px `rgb(255 255 255 / 0.18)` hairline, so it separates from roads and other pucks. The fill depends on `state`. **normal**: the status colour (sky for In Transit with a `Truck` glyph, teal for Arrived with `MapPinCheck`). **delayed**: an amber circle with a `ClockAlert` glyph. **exception**: a coral **rotated square (diamond)**, 20px, radius sm, with a `TriangleAlert` glyph counter-rotated upright, plus a slow 2.4s outward ring pulse (disabled under reduced motion). Glyphs are 12px, stroke 2.25, in `on-primary` ink. That gives three cues per state: colour, shape and glyph. Stacking: exception above delayed above normal (z-index 3/2/1). Selected: the ring becomes 2px bone, the puck scales to 1.15, and z-index goes to 4. `aria-label` example: "FOS-000123, In transit, delayed, Kestrel Foods".
- **Location markers** (non-interactive, `aria-hidden`; locations are also listed in delivery details): port is a 12px square with a subtle fill and a 1.5px background ring; depot is a 10px hollow square with a 1.5px subtle border; site is an 8px hollow circle with a 1.5px subtle border. Port and depot codes (`DCT`, `CTY`) appear to the right in `data-sm` subtle with a 2px background-coloured text halo. Locations sit below every delivery marker.
- **Legend** (bottom-left, `label-caps`, surface/90 panel): In transit, Arrived, Delayed and Exception swatches drawn with the real marker shapes. The legend can collapse under 768px.
- **Popup**: `surface-raised`, radius md, `--shadow-overlay`, padding 12px, max-width 260px. Contents: the reference (mono, body-strong), status badge, plus the Delayed or Exception badge if one applies. Then a definition list (Customer, Driver, Vehicle with a mono reg) and a full-width secondary button "Open delivery" with `ArrowUpRight`. The tip is coloured surface-raised and the close button is 24px with a visible focus ring. The popup survives polls (spec AC-S2-8).
- **Attribution**: keep the default control, styled by tokens.css (compact, background/80, muted text, foreground links). Never hide it.
- **Tile failure overlay**: fills the map panel with a hatched `bg-hatch` backdrop (diagonal 1px border-coloured lines, the cartographic "no data" convention). In the centre: a `MapPinOff` 20px icon in subtle, "Map tiles unavailable" in title, and "Live counts and lists keep updating." in muted body. Never shown as a toast.
- Navigation control: top-right zoom buttons only, styled by tokens.css.

**Live indicator** (top bar): an 8px bone dot plus "Live" in caption, with the server `nowLabel` in mono beside it at 1024px and up. The dot pulses its opacity every 2s (static under reduced motion). On poll error it switches to an amber chip, "Live updates paused, retrying", with `role="status"`.

### States
- **Loading** (`loading.tsx`): skeletons match the real layout (lifecycle strip cells, a map block with the hatch pattern, 5 rail rows, 8 table rows) on surface-hover, with a 1.6s shimmer that becomes static under reduced motion. Never a centred spinner for a page.
- **Empty**: an `EmptyState` with a 20px icon in subtle, a title, one muted line and at most one action. Copy is fixed by the spec: "No delayed deliveries" (icon `ClockCheck`, line "Every active job is on schedule."), "No open exceptions" (`ShieldCheck`, "Nothing is blocked right now."), "No deliveries match" (`SearchX`, action "Clear filters"), "No messages" (`Inbox`). Rail empty states are compact (left-aligned, 16px padding), not centred illustrations.
- **Error**: `error.tsx` shows a panel titled "Something went wrong" with the muted line "The control centre hit an unexpected error." and a primary "Try again" button. Not found: "Delivery not found" plus a secondary link "Back to deliveries". Action conflicts and failures appear as sonner toasts on surface-raised with a coral `CircleAlert`. Success toasts use a sage `CircleCheck`.

### Motion
Durations: fast 120ms (hover, press), base 180ms (popover, menu), slow 240ms (panel changes). Easing is `cubic-bezier(0.2, 0, 0, 1)`. Map marker glide is a linear rAF lerp over the poll interval (spec), because trucks move at constant speed. Nothing else animates on a poll: counts swap in place, with no count-up animations. Allowed perpetual motion: the live dot and the exception-marker pulse only. Under `prefers-reduced-motion: reduce`, markers jump to new positions (no glide), pulses and shimmer stop, and transitions drop to 0.01ms.

## Do's and Don'ts

Do:
- Use tokens only (`bg-surface`, `text-muted-foreground`, `text-status-in-transit`, `font-mono`). Any new value goes into `src/styles/tokens.css` first.
- Pair every status colour with its label and icon. Pair every marker state with its shape and glyph.
- Use mono for every reference (except the delivery page title), container number, registration, phone number and clock time.
- Give every interactive element a visible `:focus-visible` ring: 2px `--ring` with a 2px offset. On the map, markers, popup close, legend toggle and zoom controls must all be keyboard-reachable in DOM order.
- Keep the attribution visible and the map uncontrolled. Keep popups and selection stable across polls.
- Use 24-hour SAST times (`08:32`), sentence-case copy and short operational verbs ("Assign", "Dispatch", "Mark delivered", "Resolve").
- Test at 360, 390, 768, 1024 and 1440px.

Don't:
- Don't add a brand hue, gradients, glow, neon, scanlines, glassmorphism or a purple-blue anything. The ops-HUD look is the cliche this system rejects.
- Don't use status colours for decoration, links, or anything that is not a state. Never use green for "success" UI that is not Delivered; use the sage CircleCheck toast only.
- Don't use colour alone: no bare coloured dots without labels in tables or lists.
- Don't build a centred hero, a three-card feature grid, emoji icons, Inter, Fira or Space Mono, or eyebrow labels above headings.
- Don't put shadows on panels or nest cards inside cards. Inside the strip and panels, structure comes from hairlines.
- Don't animate numbers, auto-scroll lists or reorder timeline rows on poll. Don't `router.refresh()` on a timer.
- Don't hardcode hex values, px font sizes or `rounded-full` buttons in components.
- Don't use type smaller than 12px, and don't place text below 4.5:1 (subtle #7D878F on surface is the floor).
