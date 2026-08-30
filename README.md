# HVAC Engineering Selection Platform — Catalog-driven V2

## Current baseline
The existing Square Diffuser interface and engineering behavior are preserved. The platform now starts with **Catalogs** as step 1. The selected catalog controls its applications, performance data and product-specific rules before the Selection Engine is run.

## Catalogs currently loaded
- Zamzam / Square Diffuser — Square Ceiling Diffuser, 4-Way — legacy catalog preserved.
- Round Ceiling — Supply — built from the supplied catalog images: application/NC table, general sound table, and 9-size × 10-velocity performance table (90 points).
- Zamzam — Linear Slot Diffuser — integrated from the supplied Linear Slot catalog data.

**Round Return is not populated in this build because no Return Air performance table was supplied in the latest images.** No values are invented.

## Shared project rules
- 1 inch = 25 mm
- Known sheet width: maximum physical neck = sheet width − 50 mm
- General airflow tolerance = ±50 CFM for every catalog and selection method
- Vk project tolerance = +50 FPM, but only when the selected catalog/application publishes an application Vk limit
- Throw is displayed and not used as a hard reject without a room/throw requirement
- Pressure is displayed and is not a general hard reject

## Round Supply source handling
- Performance table: 6, 8, 10, 12, 14, 16, 18, 20, 24 in at 300–1600 FPM.
- Application table: 36 published area/application rows with NC ranges.
- Application NC maximum is taken from the upper end of each published range.
- The supplied general sound table is stored as catalog reference data. Its printed velocity labels include an overlapping/reversed `700–600` entry; this is preserved rather than silently corrected.
- No application-specific Vk limit is invented where the source does not publish one. NC remains the hard sound constraint for those applications.

## Golden tests
- Square Diffuser: 500 CFM + Private Office -> 15x15 @ 500 CFM / 800 FPM
- Square Diffuser: 700 CFM + Private Office -> 18x18 @ 720 CFM / 800 FPM
- Square Diffuser: 600 mm sheet -> target maximum neck = 550 mm
- Round Supply: 640 CFM + Private Rooms -> 14 in @ 640 CFM / 600 FPM / NC24
- Round Supply: sheet-width filtering
- Product-specific application isolation

## Deployment
Static hosting is supported through GitHub Pages, Cloudflare Pages, or similar. The UI loads `data/catalogs.json` and `engine/selection-engine.js` as static assets.


## Linear Slot integrated selection
- Inputs: Airflow (CFM or L/s) + Application/Design Criterion + Available Length (mm).
- Available length is converted to ft and used to calculate `Required CFM/ft = Total CFM / Length(ft)`.
- Linear Slot converts the ±50 CFM total-airflow tolerance to an allowable CFM/ft range using the available length.
- WID priority is 3/4" → 1".
- Slot priority is 1 → 2 → 3 → 4, with a hard project maximum of 4 slots even though the manufacturer table contains up to 8.
- Selection method controls NC/Vk: Rule 1 = Vk ≤ 850 FPM and NC ≤ 25; Rule 2 = Vk 850–2000 FPM and NC 25–45; Application mode uses the catalog application criteria.
- Vk is read directly from the manufacturer table; no unsupported universal Vk↔NC equation is used.
- Maximum single-unit length is 2800 mm; longer runs are treated as multiple units for butt joining.


## Selection criteria and airflow tolerance (v2.2.0)
- Choose exactly one method: Application, Rule 1, or Rule 2.
- Rule 1: **Vk ≤ 850 FPM** and **NC ≤ 25**.
- Rule 2: **Vk 850–2000 FPM** and **NC 25–45**.
- General airflow tolerance: **±50 CFM** across all catalogs.
- When a rule is selected, the Application field is hidden and ignored.
- Linear Slot selection applies the same hard cap and keeps the existing NC ≤ 25, WID priority, slot limit, and CFM/ft tolerance rules.
