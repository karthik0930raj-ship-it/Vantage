# Capital evidence and applied NTM comparables

Real-company valuation now requires a dated capital register. Provider debt, cash and weighted-average EPS shares remain screening observations; they do not prove that optional claims or dilution are zero. The COMPS page separates screen candidates from the approved NTM method and displays every applied claim and dilution adjustment.

## Capital register

Merge the `capitalStructure` object from [the fictional schema example](../examples/capital-comps-schema.json) into the issuer's REVIEW dossier, replacing its sources and amounts. This example describes a data schema; it is not a real-company case or independently verified evidence. All monetary amounts use actual valuation-currency units and shares use share units. Header `asOf` must equal `valuationDate`; currency must equal a known three-letter issuer valuation currency, and sector classification must be available. Known statement-currency mismatches block application. Missing currency or classification is never replaced with USD or Software. Supporting records marked unavailable, unknown, incomplete or pending cannot qualify merely because an old numerical value remains.

- `commonShares`: sourced point-in-time common shares. Never substitute weighted-average EPS shares.
- `instrumentUniverse`: source and rationale confirming that the instrument list is complete, including an explicit supported absence when `instruments` is empty.
- `instruments`: each option, warrant, RSU or convertible has a unique ID, source and rationale. Options/warrants require units and exercise price; RSUs require units. Convertibles require face amount and explicit `DEBT` or `IF_CONVERTED` treatment. If converted, conversion price must be positive and at or below the reference share price. Cash-settled, capped-call, contingent or hybrid terms need a separately reviewed model; do not force them into the simple share-settled path.
- `claims`: debt, cash, restricted cash, preferred securities, minority interests, pension deficit, lease adjustment and nonoperating assets all require source references, rationale and nonnegative amounts. Explicit sourced zero differs from unknown. Debt and cash must reconcile to the reference accounts; a source correction must precede an inconsistent replacement.
- A noncore claim can instead use `status: "IMMATERIAL"`, `upperBound`, `sourceId` and rationale. A sourced `materialityPolicy` must set the aggregate permitted upper bound. Such exceptions are explicitly assumed zero within a disclosed bound, never certified zero. Debt and cash cannot use this exception.

The valuation share bridge is:

`Diluted shares = common shares + Σ options/warrants × max(0, 1 − exercise price / reference price) + RSUs + Σ converted face / conversion price`

`Net claims = reported debt − if-converted principal − (cash − restricted cash) + preferred + minorities + pension deficit + lease adjustment − nonoperating assets`

An if-converted instrument adds shares and removes its principal from claims once. Out-of-the-money convertibles remain debt under this implementation. Options/warrants use the observed reference price for the treasury-stock method; no exercise proceeds are also added to cash. This is a valuation dilution convention, not a GAAP diluted-EPS calculation or a scenario-specific conversion waterfall. Nonoperating assets must exclude cash already deducted; lease adjustment must contain only a reviewed incremental amount, avoiding amounts already inside reported debt. The rationale must explain these classifications.

## Peer approval and NTM application

Each peer in the subject dossier needs `status: "APPROVED"`, `asOf` equal to the valuation date, a registered `sourceId`, a rationale, material differences, and explicit economic assessments of `revenueMix`, `growth`, `margins`, `returns` and `accounting`. A candidate record, business-mix overlap or similar market capitalization never grants approval. The illustrative peer approval in the schema must be replaced with actual analysis; it is not evidence about a real peer.

Each peer also needs its own complete capital dossier and fresh currency-verified consensus. Raw provider consensus can identify `source: "fmp"`; manual consensus must reference its own issuer dossier's source register. The subject needs the same inputs. The comparison date must match the subject valuation date, capital-register date and peer-approval date; fresh current quotes cannot silently revalue an older approved dossier. Both quote retrieval time and the actual provider trade timestamp (`quoteAsOf`) must be known, not future-dated, and no older than seven days. A fresh retrieval does not refresh an old trade. Missing/future/stale trade timestamps, stale consensus, missing currency or missing two adjacent annual estimate periods withhold the NTM method. Different fiscal year ends are calendarized to the same next-twelve-month horizon rather than excluded solely for differing annual dates.

At least two approved, fully evidenced peers are required **for each applied metric**. This is a minimum arithmetic gate; a two-name set is thin and must be expanded for a robust conclusion. Missing approved NTM inputs never fall back to historical or unapproved candidate medians.

`NTM metric = first future FY estimate × days to its year end / FY interval + next FY estimate × remaining weight`

Annual calendarization assumes uniform within-year seasonality. Seasonal issuers require quarterly consensus and a separately reviewed calendarization. EV multiples use market value of valuation-diluted shares plus the matching claims bridge; if-converted debt cannot remain in claims while converted shares enter equity. Applied EV/EBITDA and EV/revenue multiply the **subject NTM** EBITDA and revenue; equity then deducts the same claims bridge and divides by the same diluted shares. Applied P/E multiplies subject NTM EPS, producing a per-share equity value directly. Financial institutions do not receive EV/revenue or EV/EBITDA values.

Source-linked records validate completeness and arithmetic, not source authenticity, legal interpretation or investment judgment. Investment ratings remain withheld pending independent underwriting and validation. Explicit DEMO companies and untagged pure-engine arithmetic inputs retain diagnostic behavior; they do not bypass the real-company evidence requirements.

Verification: `node tests/capital-comps.test.js` independently checks the treasury-stock calculation, if-converted double-count prevention, missing claims, bounded exceptions, source/date gates, approved NTM application and exclusion of a high-multiple unapproved outlier.
