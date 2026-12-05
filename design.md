# RailVista — Design System and UI Direction

**Version:** 1.0  
**Date:** 3 December 2026  
**Status:** MVP design baseline  
**Product:** RailVista (working name)

---

## 1. Design intent

RailVista should feel like a calm, premium travel instrument: precise enough to trust, visually immersive enough to make the route memorable, and simple enough to use while travelling on a phone.

The product has two visual layers:

1. **Application shell:** white by default, quiet surfaces, crisp typography, subtle borders and restrained actions.
2. **Journey map:** dark cartography, luminous but controlled route emphasis, a clear train marker and legible station labels.

The interface should not resemble a dense railway operations dashboard. Use progressive disclosure: put current position, next station, delay and freshness first; reveal analytics, terrain and nearby places when the user asks for them.

## 2. Experience principles

- Truth beats decoration. Every live datum has a source timestamp; estimates are labelled.
- A stale state is a first-class state, not a hidden technical error.
- Keep the train and route visually dominant on the map.
- Use consistent spacing, typography and alignment to make data feel dependable.
- Animate only to communicate state change or spatial movement.
- Prefer compact lists and clear separators to nested cards.
- Every map insight also has a textual equivalent.
- Design for one-handed mobile use and unreliable connectivity.

## 3. Visual foundations

### 3.1 Color tokens

| Token | Light value | Dark value | Use |
|---|---|---|---|
| `--bg` | `#FFFFFF` | `#101318` | Main application background |
| `--surface` | `#FFFFFF` | `#181D24` | Cards, panels and drawers |
| `--surface-muted` | `#F7F8FA` | `#202630` | Secondary surfaces |
| `--text-primary` | `#111827` | `#F5F7FA` | Primary text |
| `--text-secondary` | `#667085` | `#B2BAC6` | Supporting text |
| `--text-muted` | `#98A2B3` | `#8792A2` | Metadata only |
| `--border` | `#E5E7EB` | `#303844` | Dividers and outlines |
| `--accent` | `#2563EB` | `#78A6FF` | Primary action, selected state |
| `--success` | `#16845B` | `#49C18A` | On-time / completed |
| `--warning` | `#B7791F` | `#E8B45A` | Delayed / aging |
| `--danger` | `#D92D20` | `#FF8178` | Cancelled / disruption |
| `--info` | `#2875C7` | `#83B7F5` | Informational state |

Do not use status color as the only signal. Pair it with a text label and icon. Verify every token pair against WCAG 2.2 AA contrast requirements before release.

### 3.2 Map palette

The map uses a separate dark style regardless of application theme by default.

- Base land: deep slate/blue-black.
- Water: slightly lighter blue-grey, not saturated cyan.
- Secondary roads: low-contrast grey.
- Major roads: muted slate.
- Rail route remaining: subdued blue-grey dashed line.
- Rail route completed: bright accent line with a restrained outer glow.
- Train marker: high-contrast circular/locomotive glyph with white outline.
- Current station: accent ring; next station: warm highlight; origin/destination: quiet endpoint markers.

Map labels must remain readable above route glow. Avoid high-saturation neon colors across multiple layers.

### 3.3 Typography

Use Inter or a comparable highly legible sans-serif, with system fallbacks. Use tabular numerals for delay, temperature, ETA and distance.

| Role | Size / line-height | Weight |
|---|---|---|
| Page title | 24–28 / 1.2 | 600 |
| Section heading | 16–18 / 1.3 | 600 |
| Train name | 18–22 / 1.25 | 600 |
| Primary metric | 24–32 / 1.1 | 600 |
| Body | 14–16 / 1.5 | 400 |
| Supporting text | 12–13 / 1.4 | 400–500 |
| Eyebrow / metadata | 11–12 / 1.3 | 500, optional tracking |

Do not use tiny metadata for essential freshness or delay information.

### 3.4 Spacing and shape

- Base spacing unit: 4 px.
- Common spacing: 8, 12, 16, 20, 24, 32, 40 px.
- Standard control height: 40–44 px desktop; 44–48 px mobile.
- Standard card radius: 12 px.
- Large map/panel radius: 16–20 px.
- Border: 1 px neutral. Use shadows sparingly; rely on spacing and borders for hierarchy.

## 4. Layout rules

### 4.1 Dashboard

- Top navigation: 64–72 px high on desktop.
- Search field: wide and visually dominant; target max width 680 px.
- Search result row: train number/name first, route as secondary information.
- Recent and favourites: simple rows with separators, not a card grid by default.
- Empty dashboard: concise prompt and search; do not populate fake examples as if they were live.

### 4.2 Journey desktop

- Header occupies a compact horizontal band.
- Main content uses a 12-column grid.
- Map: 8 columns; status rail: 4 columns. Keep map height around 560–680 px for standard desktop view.
- Analytics and timeline follow below the map area.
- Do not allow the map to exceed the viewport without giving the user a clear fullscreen control.

### 4.3 Journey mobile

- Single-column layout.
- Train name, number and status remain in the top area.
- Map height target: 44–56 svh, with a sensible minimum and maximum.
- Map controls must avoid overlap with browser safe areas and bottom sheets.
- Next-station information is in a bottom sheet or compact surface immediately after the map.
- Metrics become a 2-column grid or horizontal scroller with clear focus and scroll affordance.
- Timeline and companion panels stack vertically.

### 4.4 Shared view

Use the same visual language but remove personal controls and navigation destinations. The share link should load directly into the journey, not a marketing landing page.

## 5. Component specifications

### 5.1 Search field

- Leading search icon.
- Placeholder: “Search train name or number”.
- Clear button appears only when text exists.
- Focus ring uses accent token.
- Dropdown width matches input; max height 420 px with internal scrolling.
- Result row contains train number, train name, origin → destination and category if available.
- Keyboard: arrows navigate, Enter selects, Escape closes, Tab moves focus predictably.
- Loading and empty states do not change the input dimensions.

### 5.2 Status badge

- Compact pill with icon + text.
- On time, delayed, early, cancelled, diverted and unavailable are distinct.
- Delay minutes are shown as plain text nearby, e.g. “12 min late”.
- Aging/stale status is separate from running status. A train can be delayed and stale at the same time.

### 5.3 Freshness indicator

- Text: “Updated 42 sec ago”.
- State: fresh / aging / stale / unavailable.
- Tooltip or accessible details show absolute source timestamp and source provenance.
- Never animate freshness to appear newer than the provider timestamp.

### 5.4 Metric card

- Label above value.
- Use tabular numerals.
- Optional supporting line for data source or approximation.
- Hide missing metrics or show an explicit “Unavailable”; never show missing data as zero.
- Use no more than 4 primary cards above the fold.

### 5.5 Journey map

- Route layers and station markers are separate MapLibre sources/layers.
- Marker position update must be route-constrained and freshness-aware.
- Follow state is visible and can be exited with manual map gestures.
- Include 2D reset, compass and fullscreen controls.
- Attribution is always visible.
- Provide a route-list fallback for browsers without WebGL.

### 5.6 Timeline row

- Station name and sequence.
- Scheduled and actual time in separate labels.
- Status text such as Upcoming, At station, Departed or Passed.
- Current/next station highlighted with both text and visual marker.
- Pass-through stops collapsed by default.

### 5.7 Weather card

- Location label: Current station / Next station / Destination.
- Forecast time is prominent.
- Temperature and condition first; humidity/wind/precipitation secondary.
- If forecast time does not align with ETA, say so explicitly.
- Use a simple icon set with text labels; do not rely on weather icons alone.

### 5.8 Nearby feature row

- Feature name, category, distance from route and source attribution.
- Use “Mapped nearby feature” wording where source data may be incomplete.
- Do not claim the train crosses a bridge/tunnel unless railway-tagged geometry supports that relationship.

### 5.9 Drawer / bottom sheet

- Station and POI details open in a drawer on desktop and bottom sheet on mobile.
- Visible close button; Escape closes on desktop; focus returns to trigger.
- Do not put critical information only in a transient tooltip.

## 6. Interaction and motion

| Interaction | Motion behavior |
|---|---|
| Search dropdown | 140 ms opacity + 4 px translate |
| Tab change | 160–180 ms fade; no content jump |
| Drawer | 200–240 ms slide/fade |
| Train marker | Smooth, short interpolation between validated updates; never continuous fake movement |
| Route glow | Low-amplitude 1.8–2.4 s pulse; static line under reduced motion |
| Metric change | 250–450 ms count transition only when value materially changes |
| Skeleton | Very subtle opacity change; static when reduced motion is enabled |

Respect `prefers-reduced-motion`. Do not flash. Stop animation when the document is hidden or the map is inactive. Motion should communicate a state transition, not serve as decoration.

## 7. Responsive and accessibility rules

- Target WCAG 2.2 AA.
- All controls have visible focus and accessible names.
- Search follows combobox semantics.
- Map controls are keyboard accessible.
- Every map fact is repeated in a readable text panel/list.
- Charts include a table equivalent.
- Completed and remaining route use different line patterns in addition to color.
- Text contrast ≥ 4.5:1 for normal text; essential UI/component contrast ≥ 3:1.
- Support 200% zoom without horizontal page scrolling or hidden actions.
- Target 44×44 px touch controls for primary mobile interactions.
- Screen-reader live announcements are throttled and limited to meaningful changes; never announce every marker animation frame.

## 8. Content and microcopy

Use short, direct labels. Avoid technical provider terms in customer-facing copy.

Preferred:
- “At Ujjain Junction”
- “Between Dewas and Maksi”
- “Next: Maksi Junction”
- “Estimated arrival 4:35 PM”
- “Updated 1 min ago”
- “Location estimated from route progress”
- “Live location unavailable. Showing the last known update.”
- “Elevation is approximate and based on terrain data.”
- “Nearby mapped attractions”

Avoid:
- “Real-time GPS” unless the exact displayed coordinate is provider-reported GPS.
- “Guaranteed arrival”.
- “The train crosses this bridge” when OSM data only indicates a nearby bridge.
- “No rivers nearby” when the query simply returned no mapped result.

## 9. Empty, loading and error states

- Dashboard empty: “Track a train” + search.
- Search no results: “No trains found. Check the name or number and try again.”
- Journey loading: preserve page structure with skeletons.
- Live unavailable: show schedule/route where possible and explain live status could not be loaded.
- Stale: retain the last valid value, visibly age it and offer refresh.
- No route geometry: show ordered station list and a low-confidence fallback only if station coordinates exist.
- No elevation: “Elevation profile is not available for this route yet.”
- No POIs: “No mapped places found in this area.”
- Map unavailable: show route summary and timeline; never leave a blank canvas.
- Share expired: explain that the link is no longer available and direct the viewer to search the train manually.

## 10. Theme behavior

Application theme preference is `light`, `dark` or `system`. Light is the default. Map theme is an independent preference and defaults to dark. All feature colors use semantic variables. Ensure map popups, attribution and controls are readable in both application themes.

## 11. Design QA checklist

- [ ] Search works with keyboard, pointer and touch.
- [ ] Status text is understandable without color.
- [ ] Source timestamp remains visible during stale states.
- [ ] Map layers remain distinguishable in grayscale and on low brightness.
- [ ] Marker movement never implies unsupported precision.
- [ ] Fullscreen map can be exited by button and Escape.
- [ ] Mobile map controls do not overlap the bottom sheet or device safe area.
- [ ] Reduced-motion mode removes nonessential animation.
- [ ] Charts have text/table equivalents.
- [ ] 200% zoom does not hide search, status or next station.
- [ ] Loading and error states preserve layout dimensions.
- [ ] Attribution is visible and legible.
- [ ] White app theme and dark map theme remain visually coherent.

---

## 12. Design handoff notes

Engineering should implement tokens as CSS custom properties and keep map style tokens separate from app tokens. Design review should be performed at 360 px, 390 px, 768 px, 1024 px, 1440 px and 1920 px widths, plus a low-end mobile browser profile. All mockups must include data states: fresh, stale, no GPS, no route geometry, disruption, offline, map failure, no weather and no POIs. Avoid designing only the ideal fully populated journey state.
