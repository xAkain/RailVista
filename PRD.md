# RailVista — Product Requirements Document

**Document status:** Implementation baseline for MVP  
**Product type:** Responsive web application / consumer travel SaaS  
**Market:** Indian passenger rail journeys  
**Working product name:** RailVista (placeholder; branding validation required)  
**Primary experience:** Live train tracking on an immersive route map  
**Document owner:** Product, Design and Engineering  
**Version:** 1.0  
**Date:** 3 December 2026

---

## Executive summary

RailVista is a premium, map-first train journey companion for people travelling by Indian Railways. A user searches for a train by number or name, opens its current journey, and sees its location, running status, delay, next station, estimated station times, route progress and contextual travel information in one coherent experience.

The product combines RailRadar train telemetry and railway route data with MapTiler/MapLibre mapping, OpenWeather forecasts, OpenTopography elevation data, Turf.js geospatial calculations and OpenStreetMap features queried through Overpass. It turns those separate data sources into a normalized journey model and a polished interface rather than exposing provider-specific data directly to users.

The core value proposition is **know where the train is, what happens next, and what the journey looks like**. Tracking accuracy and freshness take priority over decorative animation. The interface should feel calm, precise and premium: a white application shell, a visually rich dark map, restrained typography, clear status language, and fluid but purposeful motion.

## Product decisions and assumptions

These decisions close gaps in the feature list so engineering can begin without blocking on discovery:

1. **India-first scope.** Rail services, station search and the initial supported train dataset are Indian. The architecture should not hard-code Indian-specific assumptions into every domain model.
2. **Web-first MVP.** Build a responsive installable web application (PWA-ready). Native iOS/Android apps are not MVP deliverables.
3. **No account required to track.** Search, live tracking, map and analytics are accessible to guests. Sign-in is required only to sync favourites and recent searches across devices. Guest preferences are kept locally.
4. **Train run identity.** A train number alone is not a journey identity. The canonical tracked entity is `(trainNumber, journeyStartDate)` because the same train number can operate on multiple dates.
5. **No invented GPS.** If RailRadar provides a live coordinate, show it with its source timestamp. If only route distance or station progress is available, project the marker onto the route and label its precision as estimated. If neither is available, show the last known station and do not animate a false live location.
6. **Freshness is visible.** Every live view displays the source update time and a freshness state. The application never implies that cached or stale data is live.
7. **Adaptive refresh.** The backend deduplicates requests across all viewers of a train run. Initial target: refresh an active run approximately every 60 seconds, subject to upstream quota, source freshness and provider contract. The UI may display a smooth visual transition between authoritative updates, but it must not create new factual positions.
8. **History begins when observed.** Arrival history and timeline analytics are based on provider-reported actuals and snapshots captured by RailVista. The UI must not imply complete historical telemetry for a run if RailVista did not observe it.
9. **Elevation is terrain context, not track engineering data.** Elevation values are sampled from terrain datasets along the route geometry. They represent approximate terrain elevation near the rail line and should not be presented as certified rail-track elevation.
10. **Nearby features are data-dependent.** Rivers, lakes, bridges, tunnels, mountains, ghats and attractions are shown only where the underlying OpenStreetMap/Overpass data contains suitable tags. Absence of a result does not mean the feature is absent in reality.
11. **White app theme, dark map theme.** The application UI defaults to white/light. The map defaults to a dark cartographic style for contrast and visual identity. A separate application dark mode is supported as a preference; it is not a substitute for the dark map styling.
12. **Commercial provider approval is a launch gate.** RailRadar, MapTiler, OpenWeather, OpenTopography and any production Overpass provider must be reviewed for commercial rights, quotas, attribution requirements and SLA fit before public monetized use.

## Product principles

- **Truth over spectacle:** freshness, source quality and uncertainty are explicit.
- **Map first, data second:** the map establishes context; compact cards explain status and next actions.
- **Progressive disclosure:** primary tracking data appears immediately; deep analytics and geographic context are available without overwhelming the first view.
- **Low-friction utility:** guest tracking works without registration.
- **Resilient by design:** partial provider failure should degrade one module, not the entire journey page.
- **Accessible motion:** animations enhance spatial understanding and respect reduced-motion preferences.

---

# 1. Product vision

## 1.1 Product overview

RailVista is a live railway journey visualization product. It presents the user's selected train as a journey entity with a current operating state, route geometry, stations, timeline, weather and nearby geographical context.

The primary page is a journey workspace composed of:

- A persistent train identity and running-status header.
- A route map with completed and remaining line segments, current train marker, station markers and a camera-follow mode.
- A journey summary showing current/next station, delay, ETA, distance and completion.
- A station timeline with scheduled and actual arrival/departure values where available.
- Expandable analytics for distance, delay, station history and elevation.
- A travel companion panel with weather at selected stations and route-based points of interest.

A user can share a read-only journey link with another person. Favourites and recent searches make repeated use faster.

## 1.2 Problem statement

Rail passengers often need to combine separate sources to understand a journey: running status, timetable, route, map, weather and information about the terrain or nearby places. This fragmentation makes it difficult to answer practical questions quickly:

- Where is the train now, and how recent is that information?
- Which station has it last passed, and which station is next?
- Is it running late, and how is the delay evolving?
- How much of the route remains?
- What weather is expected at stations ahead?
- What landscape, rivers, bridges, ghats or attractions are near the route?

RailVista consolidates these insights into a single visual experience while communicating the limitations of third-party data honestly.

## 1.3 Target audience

- Passengers travelling on intercity and long-distance trains.
- Friends and family monitoring a passenger's train.
- Frequent rail travellers who check the same services repeatedly.
- Rail enthusiasts interested in routes, terrain, station sequences and journey statistics.
- Travel planners who want weather and geographic context before or during a trip.

## 1.4 Goals

### User goals

1. Find the correct train quickly.
2. Understand the train's current state without interpreting raw railway data.
3. See the train's position and route in a legible map.
4. Estimate arrival at upcoming stations using the provider's available telemetry and timetable.
5. Understand distance and progress through the journey.
6. See relevant weather and geographic context along the route.
7. Share a simple live journey view with another person.
8. Reopen frequently used trains quickly.

### Business goals

1. Establish a differentiated, high-retention rail tracking experience.
2. Validate demand for a map-first train companion.
3. Build a reusable provider and geospatial platform that can support future paid tiers.
4. Control third-party API spend through caching, deduplication and usage observability.
5. Create a foundation for additional routes, regions and premium analytics without rewriting the core domain model.

## 1.5 Non-goals for MVP

- Ticket booking, payment, PNR lookup, seat selection or reservation management.
- Official railway authority status or guarantees of train arrival time.
- User-to-user messaging or social feed.
- Turn-by-turn road navigation to stations.
- Indoor station navigation, platform navigation or coach positioning unless separately scoped.
- Safety-critical alerts or emergency dispatch.
- Certified track elevation, engineering-grade topographic survey or authoritative flood/landslide risk analysis.
- Full historical train tracking before the product begins collecting or receives an authorized historical feed.

## 1.6 Success metrics

Metrics are measured with privacy-conscious event collection. Baselines are established during beta; targets below are initial product hypotheses, not external benchmarks.

| Metric | Definition | Initial target |
|---|---|---:|
| Search success rate | Searches resulting in a selected valid train / completed searches | ≥ 90% |
| Time to first useful result | Time from search submit to visible train identity + status | P50 ≤ 3 s; P95 ≤ 7 s |
| Live view availability | Journey page requests with a usable live state or clearly disclosed stale/unavailable state | ≥ 99% |
| Freshness compliance | Active journey updates delivered within configured target age when upstream data is available | ≥ 95% within 90 s |
| Route rendering success | Valid route pages displaying either full route or disclosed fallback | ≥ 98% |
| Journey engagement | Sessions opening a train's full journey workspace / selected trains | ≥ 55% |
| Share adoption | Journey sessions generating at least one share link | ≥ 8% |
| Return usage | Users returning within 30 days | Baseline in beta; target ≥ 25% |
| Favourite adoption | Signed-in users saving ≥ 1 train | ≥ 20% |
| Frontend performance | Core Web Vitals at 75th percentile | LCP ≤ 2.5 s; INP ≤ 200 ms; CLS ≤ 0.1 |
| Provider cost per active run-hour | Total attributable upstream cost / active tracked run-hours | Instrument from day one; set ceiling after provider pricing is confirmed |
| Data error rate | Normalization/validation failures / provider responses | < 0.5% |

---

# 2. User personas

## Persona A — The passenger

**Context:** Travelling on a long-distance train and checking progress during the journey. Often uses a phone on an inconsistent mobile connection.

**Goals:** Confirm current location, next station, delay, remaining distance and destination ETA. Check weather before arriving.

**Pain points:** Unclear timestamps, stale running status, dense timetable screens, battery/data limitations, unreliable connectivity and uncertainty about whether an ETA is current.

**Product needs:** Mobile-first status summary, one-tap refresh, visible freshness label, low-bandwidth mode, large tap targets and a map that remains useful when data is stale.

## Persona B — The family member / journey follower

**Context:** Not on the train. Wants to monitor a passenger's train and understand when it may reach a station.

**Goals:** Open a shared link, see status without creating an account, and understand whether the train is delayed.

**Pain points:** Has no train context, does not know the train's route or station sequence, and may misinterpret approximate ETAs as guarantees.

**Product needs:** Read-only share page, clear train identity, next station, delay and source update time; no access to the owner's account or personal data.

## Persona C — The frequent rail traveller

**Context:** Repeatedly uses the same routes and trains for work or family travel.

**Goals:** Search quickly, save favourite trains, view recent journeys and compare the current journey against scheduled progress.

**Pain points:** Re-entering train details, inconsistent data across tools and repetitive navigation.

**Product needs:** Autocomplete, favourites, recent searches, persistent preferences and fast page loading.

## Persona D — The rail and geography enthusiast

**Context:** Interested in routes, elevation changes, terrain, bridges, tunnels, rivers and nearby landmarks.

**Goals:** Explore the whole route and understand its geographic context.

**Pain points:** Railway status tools usually provide little spatial context; geographic datasets may be incomplete.

**Product needs:** Full route geometry, elevation profile, map layers, route summary and carefully attributed points of interest.

---

# 3. Functional requirements

## 3.1 Epic A — Train search and live tracking

### FR-TRK-01 — Search by train number or name

**Requirement:** Provide a prominent autocomplete search that accepts train number or train name. Search results must include number, name, origin, destination and train type/category when supplied by the provider.

**User story:** As a passenger, I want to search by the number or name I know so that I can open the correct train without navigating a directory.

**Interaction and flow:**
1. User focuses the global search field.
2. User enters at least 2 characters (configurable; allow 1 character for numeric IDs if provider behavior supports it).
3. Client debounces input by 250–350 ms and cancels the previous request.
4. API returns up to 10 matching trains, ordered by provider relevance/popularity.
5. Dropdown displays train number, name, source → destination and type.
6. User selects a result; application resolves active journey date and loads journey summary, live state, schedule and route.
7. Search selection is added to local recents; signed-in recents are synced asynchronously.

**Validation:** Trim whitespace; reject empty query; limit to 100 characters; allow only provider-supported characters; escape all rendered text; never treat a train name as HTML. Do not enforce a five-digit number because provider identifiers may contain non-standard characters.

**Edge cases:** No matches; multiple same-name trains; inactive/discontinued train; special-service identifier; selected train not running today; train already completed; provider search is unavailable.

**Empty state:** “Search by train name or number” with two example formats, not fabricated live result examples.

**Loading:** Input-level spinner and 3–5 skeleton result rows; preserve current text and focus.

**Errors:** Inline “Search is temporarily unavailable” with retry. Distinguish no match from provider outage and rate limit.

**Acceptance criteria:** Results are keyboard navigable; Enter selects highlighted result; Escape closes dropdown; arrow keys change selection; selection is announced to screen readers; stale response from an older query never overwrites the latest query.

### FR-TRK-02 — Resolve the active train run

**Requirement:** Identify the relevant operating run using train number plus journey start date. If provider auto-detection is ambiguous or says the train is not running, show supported date candidates or a date selector; do not silently choose an unrelated service date.

**Flow:** Resolve the active run from RailRadar live status; use provider candidate metadata when returned. The date shown to the user is in the station/train's local context (India Standard Time for MVP).

**Edge cases:** Overnight journeys, trains departing shortly after midnight, trains running across calendar days, cancellations, diversions, non-running days and special service IDs.

### FR-TRK-03 — Live train location on interactive map

**Requirement:** Display a marker on the route map using normalized location data.

**Position priority:**
1. Provider-reported train coordinate with valid timestamp and plausible route proximity.
2. Provider-reported distance along route / segment progress projected onto route geometry.
3. Provider-reported current station coordinate if the train is at a station.
4. Last known valid location, visually labelled as stale.
5. No marker if no reliable position exists; keep route and station data visible.

**Accuracy treatment:** Store `positionSource` (`provider_gps`, `provider_progress`, `station_fallback`, `last_known`) and `positionQuality` (`high`, `estimated`, `station_only`, `stale`). Do not describe a projected position as GPS.

**Edge cases:** Position outside route corridor; impossible speed; coordinate order mismatch; missing coordinate; repeated identical position; train at origin/destination; route diversion; out-of-order provider update.

**Acceptance:** Map marker has accessible textual equivalent and position timestamp; movement follows the rail line; marker never teleports across the map on a small update; a corrected position may animate along a short path only when the source timestamp is newer.

### FR-TRK-04 — Current station and next station

Display current station when the source marks the train at a station; otherwise show last passed station and next scheduled stop. Clearly distinguish `At`, `Departed`, `Approaching` and `Between stations`. Next station must be derived from provider sequence/current progress, not simply the next array element if route status indicates a different stop.

### FR-TRK-05 — Running status and delay

Display one primary status:
- **On time:** delay is zero or within a small configured tolerance (default 0–5 minutes; product copy can show exact delay).
- **Delayed:** positive delay beyond configured tolerance.
- **Early:** negative delay where supported.
- **Cancelled / partially cancelled / diverted / rescheduled:** explicit disruption state.
- **Not running / completed / unavailable:** state depends on provider status.

Always show raw delay minutes alongside the label when available. Do not infer “On time” from a missing delay value.

### FR-TRK-06 — ETA to upcoming stations

Show ETA for next station and optionally the following 2–3 halts when the provider supplies estimates or sufficient schedule/live data. Label estimates as `Estimated`. Display scheduled arrival separately from estimated arrival. If a reliable ETA cannot be calculated, show scheduled time or “ETA unavailable”; never extrapolate based solely on an arbitrary constant speed.

### FR-TRK-07 — Distance covered and remaining

Use provider total route distance and provider-reported distance-from-origin where consistent. If unavailable, calculate along-route distance using Turf.js and route geometry. Remaining distance is `max(totalDistance - distanceCovered, 0)`. Surface the source and approximate status in analytics where route mileage differs from schedule mileage.

### FR-TRK-08 — Journey progress indicator

Calculate progress percentage as `clamp(distanceCovered / totalDistance * 100, 0, 100)` only when both distances are valid and total distance is positive. Prefer provider segment progress for the current segment when computing marker placement; do not substitute segment progress for full journey progress. Round visual percentage to the nearest whole percentage while retaining raw precision internally.

### FR-TRK-09 — Last live update timestamp

Show “Updated X seconds/minutes ago” plus an absolute local timestamp in a tooltip/details area. Use provider `lastUpdatedAt`, not the server response time, as the source timestamp. Also record `fetchedAt` separately. If provider timestamp is absent, mark timestamp as unavailable rather than substituting request time.

Freshness bands: `fresh` ≤ 90 seconds; `aging` 91–180 seconds; `stale` > 180 seconds; `unavailable` if never received. Thresholds are configurable and may be revised after beta.

### FR-TRK-10 — Automatic live refresh

The browser subscribes to journey updates over Server-Sent Events (SSE) or WebSocket. Backend tracking workers poll provider once per unique active train run and share the normalized update with all viewers.

- Initial target upstream poll interval: 60 seconds, configurable per provider plan and active demand.
- Browser connection reconnects with exponential backoff and jitter.
- When the tab is backgrounded, reduce client rendering work; do not create independent upstream polling.
- When no viewer is subscribed and no active favorite-monitoring feature requires it, stop frequent polling after a grace period.
- Respect provider `429` and `Retry-After`/quota headers.
- Manual refresh may request a cache revalidation, but must not bypass budget controls or force an upstream request for every click.

### FR-TRK-11 — Share live journey link

Create a read-only opaque share token linked to the train run, not to an authenticated user's private profile. Link opens a stripped-down public journey page with train identity, status, current/next station, delay, location, last update and map.

MVP policy: share links expire after 24 hours or at journey completion + 6 hours, whichever comes first. Token must be revocable. Never include email, user ID, saved preferences or provider key in URL. Provide copy-link action and native share-sheet action where supported.

**Acceptance:** Guest recipient can view without login; page exposes only public journey information; revoked/expired token produces a clear unavailable state.

## 3.2 Epic B — Immersive journey map

### FR-MAP-01 — Full-screen interactive India map

Provide a map canvas that can expand to full screen. Initial map bounds fit the complete train route with sensible padding. Map starts at an appropriate overview zoom and remains interactive while data panels collapse.

### FR-MAP-02 — Route visualization

Render a full route `LineString` from RailRadar geometry when available. If geometry is unavailable, render a fallback line connecting known station coordinates as a dashed/low-confidence route. Clearly distinguish inferred station-to-station geometry from rail-track geometry.

Render:
- Completed section: solid, high-contrast line.
- Remaining section: muted/dashed line.
- Current section: optional subtle highlight.
- Stations: compact markers with selected/current/next/terminal states.
- Train marker: high-contrast custom symbol with direction indicator when bearing is reliable.

Use Turf.js `along` / `lineSliceAlong` to split the route into completed and remaining geometry when a reliable route distance is known.

### FR-MAP-03 — Animated train marker

Interpolate visually between two authoritative positions only when timestamps are ordered and movement is plausible. The interpolated point is a rendering aid, not an additional telemetry observation. Stop interpolation after the next expected update window and display the last update age. Respect `prefers-reduced-motion` and provide a non-animated fallback.

### FR-MAP-04 — Camera follow mode

A `Follow train` control centers the map on the current marker. Follow mode should use restrained easing and preserve user zoom level unless the marker exits the safe viewport. Any manual map pan/zoom disables follow mode and announces that the user is browsing independently. A recenter button re-enables it.

### FR-MAP-05 — Zoom, rotate and pitch controls

Support standard map gestures plus visible zoom in/out, compass reset and pitch control where the device supports it. Desktop: mouse wheel, drag and keyboard navigation; mobile: pinch, rotate and two-finger pitch. Provide a 2D reset control.

### FR-MAP-06 — Dark map theme and route glow

Use a dark MapTiler style or custom MapLibre style while retaining white/light application chrome. Route glow is a layered line effect with a static fallback; it must not reduce station-label readability or obscure the completed/remaining distinction.

### FR-MAP-07 — Smart map loading and transitions

Load map code and style only when the journey workspace is opened. Show a static route skeleton or route summary while the map engine initializes. Keep map container dimensions stable to prevent layout shift. Handle WebGL unavailable, style fetch failure, tile errors and low-memory mobile devices. Provide a lightweight route list fallback.

### FR-MAP-08 — Map interaction details

Station tap opens a compact station popup/drawer with station name/code, scheduled time, actual time and status when available. POI tap opens category, name, distance from route and attribution. Map controls have accessible labels and minimum touch target sizing.

## 3.3 Epic C — Journey analytics

### FR-ANL-01 — Journey completion percentage

Display completion percentage, distance covered and remaining distance. Show `Calculating progress` until both the total and current progress measures are available. Never show `0%` simply because data is missing.

### FR-ANL-02 — Live delay analysis

Show current delay and a trend graph only after enough snapshots exist. Store provider-reported delay snapshots with observation time. Trend categories: improving, stable, worsening; require a minimum of three time-ordered samples and a configurable difference threshold. If insufficient data, show the current delay without a trend label.

### FR-ANL-03 — Distance analytics

Show total scheduled/provider route distance, covered and remaining. Explain if the route geometry's measured length differs materially from provider mileage. Use a consistent source within a given journey session; don't mix provider mileage and geodesic route distance without a source label.

### FR-ANL-04 — Elevation profile

Sample route geometry at a configurable interval (initial target 2–5 km, tuned against data volume) and request terrain elevations in bounded batches from OpenTopography. Store profile samples with dataset, resolution, source and sample timestamp. Chart distance (km) against approximate elevation (m).

Derived values: highest elevation reached by the train based on current route progress; route maximum elevation; elevation change. If the train location is estimated, label the reached elevation as approximate. Do not infer mountain passes or rail grades solely from a coarse DEM.

### FR-ANL-05 — Travel timeline

Display origin, current/last station, upcoming stations and destination. Each station timeline item can show scheduled and actual arrival/departure, delay, platform when available, and event provenance (`observed`, `estimated`, `scheduled`). Non-halting pass-through points are collapsed by default and can be expanded.

### FR-ANL-06 — Station arrival history

Use provider-reported actual arrival/departure or RailVista-observed transitions. Persist a station event when the normalized state changes to `arrived`/`departed`, with source timestamp and event confidence. Deduplicate repeated events. If RailVista began observing after a station was passed, show provider-supplied actuals if present; otherwise label history as incomplete.

### FR-ANL-07 — Journey statistics dashboard

Cards: distance completed, remaining distance, percentage complete, current delay, average speed (only if provider supplies or a valid calculation period is available), next station ETA and highest elevation reached. Cards are responsive and hide unsupported metrics rather than displaying zero.

### FR-ANL-08 — Route summary

Generate a deterministic summary from data: origin, destination, total distance, total halt count, estimated journey duration, current status and major route segments. The MVP must not use generative text to invent local landmarks or facts.

### FR-ANL-09 — Analytics freshness

Display the last update timestamp for all live-dependent metrics. Historical or static values (elevation, route length, station coordinates) should show source information separately from live telemetry.

## 3.4 Epic D — Smart travel companion

### FR-CMP-01 — Current station weather

Fetch OpenWeather current conditions for the current station coordinate when available. If train is between stations, show weather at the nearest upcoming station and label it accordingly; do not call it “current station weather.” Display temperature, condition, humidity, wind speed/direction and precipitation probability/amount when provided.

### FR-CMP-02 — Next station forecast

Retrieve forecast timeline for next station coordinate around the scheduled/estimated arrival time. Select the nearest forecast window and display forecast timestamp. If the ETA is outside forecast horizon, display the nearest available forecast with its actual forecast time or “Forecast unavailable for arrival time.”

### FR-CMP-03 — Destination weather

Show current conditions and forecast near destination. Clearly state the forecast time. Do not imply present conditions predict weather at arrival several hours later.

### FR-CMP-04 — Rain forecast along route

Sample upcoming route at station points or fixed-distance intervals (initial target 30–50 km; adapt to provider quota). Use ETA estimates to align route sample with forecast time where possible. Show a simple route strip with rain probability / precipitation status. If ETA is unknown, show weather by geographic point with no time-specific claim.

### FR-CMP-05 — Nearby rivers and lakes

Query Overpass for relevant OSM objects near the train route: `waterway=river`, `natural=water`, `water=lake`, `water=reservoir` and other carefully scoped tags. Display only features within a configurable corridor (default 3 km from track) and rank by proximity to route/current position. Avoid rendering every water feature at India scale; use zoom- and viewport-aware loading.

### FR-CMP-06 — Mountains and ghats

Use OSM natural/landform tags and curated region labels where available. “Ghat” is a regional geographic term and should not be inferred from a generic elevation spike. Display known tagged/curated features only, with confidence and data-source attribution.

### FR-CMP-07 — Bridges and tunnels

Use OSM `bridge=*` and `tunnel=*` railway or nearby infrastructure tags. Prefer rail-related features; do not present road bridges as train bridges. If OSM lacks a rail-specific classification, label as “nearby mapped bridge/tunnel” rather than claiming the train crosses it.

### FR-CMP-08 — Monuments and tourist attractions

Query OSM `historic=*`, `tourism=attraction`, `tourism=museum`, `tourism=viewpoint` and relevant categories. Rank by route distance and visible map region. Display a small number of curated/high-relevance items; avoid clutter. Provide OSM attribution and a disclaimer that mapping completeness varies.

### FR-CMP-09 — Nearby cities and districts

Use station city metadata and reverse geocoding/geographic boundary data where available. Do not infer district/city based only on proximity if boundary data is absent. Display “near [city]” only when an underlying source supports it.

### FR-CMP-10 — Companion data controls

User can toggle Weather, Water, Terrain, Infrastructure and Attractions layers. Default layers: weather summary on the journey detail panel; POI layers off until user opens the companion/map layer selector. Persist preference locally.

### Weather/POI failure behavior

Weather, elevation and POI services are non-critical modules. Failure must not break train tracking. Each module has its own retry and status; partial results are acceptable. Use cached values with a visible “updated at” label. No data is a neutral empty state, not an error.

## 3.5 Epic E — Premium user experience and preferences

### FR-UX-01 — White application theme

Default app surface is white/off-white with dark typography, restrained borders and clear status colors. The map remains dark by default. Avoid heavy gradients, decorative cards and visual noise.

### FR-UX-02 — Responsive mobile experience

Mobile layout prioritizes train identity, status, next station and a map occupying most of the first viewport. Details appear in bottom sheets or collapsible sections. No horizontal page scrolling. Use safe-area insets and respect browser viewport changes.

### FR-UX-03 — Micro-animations and counters

Use short, purposeful transitions (typically 120–240 ms). Counters animate only on meaningful value changes; do not count up continuously on refresh. Disable or simplify animations under reduced motion, low-power mode or constrained devices.

### FR-UX-04 — Skeleton loading states

Use skeletons for stable content regions: header, status cards, timeline and map container. Avoid skeleton shimmer that creates excessive movement. Keep dimensions stable to minimize layout shift.

### FR-UX-05 — Smooth page transitions

Use subtle crossfade/opacity and transform transitions for page navigation. Avoid blocking interaction while animation completes. Browser back/forward restores scroll and search state appropriately.

### FR-UX-06 — Recent searches

Persist last 10 distinct train searches locally for guests; sync to account for signed-in users. Each record stores train number, display name, journey date and last-opened timestamp. Deduplicate by train number and journey date. Provide clear-all and individual remove actions.

### FR-UX-07 — Favourite trains

Allow users to favourite a train from search result and journey header. Guests store up to 10 favourites locally; signed-in users can sync a larger plan-defined number. A favourite is a train identity, not an always-on background alert in MVP. Reopen a favourite and resolve the current operating run.

### FR-UX-08 — Clean dashboard

Dashboard contains search, recent trains and favourites. If no data exists, show a focused search prompt and a concise explanation of the product. Do not show fake demo trains or fake live statuses.

### FR-UX-09 — App dark mode

Optional application-level dark mode: `light`, `dark`, `system`. Store preference locally and in profile when authenticated. Map style remains a separately configurable map theme; default map stays dark in both app modes unless user explicitly changes it.

### FR-UX-10 — Accessibility and feedback

Every control has an accessible name, focus treatment and keyboard behavior. Toasts are reserved for transient confirmations; persistent service failures use inline banners. Color is never the only way to communicate train status.

## 3.6 Cross-cutting states and rules

| State | Expected behavior |
|---|---|
| Initial load | Render app shell immediately; load search and critical journey identity; lazy-load map and secondary analytics. |
| Loading live telemetry | Keep route/schedule visible; show status skeleton and loading label. |
| Live but stale | Keep last valid values, add stale badge and source timestamp, offer refresh. |
| No GPS, station known | Show station marker and “Location based on station data.” |
| No live data | Show schedule/route if available and explain live tracking is unavailable. |
| No route geometry | Show station sequence and optional dashed station-to-station fallback. |
| Provider quota exhausted | Serve cache if permitted; show update age; stop aggressive retries; log quota event. |
| Provider auth/config error | Show service unavailable; alert operations; never expose provider credentials or raw stack traces. |
| Train not operating | Show non-running state and date guidance; don't show empty running dashboard. |
| Completed journey | Freeze last valid position, show journey completed, stop active polling after a short retention window. |
| Diverted/cancelled | Show prominent disruption banner; route mismatch is not silently rendered as normal progress. |
| Offline | Serve cached journey, schedule, route and saved preferences; mark live data stale/offline. |
| Unsupported browser/WebGL | Render route list and status; hide 3D controls and explain map limitations. |

---

# 4. Information architecture

## 4.1 Application structure

```text
RailVista
├── Home / Dashboard
│   ├── Global train search
│   ├── Recent searches
│   └── Favourite trains
├── Journey workspace /train/:trainNumber/:journeyDate
│   ├── Overview
│   ├── Live map
│   ├── Stations & timeline
│   ├── Analytics
│   │   ├── Progress & distance
│   │   ├── Delay trend
│   │   └── Elevation profile
│   └── Travel companion
│       ├── Weather
│       └── Nearby places / map layers
├── Shared journey /share/:shareToken
│   └── Read-only journey workspace
├── Account (optional)
│   ├── Sign in / sign up
│   ├── Preferences
│   └── Saved trains
└── Settings
    ├── Theme
    ├── Units / locale
    ├── Map behavior
    └── Privacy / account controls
```

## 4.2 Primary navigation

- **Logo / Home:** returns to dashboard.
- **Search:** globally available in header/command area.
- **Favourites:** dashboard section or compact navigation destination.
- **Recent:** dashboard section.
- **Settings/profile:** theme, preferences and account.

On mobile, use a compact top bar and contextual bottom sheet. Do not introduce a five-item bottom navigation for a product with one dominant journey workflow.

## 4.3 URL strategy

- `/` — dashboard.
- `/train/:number/:date` — canonical journey page.
- `/share/:token` — read-only public share view.
- `/settings` — user preferences.
- `/auth/:provider/callback` — authentication callback if account sign-in is enabled.

All identifiers are URL-encoded. Journey date uses `YYYY-MM-DD` train origin date. Share tokens are opaque, high-entropy values; no PII is embedded in them.

## 4.4 Layout hierarchy

Desktop journey workspace:
1. Global top navigation/search.
2. Journey header: train name/number, source → destination, running status, updated time, share/favourite actions.
3. Main content: map (primary, approximately 65–70% width) + status/next stop panel (30–35%).
4. Below map: journey progress and key metric cards.
5. Secondary tabs/sections: Timeline, Analytics, Travel companion.

Mobile journey workspace:
1. Compact header with train identity and status.
2. Map with responsive height and overlay controls.
3. Bottom sheet containing next station, ETA, delay and freshness.
4. Horizontal metric scroller or 2-column metric grid.
5. Timeline, analytics and travel companion as stacked sections.

---

# 5. UI/UX specification

## 5.1 Visual direction

**Design keywords:** calm, precise, map-centric, editorial, premium, understated.

**Reference qualities:** Apple Maps spatial clarity; Linear information hierarchy; Stripe's crisp data presentation; Arc's restrained interaction; Notion's legible content structure. Do not copy any brand's proprietary UI.

### Design tokens (initial)

| Token | Value / guidance |
|---|---|
| App background | `#FFFFFF` |
| Subtle surface | `#F7F8FA` |
| Elevated surface | `#FFFFFF` with a light neutral shadow |
| Primary text | `#111827` |
| Secondary text | `#667085` |
| Muted text | `#98A2B3` |
| Border | `#E5E7EB` |
| Primary action | `#2563EB` (or brand-approved equivalent) |
| Success/on-time | `#16845B` |
| Warning/delayed | `#B7791F` |
| Critical/disruption | `#D92D20` |
| Map background | Deep charcoal/navy style from MapTiler/custom style |
| Radius | 10–14 px standard; 18–22 px large panels |
| Spacing | 4 px base scale; common gaps 8/12/16/24/32 px |
| Typography | Inter/system sans or licensed product font; tabular numerals for metrics |

Use status color with icon/text label. Keep contrast at WCAG AA minimum. The white theme is the default; dark mode maps tokens through semantic variables rather than overriding arbitrary CSS values.

## 5.2 Dashboard screen

**Purpose:** get a user to a train in one interaction.

**Desktop layout:**
- Top bar: logo left, centered or wide search, settings/profile right.
- Welcome line: one concise prompt, no marketing hero that pushes search below the fold.
- Search field: train number/name placeholder, leading search icon, clear action, keyboard hint.
- Suggestions dropdown: up to 10 train options with number emphasis and route subtitle.
- Recent searches: compact list rows with train name, route, last opened date and remove action.
- Favourites: compact cards/rows with pin/favourite icon and current run resolution on selection.

**Mobile layout:** search near top, full-width; favourites and recents become stacked lists. Use no nested cards for each row; group with separators. The search field is at least 48 px high.

**Empty state:** neutral illustration/icon optional, title “Track a train”, helper text “Search by train number or name to see its live journey.” No fabricated sample trains.

**Interactions:** Search focus opens recent searches if query is empty. Selecting a favourite resolves today's run. The user can clear a single recent item or clear all after confirmation.

## 5.3 Journey workspace screen

### Header

- Train number and train name.
- Origin → destination with station labels.
- Status pill with icon and explicit delay text.
- Last updated relative label, with absolute timestamp in accessible details.
- Favourite toggle and share action.
- More menu: copy train number, refresh, report data issue (optional MVP+).

On mobile, compress route labels and move share/favourite into an overflow menu if space is constrained. Keep status and freshness visible.

### Live map canvas

- Dark map style with road/terrain labels subdued relative to rail route.
- Full route rendered in two distinguishable line styles.
- Current train marker is the strongest map object; direction arrow appears only with reliable bearing.
- Current station, next station, origin and destination have distinct but restrained marker treatments.
- Floating controls: zoom, compass reset, follow train, fullscreen, map layers.
- Bottom-left map attribution is persistent and readable.
- A map legend is available in a compact expandable affordance.

**Map modes:** overview, follow train, full-screen. Follow mode never prevents user from manually exploring. Full-screen map preserves the current camera and can be exited with a visible control and Escape key.

### Journey status panel

Primary information order:
1. `At [station]` or `Between [last station] and [next station]`.
2. Next station name and estimated/scheduled arrival time.
3. Delay value with on-time/early/delayed state.
4. Updated timestamp.
5. Compact progress bar with percentage and distance.

Use two or three cards maximum above the fold. Avoid duplicating all values in both cards and map popups.

### Progress and metrics

- Large but restrained percentage label.
- Horizontal progress rail.
- Covered / total / remaining distance.
- Speed only when a valid provider reading exists.
- Delay trend only when sufficient snapshots exist.

### Station timeline

Vertical timeline on desktop; compact list on mobile. Each row shows station, scheduled arrival/departure, actual time and state. Current/next station is highlighted. Pass-through points are collapsed behind “Show all route points.” Use local train timezone in display and preserve source timestamps.

### Analytics section

Tabs or segmented navigation: `Overview`, `Timeline`, `Elevation`, `Delay`. The selected section should be deep-linkable via URL hash or query parameter if feasible.

- Delay chart: time vs delay minutes; show point tooltips with observed time.
- Elevation chart: distance vs elevation; clearly label terrain estimate and dataset.
- Distance summary: progress and route metrics.
- Missing-data empty state explains what is needed, e.g. “Elevation profile is not available for this route yet.”

Charts must have a table/list equivalent for screen readers and users who cannot interpret charts.

### Travel companion section

- Weather cards for current/next/destination positions.
- Route rain strip where forecast data supports it.
- Nearby feature chips or compact list: water, terrain, bridges/tunnels, attractions, nearby cities.
- Layer toggles control map display; list remains usable without map.
- Each result has category icon, name, route distance and data-source label.

## 5.4 Shared journey screen

A lightweight version of the journey workspace. Show train identity, status, next station, delay, freshness and map. Hide personal dashboard, favourites and account data. Provide “Open RailVista” branding/footer and explicit expired/revoked-link state. Include “Data may be delayed and is not an official railway service” notice.

## 5.5 Settings screen

Sections:
- Appearance: light/dark/system.
- Map: dark map default, follow behavior, motion preference.
- Units: km, °C default for India; allow unit selection if broader deployment is planned.
- Language: initially English, with architecture ready for provider-supported station-name localization.
- Account: sign in/out, saved items sync, delete account/data.
- About/data: data providers, attribution and reliability disclaimer.

## 5.6 Component behavior

- **Buttons:** primary action solid; secondary action neutral outline/ghost; destructive action explicit and confirmed.
- **Search:** combobox semantics; clear control; autocomplete rows; no result selected solely on pointer hover.
- **Filters/layers:** labeled toggles, not icon-only without tooltip/accessible name.
- **Modals:** use for destructive confirmation, authentication and date disambiguation only. Do not use modal for normal station details.
- **Drawers/bottom sheets:** station and POI details; swipe-to-dismiss on mobile with visible close button.
- **Tables/lists:** timeline rows maintain consistent column alignment; on mobile convert to cards/stacked rows.
- **Charts:** lightweight, responsive, keyboard-readable, with exact data in accessible table.
- **Map:** controls and attribution must remain visible across fullscreen/responsive modes.
- **Toasts:** success confirmation for copied share link or saved favourite; avoid using toast as the only error mechanism.

## 5.7 Responsive breakpoints

Suggested CSS breakpoints (validate during design QA):
- Small mobile: `< 360 px`.
- Mobile: `360–767 px`.
- Tablet: `768–1023 px`.
- Desktop: `1024–1439 px`.
- Wide desktop: `≥ 1440 px`.

At mobile widths, hide secondary chart panels behind accordions and make the map + next-stop summary primary. At tablet widths use a single column with side drawers. At desktop use a two-column map/status layout.

## 5.8 Animation specification

| Interaction | Motion | Duration | Reduced-motion behavior |
|---|---|---:|---|
| Search dropdown | Fade + 4 px translate | 140 ms | Instant |
| Panel transition | Opacity + 8 px translate | 180 ms | Instant |
| Train marker update | Short route-constrained interpolation | 400–900 ms, based on update interval | Direct position update |
| Route glow | Low-amplitude opacity pulse | 1.8–2.4 s loop | Static highlighted line |
| Counter update | Short numeric interpolation | 250–450 ms | Immediate value change |
| Bottom sheet | Transform from bottom | 220 ms | Instant |
| Skeleton | Subtle opacity pulse | 1.2 s | Static skeleton |

No flashing, parallax that impairs reading, or indefinite high-intensity animation. Motion must never conceal a stale timestamp or disruption state.

## 5.9 Dark mode behavior

Dark mode applies to app chrome and content surfaces only. Map theme is separately selected. A dark map in a light app is the expected default visual signature. Status colors must be retuned for contrast on each surface. Never hard-code text/background colors inside feature components; use semantic design tokens.

---

# 6. Technical architecture

## 6.1 Recommended stack

A TypeScript monorepo with a responsive web client and a modular backend:

| Layer | Recommendation | Responsibility |
|---|---|---|
| Web | Next.js App Router + React + TypeScript | Pages, SSR shell, client journey workspace, responsive UI |
| Styling | CSS variables + Tailwind or CSS Modules | Design tokens, responsive layout, theme |
| Map | MapLibre GL JS with MapTiler style/tiles | Interactive maps, GeoJSON layers, camera controls |
| Geospatial | Turf.js modular packages | Along-route calculations, distance, buffering, route slicing |
| Charts | Recharts or Visx (choose one) | Delay and elevation visualization |
| API | NestJS or Fastify modular monolith | REST endpoints, provider orchestration, auth, SSE |
| Database | PostgreSQL + PostGIS | Users, preferences, route/POI geospatial cache, events |
| Cache/queue | Redis + BullMQ | Provider response cache, poll scheduling, job queue, rate coordination |
| Realtime | Server-Sent Events (MVP), WebSocket only if bidirectional needs arise | Push normalized journey updates to browsers |
| ORM | Prisma or Drizzle (choose one) | Typed database access and migrations |
| Observability | OpenTelemetry + structured logs + metrics | Traces, dashboards, alerts |
| Deployment | Containerized services on a managed cloud platform | Web, API, workers, managed Postgres/Redis |

Use stable versions pinned by lockfile at project bootstrap. Verify browser support and provider SDK compatibility before upgrading map dependencies.

## 6.2 Logical architecture

```text
Browser / PWA
  ├── Next.js pages and components
  ├── Journey client store
  ├── MapLibre renderer + Turf calculations for presentation
  └── REST + SSE client
          │
          ▼
API Gateway / Backend (modular monolith)
  ├── Search module
  ├── Journey module
  ├── Tracking subscription module
  ├── Analytics module
  ├── Weather module
  ├── Geo-context module
  ├── Preferences / favourites / recents module
  ├── Share-link module
  └── Auth / rate limit / audit module
          │
          ├── Redis cache + pub/sub + BullMQ
          ├── PostgreSQL + PostGIS
          └── Provider adapters
                ├── RailRadar adapter
                ├── MapTiler configuration (client map tiles)
                ├── OpenWeather adapter
                ├── OpenTopography adapter
                └── Overpass / OSM adapter

Background workers
  ├── Active train poller (deduplicated by run)
  ├── Route/elevation enrichment
  ├── Weather refresh
  ├── POI refresh
  └── Retention / cleanup
```

## 6.3 Backend module boundaries

- **TrainSearchModule:** input validation, provider search, result normalization and short cache.
- **JourneyModule:** canonical run identity; aggregate schedule, route and live snapshot.
- **TrackingModule:** viewer subscriptions, active-run registry, upstream polling, freshness calculation and event publishing.
- **RouteModule:** GeoJSON validation, route normalization, distance projection and route cache.
- **AnalyticsModule:** journey progress, delay snapshots, station events, elevation profile and route summary.
- **WeatherModule:** coordinate selection, forecast time selection, cache and provider normalization.
- **GeoContextModule:** Overpass query construction, result normalization, deduplication and spatial ranking.
- **UserModule:** guest-local preference contract, signed-in user profile, favourites and recents.
- **ShareModule:** token generation, expiry, revocation and read-only authorization.
- **ProviderModule:** adapter interfaces, credentials, quotas, retry policies, circuit breakers and provider health.

Keep this as a modular monolith for MVP. Separate worker deployment from API runtime so scheduled polling and enrichment do not consume request-serving capacity. Extract services only when throughput or team ownership justifies it.

## 6.4 Frontend architecture

- Server-render the dashboard shell and route metadata where it improves initial load; keep live map and realtime interaction client-side.
- Lazy-load MapLibre and chart bundles.
- Keep normalized API types in a shared package.
- Separate server state (journey, live snapshot, weather) from UI state (map camera, open drawer, selected tab, layer toggles).
- Use TanStack Query or equivalent for request caching, invalidation and retry control. Use a small UI store (Zustand or React context) only for cross-component transient state.
- SSE updates update the query cache; avoid maintaining a second competing copy of the same journey state.
- Use URL state for selected train/date/tab when shareable or reload-safe.

## 6.5 State management

| State | Owner | Persistence |
|---|---|---|
| Search query/dropdown | Search component | None |
| Selected train/date | URL/router | URL |
| Journey snapshot | Query cache | Memory; server cache is authoritative |
| SSE connection status | Tracking hook | Memory |
| Map camera/follow mode | Map controller | Session memory; optionally local preference |
| Selected analytics tab | URL hash/query | URL |
| Map layers | Preferences store | Local storage/profile |
| Recent searches | User module | Local storage for guest; DB for signed-in |
| Favourites | User module | Local storage for guest; DB for signed-in |
| Theme/units | Preferences store | Local storage/profile |

## 6.6 Service and provider layers

Every provider adapter implements a normalized service contract. Feature modules must not call vendor SDKs or provider URLs directly.

Example contracts:

```ts
interface TrainProvider {
  searchTrains(query: string, options?: { limit?: number; language?: string }): Promise<TrainSearchResult[]>;
  getLiveRun(trainNumber: string, journeyDate?: string): Promise<ProviderLiveRun>;
  getSchedule(trainNumber: string): Promise<ProviderSchedule>;
  getRouteGeometry(trainNumber: string): Promise<ProviderRoute>;
}

interface WeatherProvider {
  getCurrent(coordinate: Coordinate): Promise<NormalizedWeather>;
  getForecast(coordinate: Coordinate, timeRange: TimeRange): Promise<NormalizedForecast>;
}

interface ElevationProvider {
  getElevations(points: Coordinate[], dataset: string): Promise<ElevationSample[]>;
}

interface GeoFeatureProvider {
  queryFeatures(request: GeoFeatureQuery): Promise<GeoFeature[]>;
}
```

Provider adapter responsibilities: map credentials, request parameters, response schemas, provider-specific status codes, usage headers, timeout, retries, tracing and response normalization. Domain modules receive only normalized DTOs.

## 6.7 Folder structure

```text
railvista/
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── page.tsx
│   │   │   ├── train/[number]/[date]/page.tsx
│   │   │   ├── share/[token]/page.tsx
│   │   │   └── settings/page.tsx
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   ├── search/
│   │   │   ├── journey/
│   │   │   ├── map/
│   │   │   ├── analytics/
│   │   │   ├── companion/
│   │   │   └── primitives/
│   │   ├── hooks/
│   │   ├── stores/
│   │   ├── styles/
│   │   └── public/
│   └── api/
│       ├── src/modules/
│       │   ├── search/
│       │   ├── journey/
│       │   ├── tracking/
│       │   ├── route/
│       │   ├── analytics/
│       │   ├── weather/
│       │   ├── geo-context/
│       │   ├── users/
│       │   ├── shares/
│       │   └── providers/
│       └── test/
├── packages/
│   ├── contracts/       # shared DTOs and schemas
│   ├── domain/           # pure calculations and domain types
│   ├── ui/               # design system components
│   ├── geo/              # Turf helpers, route utilities
│   ├── config/           # lint, TS, formatting config
│   └── observability/
├── infra/
│   ├── docker/
│   ├── migrations/
│   └── deployment/
├── docs/
│   ├── design.md
│   ├── provider-integrations.md
│   └── runbooks/
└── pnpm-workspace.yaml
```

## 6.8 Reusable hooks and utilities

**Hooks:**
- `useTrainSearch()` — debounced autocomplete, cancellation and keyboard state.
- `useJourney(trainNumber, journeyDate)` — initial journey data and query lifecycle.
- `useLiveJourney(journeyId)` — SSE subscription, reconnect state and cache updates.
- `useJourneyFreshness(updatedAt)` — freshness band and relative timestamp.
- `useMapController()` — camera, follow, fullscreen and reduced-motion behavior.
- `useRouteLayers(route, progress)` — derived completed/remaining GeoJSON.
- `useWeatherAtStops(stops, etaMap)` — weather queries with batching/cache.
- `usePreferences()` — theme, map layers, units and motion preference.
- `useFavourites()` / `useRecentSearches()` — guest/account persistence abstraction.
- `useShareJourney()` — link creation, copy and revoke.

**Pure utilities:**
- `normalizeTrainNumber()` — whitespace/canonicalization without stripping valid provider characters.
- `resolveJourneyDate()` — timezone-safe service-day resolution.
- `formatStationTime()` — station-local date/time display.
- `calculateProgress()` — clamped, validated percentage.
- `calculateRemainingDistance()` — non-negative distance with data source.
- `projectDistanceToRoute()` — route point from along-route distance.
- `splitRouteAtProgress()` — Turf-based completed/remaining route split.
- `validateCoordinate()` — lat/lng bounds and finite-number checks.
- `validateRouteFeature()` — GeoJSON schema and coordinate sanity.
- `classifyFreshness()` — freshness category.
- `deriveDelayTrend()` — sample threshold and smoothing logic.
- `selectForecastForArrival()` — nearest valid forecast time.
- `buildOverpassQuery()` — allowlisted tags and bounded spatial query.
- `sanitizeProviderText()` — safe string normalization.

## 6.9 Data flow: initial journey load

1. Browser navigates to `/train/:number/:date`.
2. API validates train identifier/date and resolves canonical journey ID.
3. API loads cached normalized train metadata, schedule, route and most recent live snapshot.
4. On cache miss, API calls RailRadar adapter for live status and schedule; route is requested separately or loaded from a route cache.
5. Responses are schema-validated and normalized; invalid provider data is rejected or partially accepted with warnings.
6. API returns `JourneyView` with independent module states (`live`, `schedule`, `route`, `weather`, `elevation`, `pois`).
7. Browser renders status and static route immediately; MapLibre loads asynchronously.
8. Browser opens SSE subscription; tracking worker schedules/deduplicates active-run polling.
9. Secondary modules load lazily after the first view or when their section becomes visible.

## 6.10 Realtime data flow

- A Redis key identifies each active run: `tracking:active:{trainNumber}:{journeyDate}`.
- Multiple viewers increment a subscriber reference count; the backend polls once per run.
- Worker checks provider quota budget before polling.
- Normalized updates are stored as current snapshot and append-only journey samples (within retention policy).
- Redis pub/sub or stream broadcasts an update event to API instances.
- SSE endpoint fans out update to subscribed clients.
- Polling slows/stops when journey completes, becomes inactive or has no subscribers after grace period.
- A single provider failure does not delete last-known snapshot; it updates health/freshness state and triggers backoff.

---

# 7. API design

## 7.1 API conventions

- Base path: `/api/v1`.
- JSON request/response; UTF-8.
- Dates in ISO `YYYY-MM-DD`; timestamps in RFC 3339 with timezone.
- Coordinates in GeoJSON order `[longitude, latitude]` in GeoJSON payloads; ordinary DTO uses `{ lat, lng }`.
- All responses include `requestId` and `generatedAt`.
- Use stable application error codes, not provider error messages.
- Cursor pagination only where result lists can grow. Search autocomplete uses bounded results.
- Public endpoints return only fields required for the requested experience.

### Standard response envelope

```json
{
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "generatedAt": "2026-12-03T10:00:00Z",
    "cache": "hit",
    "stale": false
  }
}
```

### Standard error envelope

```json
{
  "error": {
    "code": "UPSTREAM_UNAVAILABLE",
    "message": "Live train data is temporarily unavailable.",
    "retryable": true
  },
  "meta": { "requestId": "req_01J..." }
}
```

Never return raw stack traces, provider credentials, provider request URLs containing keys, or upstream HTML.

## 7.2 Endpoint inventory

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| GET | `/trains/search?q=&limit=` | Train autocomplete | Guest |
| GET | `/journeys/:trainNumber/:date` | Aggregated journey view | Guest |
| GET | `/journeys/:journeyId/live` | Current normalized live state | Guest |
| GET | `/journeys/:journeyId/stream` | SSE live updates | Guest/share token |
| POST | `/journeys/:journeyId/refresh` | Request controlled cache revalidation | Guest, rate limited |
| GET | `/journeys/:journeyId/route` | Route GeoJSON and stations | Guest |
| GET | `/journeys/:journeyId/analytics` | Progress, delay samples, station events, elevation | Guest |
| GET | `/journeys/:journeyId/weather` | Weather at current/next/destination and route samples | Guest |
| GET | `/journeys/:journeyId/places` | Nearby geographic features | Guest |
| POST | `/shares` | Create read-only share link | User or guest session |
| GET | `/shares/:token` | Resolve public share data | Token |
| DELETE | `/shares/:token` | Revoke a share | Share owner/session |
| GET | `/me` | Current user profile/preferences | Auth |
| GET/POST/DELETE | `/me/favourites` | List/add/remove favourites | Auth |
| GET/POST/DELETE | `/me/recent-searches` | List/upsert/delete recents | Auth |
| PATCH | `/me/preferences` | Update theme, units, map options | Auth |

For guest persistence, the frontend uses local storage; no anonymous profile endpoint is required in MVP unless cross-device guest sync is introduced.

## 7.3 API specifications

### A. `GET /trains/search`

**Purpose:** autocomplete train by number or name.

**Request:** `q` required (1–100 chars after trim), `limit` optional (1–10, default 10), `lang` optional.

**Response data:**
```json
{
  "items": [
    {
      "trainNumber": "12952",
      "trainName": "New Delhi - Mumbai Central Tejas Rajdhani Express",
      "origin": { "code": "NDLS", "name": "New Delhi" },
      "destination": { "code": "MMCT", "name": "Mumbai Central" },
      "category": "Express"
    }
  ]
}
```

**Flow:** validate → cache lookup (normalized query + language) → RailRadar search adapter → normalize → return.

**Cache:** 5–15 minutes, stale-while-revalidate where provider terms permit. Cache query result, not user identity.

**Retry:** 1 retry for transient network/5xx with jitter; no retry for 400/401/403/404/422; 429 follows `Retry-After` and quota state. Do not retry per keystroke.

**Errors:** `VALIDATION_ERROR`, `UPSTREAM_RATE_LIMITED`, `UPSTREAM_UNAVAILABLE`.

### B. `GET /journeys/:trainNumber/:date`

**Purpose:** aggregated initial view.

**Request:** path train number and ISO journey-start date; optional `include=route,weather,analytics` only for controlled projections.

**Response data:**
```json
{
  "journey": {
    "id": "jr_opaque",
    "trainNumber": "12952",
    "trainName": "Train name",
    "journeyDate": "2026-12-03",
    "origin": { "code": "NDLS", "name": "New Delhi" },
    "destination": { "code": "MMCT", "name": "Mumbai Central" },
    "status": "running",
    "delayMinutes": 12,
    "lastUpdatedAt": "2026-12-03T10:00:00+05:30",
    "freshness": "fresh",
    "currentPosition": {
      "lat": 28.6,
      "lng": 77.2,
      "source": "provider_progress",
      "quality": "estimated"
    },
    "currentStation": null,
    "nextStation": { "code": "XYZ", "name": "Next station", "eta": null },
    "distance": { "coveredKm": 123.4, "totalKm": 1450.0, "remainingKm": 1326.6, "progressPercent": 8.5, "source": "provider" }
  },
  "modules": {
    "live": { "state": "available" },
    "schedule": { "state": "available" },
    "route": { "state": "available" },
    "weather": { "state": "not_requested" },
    "elevation": { "state": "pending" },
    "places": { "state": "not_requested" }
  }
}
```

The coordinate and station examples above illustrate the schema only; production values are always provider-derived.

**Flow:** resolve run → fetch current cached snapshot → fetch missing schedule/route in parallel → return partial aggregate. Secondary enrichments may be requested separately.

**Cache:** current live 30–60 seconds, schedule 12–24 hours, route geometry 7–30 days or provider version TTL. Cache keys include train number/date where applicable.

**Retry:** same provider retry policy; do not fail whole aggregate when one optional service fails.

### C. `GET /journeys/:journeyId/live`

**Purpose:** get the latest normalized live snapshot.

**Response fields:** status, provider run date, current/last station, next station, delay, coordinate, position quality, distance, speed, lastUpdatedAt, fetchedAt, freshness, disruption exceptions.

**Cache:** 15–60 seconds depending on upstream contract and budget. Stale fallback may be returned with `meta.stale=true`.

### D. `GET /journeys/:journeyId/stream`

**Purpose:** send live journey updates.

**Protocol:** `text/event-stream`; event types `journey.updated`, `journey.stale`, `journey.disruption`, `journey.completed`, `heartbeat`.

**Payload:** small normalized delta with sequence number and source timestamp. Send initial `journey.snapshot` on connect or have client fetch initial state first.

**Retry:** client reconnect with backoff 1, 2, 5, 10, 20 seconds plus jitter; cap at 60 seconds. Support `Last-Event-ID` to avoid applying stale updates. SSE disconnection must not create a separate provider poll per client.

### E. `POST /journeys/:journeyId/refresh`

**Purpose:** request a controlled refresh.

**Request:** optional `{ "force": false }`. `force=true` is privileged internal/admin only; public clients cannot bypass provider quotas.

**Response:** accepted/current snapshot and next update estimate. Rate limit per IP/session and per journey.

**Retry:** client should not retry faster than server-supplied `retryAfterSeconds`.

### F. `GET /journeys/:journeyId/route`

**Purpose:** route GeoJSON, ordered stations and route metadata.

**Response:** `Feature<LineString>`, ordered stops, `geometrySource` (`rail_track`, `station_fallback`), `routeDistanceKm`, cache metadata.

**Cache:** 7–30 days; invalidate on provider route version/update or diversion.

**Validation:** GeoJSON schema, coordinate bounds, minimum coordinate count, duplicate points, route length plausibility and station proximity. Reject malformed geometry and serve fallback if possible.

### G. `GET /journeys/:journeyId/analytics`

**Purpose:** return progress, delay samples, station event history and elevation profile.

**Response:**
```json
{
  "progress": { "percent": 31, "coveredKm": 450, "remainingKm": 1000 },
  "delay": { "currentMinutes": 18, "trend": "worsening", "samples": [] },
  "stations": { "items": [], "historyComplete": false },
  "elevation": { "state": "available", "dataset": "COP30", "samples": [], "highestReachedM": 620 }
}
```

**Cache:** live-dependent progress/delay 30–60 seconds; elevation profile 30 days or dataset version; station events append-only and queryable.

**Retry:** elevation enrichment runs asynchronously; API returns `pending` and client polls or receives module update. Do not block journey page on elevation.

### H. `GET /journeys/:journeyId/weather`

**Purpose:** weather at current/next/destination and selected route samples.

**Request:** optional `at=all|current,next,destination`, `units=metric|imperial`.

**Response:** normalized current weather, forecast records, selected forecast time, coordinates, location label, sourceUpdatedAt and attribution metadata.

**Flow:** resolve station/route coordinates → batch/deduplicate coordinate requests → OpenWeather adapter → map provider timeline to arrival window → return partial records.

**Cache:** current conditions 10–15 minutes; forecasts 20–30 minutes or provider-specific TTL; route forecast samples cached by rounded coordinate/time bucket. These are initial app TTLs, constrained by provider terms and cost.

**Retry:** one transient retry; stale cache fallback; no retry for invalid coordinate or entitlement error.

### I. `GET /journeys/:journeyId/places`

**Purpose:** return nearby rivers, lakes, landforms, rail bridges/tunnels, attractions, cities/districts.

**Request:** `categories=water,terrain,infrastructure,attractions,settlements`, optional `near=route|current`, optional map `bbox`, maximum radius capped server-side.

**Response:** `items[]` with OSM type/id, name, category, coordinate/geometry, distanceFromRouteKm, tags, attribution, dataUpdatedAt.

**Flow:** construct allowlisted Overpass QL → query cache → provider or self-hosted OSM service → normalize elements → spatially filter/rank with PostGIS/Turf → return bounded results.

**Cache:** 1–7 days based on feature category and source update cadence. Never query the public endpoint on every map pan; debounce and cache by route segment / spatial tile / category.

**Retry:** 1 retry for transient upstream failures; if public endpoint times out, return cache or empty partial result. At growth, switch to managed/self-hosted infrastructure.

### J. Share endpoints

**Create:** `POST /shares` body `{ journeyId, expiresInHours?: 24 }`. Return `{ url, expiresAt }`. Token must be generated using cryptographically secure random bytes; store only token hash.

**Resolve:** `GET /shares/:token`. Verify token hash, expiry and revocation; return minimal public journey projection.

**Revoke:** `DELETE /shares/:token`. Verify creator/session ownership and revoke atomically.

**Cache:** shared live snapshot may be cached 15–30 seconds; token authorization must be checked before serving a cached body.

### K. User preferences endpoints

Use authenticated endpoints for `/me`, `/me/favourites`, `/me/recent-searches` and `/me/preferences`. Validate ownership on every mutation. Enforce uniqueness of favourite `(user_id, train_number)` and recent `(user_id, train_number, journey_date)`. Return stable ordering by `updatedAt`/`lastOpenedAt`.

## 7.4 Upstream provider integration map

| Provider | Role | Integration design | Key controls |
|---|---|---|---|
| RailRadar | Search, live status, schedule, route geometry | Server-side REST adapter; Bearer token; normalize API envelope | Per-run polling, quota headers, strict retries, source timestamps |
| MapTiler + MapLibre | Basemap styles, vector/raster tiles, map rendering | Browser MapLibre renderer using public/restricted map token and style URL | Domain restrictions, attribution, lazy loading, usage monitoring |
| OpenWeather | Current weather and route forecast | Server-side weather adapter; use currently supported One Call API product/version after subscription verification | Coordinate dedupe, forecast-time matching, per-coordinate TTL |
| OpenTopography | Terrain/elevation samples | Server-side elevation adapter using approved dataset and server-side API key | Batch requests, cache profiles, commercial terms/Enterprise key gate |
| Turf.js | Geometry calculations | Shared TypeScript pure utility package; used client-side for rendering and server-side for trusted calculations where needed | GeoJSON validation, coordinate order tests, deterministic calculations |
| Overpass / OSM | Nearby geographic objects | Server-side allowlisted query adapter; public endpoint only for development/small beta | Respect usage policies, cache aggressively, self-host/managed provider at scale, OSM attribution |

**Provider-specific launch cautions:**
- RailRadar's documented live status includes live tracking, delay, next halt and route information; its own documentation says position signals are based on anonymized user GPS reports and provides plan quotas. Capacity must be modelled from concurrent unique train runs, not browser sessions.
- MapTiler supports vector/raster map styles and MapLibre integration; verify token restrictions, usage pricing and attribution requirements for the selected plan.
- OpenWeather One Call API 2.5 is deprecated; select a currently supported product, verify the contracted version and implement an adapter so API version changes do not affect domain DTOs.
- OpenTopography states that commercial software integration requires an Enterprise API key. This must be resolved before monetized/public SaaS integration.
- Public Overpass instances are community resources with usage limits and best-effort availability. They are not a production guarantee for unbounded consumer traffic.

## 7.5 Caching and retry matrix

| Data | Cache key | Initial TTL | Stale fallback | Retry |
|---|---|---:|---|---|
| Train search | normalized query + language | 5–15 min | Yes | 1 transient retry |
| Schedule | train number | 12–24 h | Yes | 1–2 transient retries |
| Route geometry | train number + route version | 7–30 d | Yes | 1 transient retry |
| Live status | train number + run date | 30–60 s | Yes, visibly stale | provider budget/backoff |
| Weather current | rounded coordinate | 10–15 min | Yes, visibly aged | 1 transient retry |
| Weather forecast | coordinate + time bucket | 20–30 min | Yes with forecast timestamp | 1 transient retry |
| Elevation | route geometry hash + dataset | 30 d+ | Yes | async retry with capped backoff |
| OSM POI | spatial tile/route segment + categories | 1–7 d | Yes | 1 retry; cache-first |
| User favourites/recents | user ID | short DB cache | No (DB source) | standard DB retry policy |

Retries must be bounded, jittered and status-aware. Never retry validation/auth errors. Provider quota exhaustion is not a transient error. Add circuit breakers per provider and expose health metrics to operations.

---

# 8. Data models

## 8.1 Domain model (TypeScript)

```ts
export type TrainRunStatus =
  | "scheduled" | "running" | "completed" | "not_running"
  | "cancelled" | "partially_cancelled" | "diverted"
  | "rescheduled" | "unknown";

export type Freshness = "fresh" | "aging" | "stale" | "unavailable";
export type PositionSource = "provider_gps" | "provider_progress" | "station_fallback" | "last_known";
export type PositionQuality = "high" | "estimated" | "station_only" | "stale";
export type StopStatus = "upcoming" | "approaching" | "at_station" | "arrived" | "departed" | "passed" | "unknown";
export type EventProvenance = "observed" | "provider_actual" | "estimated" | "scheduled";

export interface Coordinate { lat: number; lng: number; }
export interface Station {
  code: string;
  name: string;
  city?: string | null;
  coordinate?: Coordinate | null;
}
export interface TrainIdentity {
  number: string;
  name: string;
  category?: string | null;
  type?: string | null;
  origin: Station;
  destination: Station;
}
export interface TrainRun {
  id: string;
  train: TrainIdentity;
  journeyDate: string; // YYYY-MM-DD at origin
  status: TrainRunStatus;
  delayMinutes?: number | null;
  lastUpdatedAt?: string | null; // provider observation time
  fetchedAt: string; // server fetch time
  freshness: Freshness;
  trackingMode?: string | null;
  exceptions: TrainException[];
}
export interface TrainPosition {
  coordinate?: Coordinate | null;
  distanceFromOriginKm?: number | null;
  segmentProgress?: number | null;
  speedKmh?: number | null;
  bearingDegrees?: number | null;
  source: PositionSource;
  quality: PositionQuality;
  observedAt?: string | null;
}
export interface TrainException {
  type: "cancellation" | "partial_cancellation" | "diversion" | "reschedule" | "other";
  message: string;
  affectedFrom?: string | null;
  affectedTo?: string | null;
}
export interface JourneyStop {
  station: Station;
  sequence: number;
  isHalt: boolean;
  distanceFromOriginKm?: number | null;
  scheduledArrival?: string | null;
  scheduledDeparture?: string | null;
  actualArrival?: string | null;
  actualDeparture?: string | null;
  estimatedArrival?: string | null;
  estimatedDeparture?: string | null;
  platform?: string | null;
  status: StopStatus;
  provenance: EventProvenance;
  delayArrivalMinutes?: number | null;
  delayDepartureMinutes?: number | null;
}
export interface JourneyRoute {
  geometry: GeoJSON.LineString;
  stops: JourneyStop[];
  geometrySource: "rail_track" | "station_fallback";
  totalDistanceKm?: number | null;
  routeHash: string;
  updatedAt: string;
}
export interface JourneyDistance {
  coveredKm: number;
  remainingKm: number;
  totalKm: number;
  progressPercent: number;
  source: "provider" | "route_projection";
  approximate: boolean;
}
export interface JourneyView {
  run: TrainRun;
  position?: TrainPosition | null;
  currentStop?: JourneyStop | null;
  nextStop?: JourneyStop | null;
  distance?: JourneyDistance | null;
  route?: JourneyRoute | null;
  moduleStates: Record<string, "available" | "pending" | "unavailable" | "not_requested">;
}
export interface WeatherObservation {
  coordinate: Coordinate;
  locationLabel: string;
  observedAt: string;
  forecastFor?: string | null;
  temperatureC: number;
  feelsLikeC?: number | null;
  humidityPercent?: number | null;
  windKph?: number | null;
  windDirectionDegrees?: number | null;
  precipitationMm?: number | null;
  precipitationProbability?: number | null;
  condition: string;
  source: "openweather";
}
export interface ElevationSample {
  distanceKm: number;
  coordinate: Coordinate;
  elevationM: number | null;
  dataset: string;
  resolutionM?: number | null;
}
export interface GeoFeature {
  source: "openstreetmap";
  osmType: "node" | "way" | "relation";
  osmId: number;
  name: string;
  category: "water" | "terrain" | "bridge" | "tunnel" | "attraction" | "settlement" | "other";
  coordinate?: Coordinate;
  geometry?: GeoJSON.Geometry;
  distanceFromRouteKm?: number;
  tags: Record<string, string>;
}
```

## 8.2 Database schema (PostgreSQL + PostGIS)

The schema below is a starting migration blueprint. Use UUID/ULID IDs, UTC timestamps and explicit source provenance. Do not store unnecessary provider payload fields or personal data.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  display_name TEXT,
  auth_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light','dark','system')),
  units TEXT NOT NULL DEFAULT 'metric' CHECK (units IN ('metric','imperial')),
  map_theme TEXT NOT NULL DEFAULT 'dark',
  reduced_motion BOOLEAN,
  map_layers JSONB NOT NULL DEFAULT '{}'::jsonb,
  language TEXT NOT NULL DEFAULT 'en',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE trains (
  train_number TEXT PRIMARY KEY,
  train_name TEXT NOT NULL,
  category TEXT,
  train_type TEXT,
  origin_station_code TEXT,
  destination_station_code TEXT,
  provider_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stations (
  station_code TEXT PRIMARY KEY,
  station_name TEXT NOT NULL,
  city TEXT,
  location GEOGRAPHY(POINT, 4326),
  provider_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE journey_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  train_number TEXT NOT NULL REFERENCES trains(train_number),
  journey_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'unknown',
  route_hash TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (train_number, journey_date)
);

CREATE TABLE journey_stops (
  id BIGSERIAL PRIMARY KEY,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  station_code TEXT REFERENCES stations(station_code),
  sequence INTEGER NOT NULL,
  is_halt BOOLEAN NOT NULL DEFAULT true,
  distance_from_origin_km NUMERIC(10,3),
  scheduled_arrival TIMESTAMPTZ,
  scheduled_departure TIMESTAMPTZ,
  actual_arrival TIMESTAMPTZ,
  actual_departure TIMESTAMPTZ,
  estimated_arrival TIMESTAMPTZ,
  estimated_departure TIMESTAMPTZ,
  arrival_delay_minutes INTEGER,
  departure_delay_minutes INTEGER,
  platform TEXT,
  status TEXT NOT NULL DEFAULT 'unknown',
  provenance TEXT NOT NULL DEFAULT 'scheduled',
  UNIQUE (journey_run_id, sequence)
);

CREATE TABLE journey_routes (
  journey_run_id UUID PRIMARY KEY REFERENCES journey_runs(id) ON DELETE CASCADE,
  geometry GEOMETRY(LINESTRING, 4326) NOT NULL,
  geometry_source TEXT NOT NULL CHECK (geometry_source IN ('rail_track','station_fallback')),
  route_distance_km NUMERIC(10,3),
  route_hash TEXT NOT NULL,
  provider_updated_at TIMESTAMPTZ,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX journey_routes_geom_idx ON journey_routes USING GIST (geometry);

CREATE TABLE journey_snapshots (
  id BIGSERIAL PRIMARY KEY,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  provider_observed_at TIMESTAMPTZ,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL,
  delay_minutes INTEGER,
  location GEOGRAPHY(POINT, 4326),
  distance_from_origin_km NUMERIC(10,3),
  speed_kmh NUMERIC(7,2),
  position_source TEXT,
  position_quality TEXT,
  payload_version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX journey_snapshots_run_time_idx ON journey_snapshots (journey_run_id, fetched_at DESC);
CREATE INDEX journey_snapshots_location_idx ON journey_snapshots USING GIST (location);

CREATE TABLE station_events (
  id BIGSERIAL PRIMARY KEY,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  station_code TEXT NOT NULL REFERENCES stations(station_code),
  sequence INTEGER NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('arrived','departed','passed')),
  event_at TIMESTAMPTZ NOT NULL,
  provenance TEXT NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'medium',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (journey_run_id, station_code, event_type, event_at)
);

CREATE TABLE elevation_profiles (
  route_hash TEXT NOT NULL,
  dataset TEXT NOT NULL,
  sample_index INTEGER NOT NULL,
  distance_km NUMERIC(10,3) NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  elevation_m NUMERIC(9,2),
  resolution_m NUMERIC(8,2),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (route_hash, dataset, sample_index)
);
CREATE INDEX elevation_profiles_location_idx ON elevation_profiles USING GIST (location);

CREATE TABLE weather_cache (
  cache_key TEXT PRIMARY KEY,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  forecast_for TIMESTAMPTZ,
  payload JSONB NOT NULL,
  source_updated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX weather_cache_location_idx ON weather_cache USING GIST (location);

CREATE TABLE geo_features (
  source TEXT NOT NULL DEFAULT 'openstreetmap',
  osm_type TEXT NOT NULL,
  osm_id BIGINT NOT NULL,
  name TEXT,
  category TEXT NOT NULL,
  tags JSONB NOT NULL DEFAULT '{}'::jsonb,
  geometry GEOMETRY(GEOMETRY, 4326),
  source_updated_at TIMESTAMPTZ,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source, osm_type, osm_id)
);
CREATE INDEX geo_features_geom_idx ON geo_features USING GIST (geometry);

CREATE TABLE favourites (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  train_number TEXT NOT NULL REFERENCES trains(train_number),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, train_number)
);

CREATE TABLE recent_searches (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  train_number TEXT NOT NULL REFERENCES trains(train_number),
  journey_date DATE NOT NULL,
  last_opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, train_number, journey_date)
);
CREATE INDEX recent_searches_user_time_idx ON recent_searches (user_id, last_opened_at DESC);

CREATE TABLE share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash BYTEA NOT NULL UNIQUE,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  creator_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX share_links_expiry_idx ON share_links (expires_at);

CREATE TABLE provider_usage_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  operation TEXT NOT NULL,
  status_code INTEGER,
  duration_ms INTEGER,
  cache_state TEXT,
  quota_remaining INTEGER,
  request_id TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX provider_usage_provider_time_idx ON provider_usage_events (provider, occurred_at DESC);
```

**Data retention defaults:** raw live snapshots 30 days (adjust based on product value, provider contract and privacy policy); station events for 12 months; provider usage events 90 days; expired share links removed after a short audit/grace period; weather and POI caches expire per TTL. Add partitioning for high-volume `journey_snapshots` once row volume requires it.

## 8.3 Data quality rules

- All timestamps are stored in UTC and rendered in the journey's origin/station timezone.
- Provider timestamps and server fetch timestamps are separate fields.
- Numeric values must be finite and within plausible bounds.
- Delay and speed values are nullable; null is not zero.
- GeoJSON coordinate order is `[lng, lat]`; domain coordinate objects use `{lat, lng}`.
- Journey progress is clamped to 0–100; source anomalies are logged.
- Station sequence must be stable and unique per run.
- A repeated provider sample must not create duplicate station events.
- Provider payloads are schema-validated and versioned; unexpected fields are ignored, unexpected required-field changes are alerted.

---

# 9. Component inventory

## 9.1 Application shell

- `AppShell`
- `TopNavigation`
- `GlobalSearch`
- `SearchCombobox`
- `SearchResultRow`
- `RecentSearchList`
- `FavouriteTrainList`
- `UserMenu`
- `ThemeProvider`
- `ToastViewport`
- `OfflineBanner`
- `ProviderStatusBanner`

## 9.2 Journey components

- `JourneyHeader`
- `TrainIdentityBlock`
- `RouteEndpoints`
- `RunningStatusBadge`
- `FreshnessIndicator`
- `DelayValue`
- `CurrentLocationSummary`
- `NextStationCard`
- `JourneyProgressBar`
- `DistanceMetric`
- `MetricCard`
- `DisruptionBanner`
- `JourneySkeleton`
- `JourneyUnavailableState`

## 9.3 Map components

- `JourneyMap`
- `MapCanvas`
- `TrainMarker`
- `StationMarker`
- `RouteLineLayer`
- `CompletedRouteLayer`
- `RemainingRouteLayer`
- `RouteGlowLayer`
- `MapControls`
- `FollowTrainButton`
- `FullscreenMapButton`
- `CompassControl`
- `MapLayerMenu`
- `MapLegend`
- `StationPopup`
- `GeoFeaturePopup`
- `MapAttribution`
- `MapFallback`

## 9.4 Analytics components

- `JourneyAnalyticsSection`
- `DelayTrendChart`
- `ElevationProfileChart`
- `JourneyTimeline`
- `TimelineStop`
- `StationEventList`
- `ProgressSummary`
- `RouteSummaryCard`
- `AnalyticsDataTable`
- `AnalyticsEmptyState`

## 9.5 Travel companion components

- `TravelCompanionPanel`
- `WeatherCard`
- `ForecastStrip`
- `RainAlongRouteStrip`
- `GeoFeatureList`
- `GeoFeatureRow`
- `GeoLayerToggle`
- `NearbyCityChip`
- `DataSourceAttribution`

## 9.6 Reusable primitives

- `Button`, `IconButton`, `ButtonGroup`
- `Card`, `Panel`, `Divider`
- `Badge`, `StatusPill`, `Tooltip`
- `Input`, `Combobox`, `Select`
- `Dialog`, `Drawer`, `BottomSheet`, `Popover`
- `Skeleton`, `Spinner`, `Progress`
- `Tabs`, `Accordion`, `SegmentedControl`
- `List`, `Table`, `EmptyState`, `ErrorState`
- `CopyButton`, `ShareButton`
- `VisuallyHidden`, `FocusTrap`

Each component must define loading, empty, error and disabled states where applicable; support keyboard focus; use semantic tokens; and avoid coupling to provider-specific DTOs.

---

# 10. Performance strategy

## 10.1 Frontend performance

- Lazy-load MapLibre, charting and POI detail bundles.
- Split route workspace into critical and non-critical modules. Critical: train identity, status, next station, freshness, map container. Non-critical: elevation, POIs, extended chart history.
- Use dynamic imports for the map and chart components.
- Memoize expensive GeoJSON transformations and chart series; do not overuse memoization for trivial values.
- Keep map source/layer updates incremental; do not recreate the map instance on every React render.
- Use `requestAnimationFrame` for marker visual interpolation and clean up on unmount.
- Use vector tiles and bounded feature counts; cluster stations/POIs at low zoom.
- Use responsive image assets only for optional brand/marketing content; the core journey UI should not depend on large images.
- Avoid unnecessary animation loops when tab is hidden or reduced motion is enabled.
- Debounce autocomplete by 250–350 ms and cancel stale fetches.
- Virtualize very long station lists only if measured route datasets justify it; ordinary train routes should render without virtualization.
- Infinite scrolling is not needed for the MVP's bounded search/favourite/recent lists. Use cursor pagination only if future history lists become large.

## 10.2 Backend performance

- Deduplicate live polls by train run and share results across sessions.
- Cache schedule, route, weather, elevation and POI independently with separate TTLs.
- Batch weather/elevation requests where provider capabilities permit.
- Use Redis for hot live snapshots and distributed locks to prevent duplicate workers.
- Store route geometries as GeoJSON/geometry and use PostGIS for spatial filters.
- Use background jobs for elevation enrichment and POI refresh.
- Add timeouts per provider and circuit breakers.
- Compress JSON; avoid returning full raw provider payloads to browsers.
- Add DB indexes based on query plans; partition high-volume snapshot tables when needed.

## 10.3 Performance budgets

- Initial JS transferred (excluding map/charts lazy bundles): target ≤ 250 KB gzip.
- Search API P95 from backend cache: ≤ 300 ms.
- Aggregated journey API P95 cache hit: ≤ 500 ms.
- SSE update fan-out: ≤ 1 s from normalized event publication to connected client under normal load.
- Map usable after route page first paint: target ≤ 3 s on a typical modern mobile connection, while core status remains usable before map initialization.
- No layout shift when map/charts initialize; map container reserves dimensions.

## 10.4 Mobile and low-bandwidth strategy

- Stop expensive animation when tab is hidden.
- Offer list-based route fallback if WebGL or memory is constrained.
- Do not reload basemap style on every data update.
- Use compressed route geometry and simplify only at low zoom, preserving original geometry for calculations.
- Prioritize live status payload over weather/POI enrichment.
- Allow cached view when offline and clearly indicate that live updates have stopped.

---

# 11. Security and privacy

## 11.1 Authentication

- Guest access for public train tracking and shared read-only links.
- Optional account authentication for cross-device favourites, recent searches and preferences.
- Use a managed OIDC provider or secure email magic-link flow; do not build password storage unless required.
- Use secure, HTTP-only, SameSite cookies for browser sessions; rotate refresh/session tokens and implement CSRF protection where applicable.
- Support account deletion and session revocation.

## 11.2 Authorization

- Public train and route data is readable without login, subject to provider license.
- Favourites, recents and preferences are scoped to authenticated user ID.
- Share token grants read-only access to a single journey projection only.
- Creator/session authorization is required to revoke a share link.
- Enforce authorization in backend service methods, not only UI route guards.

## 11.3 Input validation

- Validate train identifier against provider-compatible allowlist and max length.
- Validate dates and timezone handling.
- Validate latitude/longitude, bounding boxes, query categories and radius caps.
- Build Overpass queries from allowlisted tags; never concatenate raw user query fragments.
- Sanitize provider text for HTML display; use framework escaping and no unsafe HTML rendering.
- Enforce max array sizes and response size limits.

## 11.4 API security

- Keep RailRadar, OpenWeather and OpenTopography credentials server-side.
- Restrict MapTiler public token by allowed origins/referrers and product scope where available; treat public browser tokens as exposed.
- Use TLS for all traffic.
- Apply IP/session/account rate limits to search, refresh, share creation and SSE connection counts.
- Apply per-provider circuit breakers and global cost budgets.
- Validate webhook signatures if any are added in future.
- Configure CORS to known application domains.
- Add security headers: CSP, HSTS, X-Content-Type-Options, Referrer-Policy and frame restrictions appropriate to share page behavior.
- Use secret manager/environment injection; never commit secrets or print them in logs.

## 11.5 Rate limiting and abuse prevention

Suggested initial limits, to tune after beta:
- Search: 30 requests/minute/IP, with client debounce and server cache.
- Manual refresh: 5 requests/minute/session and per-run coalescing.
- Share creation: 10/hour/session.
- SSE: cap simultaneous streams per IP and session; reconnect backoff.
- POI/weather requests: only through journey endpoints, never arbitrary open proxy endpoints.

Use distributed rate-limit counters in Redis. Provider quotas are a separate limit and must be respected even when users are below app-level limits.

## 11.6 Privacy

- Do not collect passenger identity, ticket/PNR, exact user location or contacts for core tracking.
- Shared journeys expose train operational data only.
- Minimize analytics identifiers; use pseudonymous session IDs.
- Define retention for snapshots, logs, accounts and shares.
- Publish provider attribution, data limitations and privacy notice.
- Provide user controls to clear recent searches and delete account data.

## 11.7 Operational and legal safeguards

- RailVista is an independent third-party experience, not an official Indian Railways/CRIS/IRCTC service unless a formal relationship exists.
- Include disclaimer: running status and ETAs may be delayed or inaccurate; confirm critical travel decisions from official railway channels.
- Verify data redistribution, commercial use, caching and attribution terms for all providers before public release.
- Do not bypass provider quotas or share API keys among end users contrary to provider terms.

---

# 12. Accessibility

Target **WCAG 2.2 AA** for primary workflows.

## 12.1 Keyboard and focus

- Search is a complete ARIA combobox/listbox pattern.
- All map controls, drawers, tabs, buttons and menus are keyboard reachable.
- Visible focus indicator with sufficient contrast.
- Escape closes dropdowns/popovers/drawers where appropriate; focus returns to trigger.
- Dialogs trap focus and restore focus when closed.
- Do not make map canvas the only route to station or POI information.

## 12.2 Screen readers

- Announce live status changes through a polite live region, throttled to avoid repetitive speech.
- Do not announce every smooth marker animation frame.
- Provide textual equivalents for current position, next station, route completion, charts and map markers.
- Use headings and landmarks to reflect content hierarchy.
- Label status values explicitly: “Delayed by 12 minutes,” not only an amber badge.
- Provide accessible table data for charts and visual timeline.

## 12.3 Visual accessibility

- Text contrast at least 4.5:1 for normal text and 3:1 for large text/essential UI components.
- Do not use color alone to distinguish completed/remaining route; combine color with dash/line pattern and legend.
- Support text zoom to 200% without content loss.
- Avoid fixed-height text regions that clip localized or zoomed content.
- Minimum touch target 24×24 CSS px under WCAG 2.2 AA, with preferred 44×44 px for key mobile controls.

## 12.4 Motion and cognitive accessibility

- Respect `prefers-reduced-motion`.
- No flashing/strobing.
- Allow follow mode to be paused.
- Use consistent labels for current/next/previous stations.
- Keep status copy plain and deterministic; explain approximations and stale data in concise language.

## 12.5 Map-specific accessibility fallback

Map is supplementary to the station timeline, metrics and list view. Every important map action has a non-map equivalent. Ensure POIs are listed in text and current train location is exposed in a concise accessible summary.

---

# 13. Development roadmap

## Milestone 0 — Provider and product feasibility (1–2 weeks)

**Deliverables:**
- Confirm RailRadar product tier, commercial use rights, live position fields, quota, SLA and expected coverage.
- Confirm MapTiler pricing/attribution/token restrictions.
- Confirm current OpenWeather API version, endpoints, forecast horizon and billing.
- Obtain OpenTopography Enterprise commercial key/terms or decide an approved alternative before enabling commercial elevation.
- Decide public Overpass vs hosted/self-hosted OSM data pipeline; document attribution and usage requirements.
- Run representative route tests across short/long/overnight trains, diversions and sparse telemetry.
- Produce provider response fixtures and JSON schemas.

**Exit criteria:** no unresolved provider/legal blocker for MVP scope; API usage model fits the beta budget; data quality documented.

## Milestone 1 — Foundation and design system (1–2 weeks)

**Deliverables:**
- Monorepo, CI, formatting, linting, type checking, test setup.
- PostgreSQL/PostGIS and Redis environments.
- App shell, design tokens, typography, primitives and responsive layouts.
- Provider adapter interfaces and centralized config/secrets.
- Observability baseline and error conventions.

**Exit criteria:** deployable skeleton; shared contracts; CI blocks unsafe builds; design tokens support light/dark themes.

## Milestone 2 — Search, train identity and live status (2–3 weeks)

**Deliverables:**
- Train search autocomplete.
- Canonical journey/run identity and date resolution.
- Live status and schedule adapters.
- Train header, status panel, next station, delay, freshness and manual refresh.
- Stale/offline/error/exception states.

**Exit criteria:** user can search a train, open its run and understand status without a map. Provider failures degrade gracefully.

## Milestone 3 — Interactive journey map (2–3 weeks)

**Deliverables:**
- MapLibre + MapTiler integration.
- Route geometry and station markers.
- Train marker with source quality indicator.
- Completed/remaining route layers.
- Follow mode, fullscreen, zoom/pitch/compass and mobile gestures.
- Map fallback and reduced-motion support.

**Exit criteria:** tested route rendering; marker placement respects data quality; map is usable on target mobile browsers.

## Milestone 4 — Realtime polling and sharing (1–2 weeks)

**Deliverables:**
- Deduplicated active-run poller and Redis registry.
- SSE fan-out and reconnect handling.
- Quota-aware backoff and stale fallback.
- Share token create/resolve/revoke and read-only page.

**Exit criteria:** multiple clients watching one run do not multiply upstream polling; share tokens cannot expose account data; load test meets beta capacity.

## Milestone 5 — Analytics and elevation (2 weeks)

**Deliverables:**
- Progress and distance calculations.
- Delay sample storage and trend chart.
- Station arrival/departure event capture.
- Elevation sampling/profile enrichment.
- Route summary and station timeline.

**Exit criteria:** analytics show provenance and incomplete history honestly; elevation source/approximation visible; charts have accessible table equivalents.

## Milestone 6 — Smart travel companion (2 weeks)

**Deliverables:**
- Weather current/forecast cards for current/next/destination.
- ETA-aligned forecast selection.
- Route rain strip.
- Overpass/OSM nearby features and layer toggles.
- Cached POI service and attribution.

**Exit criteria:** weather/POI outages do not affect tracking; queries are bounded and cached; feature labels do not overstate mapping completeness.

## Milestone 7 — Preferences, polish and beta readiness (1–2 weeks)

**Deliverables:**
- Recents, favourites and optional account sync.
- Theme settings and map preference.
- Responsive QA and accessibility audit.
- Error monitoring, performance tuning, provider quota dashboards and data retention jobs.
- Product analytics and onboarding/empty states.

**Exit criteria:** no critical accessibility/security defects; performance budgets met; support runbooks and incident procedures prepared.

## Milestone 8 — Production hardening and scale (ongoing)

**Deliverables:**
- Provider redundancy/contractual SLA evaluation.
- Managed or self-hosted Overpass/OSM strategy.
- Table partitioning, background worker scaling and autoscaling policies.
- Abuse detection, billing/plan limits if monetization launches.
- Regionalization, localization and expanded route support.

**Exit criteria:** capacity and cost model validated against projected concurrent active runs; provider contracts and operational ownership established.

## 13.1 MVP release definition

MVP is complete when a guest can search a train, open its journey, see a truthful live/stale status, view the route and current/next station, understand progress and delay, open a read-only share link, and use the experience on a mobile browser. Analytics and companion modules may ship as progressive enhancements but must not block core tracking.

## 13.2 QA and test strategy

- **Unit tests:** distance/progress formulas, timezone/day rollover, freshness classification, route splitting, forecast matching, delay trend and validation.
- **Contract tests:** provider fixtures for success, partial response, malformed values, 401/403/404/422/429/500/503 and schema drift.
- **Integration tests:** database, Redis, worker locks, SSE, share token lifecycle and cache invalidation.
- **E2E tests:** search → journey → map → timeline → share; guest and signed-in preferences; empty/offline/stale/disruption flows.
- **Visual regression:** dashboard, desktop journey, mobile journey, fullscreen map, dark mode and reduced motion.
- **Accessibility tests:** keyboard-only, screen reader spot checks, contrast, zoom, touch targets and reduced motion.
- **Load tests:** multiple viewers of same run, many unique runs, SSE reconnect storms, cache misses and provider outage/circuit-breaker behavior.
- **Geospatial QA:** GeoJSON coordinate order, route snapping, antimeridian-safe utility design if geography expands beyond India, station-to-route proximity and POI distance.

## 13.3 Launch risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| RailRadar coverage or GPS freshness varies | Incorrect map position / low trust | Source-quality labels, timestamp, stale fallback, test representative services, contract/SLA review |
| Provider quota insufficient for active tracking | Outage or unexpected cost | Per-run dedupe, demand-based polling, cache, quota budgets, plan negotiation |
| Route geometry incomplete or inaccurate | Marker/route mismatch | Validate geometry, fallback to stops, alert on route deviations, expose route source |
| OpenTopography commercial terms | Cannot ship elevation in paid SaaS | Enterprise key/approval gate or disable elevation until compliant |
| Overpass public service overloaded | POIs unavailable | Cache-first, spatially bounded queries, hosted/self-managed OSM strategy |
| Weather forecast time mismatch | Misleading travel advice | Display forecast timestamp, align to ETA only when ETA is reliable |
| Unreliable ETA | User plans incorrectly | Distinguish scheduled vs estimated; disclaimer; avoid unsupported prediction |
| Mobile WebGL performance | Map unusable on low-end devices | Static/list fallback, lazy loading, reduced layers and animation |
| OSM metadata incomplete | Missing/incorrect nearby features | Source attribution, “mapped features” wording, no unsupported claims |

## 13.4 Decisions to verify before implementation freeze

These are not blockers for architecture work, but must be closed in Milestone 0:

1. Exact RailRadar plan, monthly quota, per-minute rate, production/commercial redistribution rights, polling rules and SLA.
2. Which RailRadar live payload fields provide actual coordinates vs route progress and how often they update for representative trains.
3. Whether RailRadar route geometry is a track centerline, how diversions are represented, and whether it is licensed for persistent caching/display.
4. OpenWeather One Call product/version and commercial tier selected; confirm endpoint paths and request budget.
5. OpenTopography Enterprise terms and appropriate DEM dataset/resolution for rail-route sampling.
6. MapTiler usage plan, map token restrictions and attribution placement.
7. Production POI data strategy: public Overpass, hosted OSM provider or self-hosted Overpass.
8. Authentication provider and account feature scope for first release.

---

# Appendix A — Calculation rules

## Journey completion

```ts
function calculateProgress(coveredKm: number | null, totalKm: number | null) {
  if (coveredKm == null || totalKm == null || !Number.isFinite(coveredKm) ||
      !Number.isFinite(totalKm) || totalKm <= 0) return null;
  return Math.min(100, Math.max(0, (coveredKm / totalKm) * 100));
}
```

## Remaining distance

`remainingKm = max(totalKm - coveredKm, 0)` only when both inputs are valid. Preserve the source and approximation flag.

## Route projection

If the provider supplies a distance-from-origin and route geometry, use Turf.js `along(route, distanceKm, { units: "kilometers" })`. If provider supplies only segment progress, interpolate between the previous and next stop's route measures when those measures are known. Never linearly interpolate longitude/latitude across a large rail segment without accounting for route geometry.

## Completed and remaining route

Split route at the along-route distance using Turf.js `lineSliceAlong`. Check distances are within route length, handle zero/end-of-route conditions, and ensure LineString coordinate order remains `[lng, lat]`.

## Elevation reached

Select samples with `distanceKm <= coveredKm`; choose maximum valid elevation. If train position is estimated, the displayed value is approximate. Terrain DEM resolution and sample spacing limit accuracy.

## Delay trend

Require at least 3 observations ordered by provider timestamp. Compare a smoothed latest delay to the smoothed prior window. Initial classification threshold: change of ≥ 3 minutes = improving/worsening; smaller change = stable. Tune after observed provider noise.

## ETA selection

Prefer provider ETA. Otherwise, show scheduled arrival without labelling it ETA. Do not derive a time-specific ETA from average route speed unless the product explicitly adds and validates a prediction model.

---

# Appendix B — Observability and operational requirements

Track metrics by provider and operation:
- Request count, success/error rate, latency P50/P95/P99.
- Cache hit/miss/stale-served rate.
- Provider quota remaining and projected quota depletion.
- Active unique train runs, connected SSE viewers and poll interval.
- Delay between provider observation and browser delivery.
- Invalid coordinate/route rate, route projection failure rate and data-normalization warnings.
- Weather/elevation/POI enrichment completion rate.
- Estimated cost per active run-hour.

Alert on:
- Provider auth failures or quota exhaustion.
- Sustained 5xx/429 rates.
- Live freshness exceeding target for active runs.
- Sudden route geometry validation failures.
- Worker lock contention or duplicate polling.
- SSE connection saturation.
- Database snapshot growth and retention job failures.

Every customer-visible incident should be traceable by application `requestId`, provider trace ID when available, provider operation and journey ID (not raw user PII).

---

# Appendix C — Provider documentation reviewed

The following documentation informs the integration assumptions. Provider contracts, product tiers and endpoints must be checked again at implementation and procurement time.

- [RailRadar API overview](https://railradar.in/docs)
- [RailRadar authentication](https://railradar.in/docs/authentication)
- [RailRadar train search](https://railradar.in/docs/search-trains)
- [RailRadar live train status](https://railradar.in/docs/live-train-status)
- [RailRadar schedule](https://railradar.in/docs/get-train-details)
- [RailRadar route geometry](https://railradar.in/docs/train-route-geometry)
- [RailRadar rate limits](https://railradar.in/docs/rate-limits)
- [MapTiler Maps API](https://docs.maptiler.com/cloud/api/maps/)
- [MapLibre GL JS documentation](https://maplibre.org/maplibre-gl-js/docs/)
- [OpenWeather API overview](https://openweathermap.org/api)
- [OpenWeather One Call API 4.0 announcement](https://openweather.co.uk/blog/post/one-call-api-40-now-live)
- [OpenTopography developer APIs](https://www.opentopography.org/developers)
- [Turf.js lineSliceAlong](https://turfjs.org/docs/api/lineSliceAlong)
- [Turf.js along](https://turfjs.org/docs/api/along)
- [OpenStreetMap Overpass API server-side script and usage](https://wiki.openstreetmap.org/wiki/OSM_Server_Side_Script)

