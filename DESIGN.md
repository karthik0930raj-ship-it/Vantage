# Design System: VANTAGE

> Google Stitch specification for VANTAGE — Financial Research & Transaction Modeling.
> Grounded in the local project: `index.html`, `css/base.css`, `css/layout.css`, `css/components.css`, `js/views/shell.js`, and `README.md`. No remote Stitch project was inspected. This document defines the target for generated screens; it does not claim every rule is already implemented.

## 1. Visual Theme & Atmosphere

VANTAGE is an evidence-led research workstation. Its visual language resembles a carefully typeset analyst's working paper: pale surfaces, a dark forest navigation band, crisp rules, aligned figures, and restrained emphasis. Give the numbers and their sources more prominence than decoration.

- **Density:** 5/10 on the launch screen; 8/10 inside financial models. Compact does not mean tiny text.
- **Variance:** 6/10 on the launch screen, with an asymmetric headline/search split; 3/10 in the workspace, where stable alignment supports comparison.
- **Motion:** 3/10 at rest, rising to 5/10 during loading or direct interaction. Financial figures remain stationary and readable.
- **Identity:** Keep the uppercase VANTAGE wordmark, small framed V monogram, and “Research Workstation” descriptor. No decorative photography in model screens.

Preserve the existing forest identity and IBM Plex pairing. The refinements below normalize the neutral surfaces, enlarge undersized text and controls, and simplify the generated palette. These are deliberate target specifications, not a pixel-for-pixel inventory of the current CSS.

## 2. Color Palette & Roles

Use one calibrated Zinc neutral family and one forest accent family. Do not alternate warm and cool grays between screens.

| Semantic name | Value | Functional role |
| --- | --- | --- |
| Paper Canvas | `#F4F4F5` | Application background; separates white working surfaces |
| Quiet Surface | `#FAFAFA` | Table headers, secondary sections, neutral hover fills |
| Working Surface | `#FFFFFF` | Forms, model tables, dialogs |
| Charcoal Ink | `#18181B` | Headings, values, primary body text |
| Secondary Ink | `#52525B` | Descriptions, units, timestamps, helper text |
| Structural Rule | `#E4E4E7` | Noninteractive dividers and table rules |
| Control Edge | `#71717A` | Visible input boundaries on light backgrounds |
| Forest Navigation | `#14231E` | Global navigation and high-emphasis action fill |
| Forest Hover | `#1B3029` | Hover surface for dark buttons and navigation |
| Research Green | `#116548` | Sole chromatic accent: selected tabs, links, focus, active controls |
| Pressed Green | `#0D523A` | Pressed accent action state |
| Forest Wash | `#E4F0EB` | Selected rows, active control backgrounds, soft emphasis |

Research Green has approximately 71% HSL saturation. Its shades and tints form one accent family, not separate accents. Use white text on Forest Navigation or Research Green. Use Charcoal Ink on light surfaces; avoid faint gray for essential metadata.

For this single-accent specification, encode warning, error, positive, and negative meaning with explicit words, signs, icons, and border treatments. Do not introduce additional red, amber, blue, or purple decorative palettes. A negative figure includes a minus sign or parentheses; “Blocked” and “Stale” remain readable without color. Existing multicolor status tokens are implementation history, not instructions to expand this palette.

## 3. Typography Rules

Use **IBM Plex Sans** for headings, labels, and prose, and **IBM Plex Mono** for financial figures, dates, tickers, formulas, and source identifiers. This existing brand pairing takes precedence over introducing another display font. Fall back to Segoe UI/Arial for sans and Consolas/monospace for numeric content only when the primary fonts are unavailable.

| Role | Size / line height | Weight and treatment |
| --- | --- | --- |
| Launch headline | `clamp(2.25rem, 5vw, 4.5rem)` / `1.02` | 600; tracking `-0.045em`; left aligned |
| Screen title | `clamp(1.5rem, 2.5vw, 2rem)` / `1.15` | 600; tracking `-0.025em` |
| Section title | `1rem` (16px) / `1.35` | 600; sentence case |
| Body | `1rem` (16px) / `1.55` | 400; prose width at most `65ch` |
| Table and form text | `0.875rem` (14px) / `1.4` | 400–500; never shrink to fit columns |
| Metadata and source badges | `0.875rem` (14px) / `1.35` | 500; concise labels |
| Main financial value | `1.5rem` (24px) / `1.2` | Mono 500; tabular lining figures |

At workspace density 8, all numeric values use monospace. Right-align financial columns and align their precision; left-align row labels. Show currency, scale, period, and percentage units explicitly. Use uppercase sparingly for the brand and short provenance labels, not paragraphs. No serif typography, Inter, or decorative numeric counters.

## 4. Component Stylings

### Navigation and search

Keep a forest top bar with the brand, company search, persistent data-mode label, Commands, and Data sources. Use a minimum height of `4rem` (64px), allowing growth when content wraps. Search uses a visible label, a 48px input, and a restrained bordered surface. Search results show company name, ticker, and exchange in clear columns.

The command menu and autocomplete support keyboard navigation, Enter to select, and Escape to dismiss. `/` focuses search and `Ctrl K` opens Commands where supported. Maintain a visible focus indicator and return focus after a dialog closes.

### Buttons and inputs

- **Primary:** Research Green or Forest Navigation fill, white label, 3px radius, no glow. One dominant action per section; only one primary action in the launch hero.
- **Secondary:** White or transparent fill with Control Edge border. Hover uses Forest Wash; active state moves down 1px. Disabled controls retain legible text and explain blockers nearby.
- **Sizing:** Interactive targets at least 44 × 44px; primary inputs 48px tall. Use 12–16px horizontal padding.
- **Focus:** A 2px Research Green outline with 2px offset on light surfaces; a white outline on dark navigation. Never rely on a faint translucent halo alone.
- **Fields:** Label above input with 8px gap; helper or validation message below with 4px gap. Separate field groups by 16–24px. Put units beside values without using the placeholder as a label.
- **Errors:** Display “Error:” and the specific correction below the affected input, connected programmatically to the field. Preserve entered values.

### Working panels and tables

Use flat working surfaces with 1px Structural Rules and 3px corners. Organize related analysis with headings and dividers rather than nested cards. Reserve elevation for search popovers and dialogs; use a restrained shadow such as `0 8px 24px rgba(24,24,27,0.08)`.

Table headers use Quiet Surface; rows use white with 8–12px vertical padding. Separate rows with fine rules. A selected row uses Forest Wash and a textual or icon indicator. Distinguish totals with a stronger top rule and medium weight, not a larger tile. Keep assumptions visibly editable and outputs visibly read-only.

### Provenance, review, and charts

- Keep `DEMO`, `LIVE`, `REPORTED`, `CALC`, `ESTIMATE`, `ASSUMPTION`, and `UNAVAILABLE` distinctions explicit where applicable. Badges use compact rectangular shapes, not oversized pills.
- `LIVE` means provider-delivered data, not independent verification. `CALC` indicates arithmetic, not source quality. Put source, as-of date, currency, and period basis beside the relevant result.
- Show stale data with an explicit “Stale” label and age. Missing values display an em dash with a reason; never turn missing values into zero.
- Keep review blockers and named review status near report actions. Changed assumptions invalidate prior review. Demo outputs must never look approved or imply an approved rating or position size.
- Charts use Research Green for the principal series and neutral solid/dashed lines for comparisons. Direct labels, units, and line styles carry meaning without color. Use neutral-to-green sequential heatmaps with numeric cell labels.
- Historical price data without a supported series gets an unavailable state. Do not invent market histories or credible-looking figures to fill a composition.

### Loading, empty, and failure states

Loading skeletons match the final table, figure, or search-result dimensions so the page does not jump. Animate an overlay using transform and opacity, not element width. Include readable loading text for assistive technology; no circular spinner.

Compose empty states within the working surface: a small monochrome table or document illustration, a specific explanation, and one useful action. For example, “No verified transactions available” can lead to the relevant source workflow when implemented. Failure states retain the section heading, explain what could not load, and expose Retry when supported. Never fabricate a successful state.

## 5. Layout Principles

### Launch screen

Use a centered container up to 1320px wide with 32px desktop gutters. Inside it, place the left-aligned headline “Start with the company. Build the case.” alongside the company search in a `1.2fr 0.8fr` grid. The headline occupies the larger column; search aligns with the lower portion of the introduction. The search is the principal launch action; no competing promotional CTA.

For a Stitch variation using inline-image typography, insert one small monochrome financial-document visual between headline phrases, at approximately one line of type in height. It must occupy normal inline space, never overlap text, carry no invented financial data, and move below the headline on mobile. Omit it in dense model screens.

Below a full-width rule, show market indices as a single divided data strip, followed by an asymmetric research-workflow/environment section. Treat indices as adjacent data cells, not floating marketing cards. Data-mode notices remain conspicuous and match the actual state.

### Company workspace

Order the screen as global navigation, company identity and quote, research navigation, provenance context, then analysis. Use a maximum content width of 1480px with 24px desktop gutters. Keep company, currency, and data mode visible when moving between research sections.

Retain the project's research destinations: Overview, Markets, Financials, Estimates, Peers, Comps, Valuation, DCF, LBO, M&A, Risks, News, Filings, Model, Review, Report, and IRM Rating. Do not invent unrelated product areas.

Use CSS Grid for major sections. A `2fr 1fr` split suits analysis plus assumptions or review context; use a full-width table when comparison requires it. Spacing follows a 4px base: 4, 8, 12, 16, 24, 32, 48, and 64px. Avoid three equal card columns and percentage-based width calculations.

### Responsive behavior

- Below 960px, stack the launch headline and search; reduce gutters to 20px.
- Below 768px, collapse every multi-column content layout to one column, including index cells, metric summaries, and input groups. Use 16px page gutters.
- Replace the long desktop tab strip with a labeled section selector or accessible menu. Do not require sideways swiping to reach research sections.
- Reflow financial tables into labeled records or a period selector with one period visible at a time. Preserve row identity, units, provenance, and access to every period. Never simply clip columns or shrink text.
- No page or component horizontal scrolling on mobile. Wrap long identifiers and make grid children shrink safely.
- Keep tap targets at least 44px and body text 16px; dense table labels may be 14px. Scale headings with `clamp()`.
- Section gaps use `clamp(3rem, 8vw, 6rem)` on the launch screen; dense analysis uses 24–32px.
- Full-height shells use `min-height: 100dvh`. Content occupies normal document flow without overlapping text, charts, or controls. Intentional modal/popover layers are contained, dismissible, and never clip their own content.

## 6. Motion & Interaction

Motion communicates an action or a pending state. Use spring settings `stiffness: 100, damping: 20` where a spring engine already exists; otherwise use a restrained CSS ease such as `cubic-bezier(0.22, 1, 0.36, 1)`. Do not add an animation dependency just for this specification.

- Buttons and selections respond over 120–180ms with opacity or transform. Press feedback translates down 1px.
- Newly opened panels reveal with a 4px vertical translation and opacity over 180–240ms. Cascade initial sections at 35ms intervals, capped at 140ms total delay; do not repeatedly animate data refreshes or individual financial cells.
- Every actively pending component has a subtle loop state: skeleton shimmer or a small status-marker opacity pulse over 1.8–2.4 seconds. Stop the loop when work completes. Static controls and completed values do not pulse continuously.
- Animate only transform and opacity. Never animate top, left, width, height, financial values, or chart axes. Avoid noise filters; if ever used, keep them on fixed pseudo-elements.
- Under `prefers-reduced-motion: reduce`, remove loops, cascades, and translation; show the final state immediately and retain descriptive status text. Pause loops in hidden content.

## 7. Anti-Patterns (Banned)

- No emojis, custom cursors, neon glows, purple/blue neon styling, pure black `#000000`, oversaturated accents, or gradient headline text.
- No Inter, generic serif fonts, or serif typography anywhere in this software interface.
- No centered promotional hero, overlapping text/images, oversized rounded cards, three equal feature cards, or ornamental panels around every metric.
- No unlabeled icon-only actions, placeholder-only form labels, color-only status meaning, hover-only essential information, or hidden keyboard focus.
- No filler instructions such as “Scroll to explore,” “Swipe down,” bouncing chevrons, or decorative scroll arrows.
- No copywriting such as “Elevate,” “Seamless,” “Unleash,” or “Next-Gen.” Use direct labels such as “Open a company,” “Review assumptions,” and “Export report.”
- No generic fictional names such as John Doe, Acme, or Nexus. Use project-supported company labels; identify all sample financial content as demo.
- No invented precision, fake performance percentages, fabricated sources, or rounded metrics added for visual balance. Legitimate zeroes and round financial inputs remain valid when sourced or explicitly assumed.
- No broken remote stock-image links. Prefer self-contained monochrome SVG illustrations; no stock imagery is needed for core screens.
- No removal of data provenance, period basis, unavailable states, or review blockers to make a screen look cleaner.

## Stitch Generation Brief

Generate the requested VANTAGE screen using this document as the visual specification. Preserve the forest navigation, IBM Plex typography, single green accent, crisp table rules, and evidence-first hierarchy. Use real project labels and show the appropriate loading, unavailable, demo, or review state. Deliver both desktop and mobile compositions; mobile must preserve the workflow without horizontal overflow. Treat the screen as a financial research workstation, with restrained asymmetric composition on the launch page and stable numeric alignment inside models.

## 8. Interactive Universe Explorer

The launch page now includes a working company explorer, built from the existing 20-company local universe. Treat this as the central discovery surface. Its implementation lives in `js/views/explorer.js` and `css/explorer.css`; the rest of the workstation remains available through the selected company's research action.

### Composition and hierarchy

Follow the introduction with a left-aligned, two-line discovery heading: “Find the business. Then find the difference.” Place the actual coverage count on the right, separated with a fine vertical rule. Below it, use one white filter band with a charcoal top rule, then a compact results/watchlist/export strip.

On desktop, use a flexible analysis column and a 360px inspector, separated by 24px. The analysis surface contains the growth/profitability map and the company table. The inspector is white with a 3px Research Green top border and remains sticky below navigation. It contains a restrained two-letter issuer mark, identity, annual metrics, a revenue bar chart, expandable source notes, the next evidence-gathering step, and a primary “Open research workspace” action.

Keep quantitative graphics tied to the dataset. No decorative market curves, invented opportunity scores, analyst recommendations, or price targets. Use native text and data marks rather than promotional imagery.

### Filters and selection

- Search name, ticker, or sector; filter by sector, country, and data basis. Filters combine with AND logic.
- Sort by company name, annual revenue growth, or annual net margin. Missing metrics sort last. Never sort mixed currencies by raw monetary magnitude.
- Map and table share one selected company. Keyboard, pointer, and touch selection all update the inspector. If filters remove the selection, select the first remaining result; if none remain, show an explicit empty inspector.
- “Watchlist” filters to locally saved issuer IDs. The inspector's Watch/Saved button toggles membership. Persist only these IDs in local browser storage; do not imply cloud synchronization.
- Reset clears the search, filters, sort, and watchlist-only view without deleting saved companies.
- CSV export includes only matching rows, with issuer currency, source category, annual period, values, and ratios. It is an analysis input, not a reviewed investment report.

### Chart and evidence semantics

Map x = annual revenue growth (%), y = annual net income margin (%). Derive domains from visible observations with padding and include zero. Use thin neutral horizontal guides and labeled axes. Demo points are hollow; provider points are filled; selected points retain their source shape and gain an accent halo. Selection and keyboard focus expose the ticker label. The table provides the full accessible alternative for tightly clustered marks.

Growth uses the latest two annual observations separated by 300–430 days. Net margin uses net income and revenue from the same latest annual observation. Do not mix annual figures with LTM inputs, substitute missing figures with zero, or label demo histories as live fundamentals. A provider label does not imply filing verification. Display the annual period and issuer currency near the numbers; note that periods and sector economics can differ across the universe.

Revenue history bars show at most five available annual observations in issuer currency, with a zero baseline and readable year/value labels. Do not fill missing years. Source and calculation notes must explain the formulas, source provider, annual end date, and readiness limitations.

### Responsive and state behavior

Below 960px, place the inspector and analysis in one column. Selecting a company moves focus and scrolls to its inspector so touch users see the result. Below 768px, stack filters, metrics, and company records; keep chart axes readable with fewer ticks. Preserve all records and fields. Touch chart targets are 44px; the table remains available when marks overlap.

Provide explicit zero-results, empty-watchlist, unavailable-metric, and no-plottable-points states. Search updates counts without taking focus away from the field. Disable smooth scrolling and transitions for reduced motion. Do not loop animations on completed financial observations.
