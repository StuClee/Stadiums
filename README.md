# Stadium Performance Model

Monthly contract performance assessment for the Tātaki Auckland Unlimited stadiums maintenance contract (Go Media Stadium Mt Smart), built on the Schedule 1 Performance Model, the Performance Model Calculation Sheet Draft V4 (21 November 2026) and the Stadiums Maintenance Technical Specification (21 November 2026). FieldTurf NZ is the sample contractor.

## What it does

- **Dashboard**: for the month chosen in the top bar, the overall score, fee paid, abatement, rectification plan test, year to date score and incentive progress; charts of the overall score and fee by month; KPI results for the month; KPI results by month (heat map); event failures and deductions for the month; Part F escalation tests; fee and band totals; Save as PDF (landscape A4 monthly report).
- **Events**: the event calendar and the joint readiness sign-off scorecard for each event. Every event-scored standard is marked Pass or Fail with an observation. Each KPI's event score updates as you go. KPI-V is only scored at the first event after renovation.
- **Monthly**: the deduction log for the month (incidents, audit breaches, late or incomplete items, monthly measured standards), confirmed by the Principal's Representative, and Part F relief (not assessed) for any KPI.
- **Bands**: the annual band reconciliation (Part E) for every band in the specification, declared and reconciled by venue (pick a venue to enter its bands; All venues shows each venue's result and the contract total).
- **Model**: the 13 scored KPIs with base and monthly weightings (core sports turf 85%, KPI-GD Gardens 10%, KPI-HS Hard Surfaces 5%; KPI-U Usage Cameras is report only), scoring categories, score to fee table, escalation ladder and the full register of 169 performance standards with their targets and measurement methods.
- **Venues**: a top-bar selector for Go Media Stadium Mt Smart, North Harbour Stadium, Western Springs Stadium or All venues. Events, deductions, work orders, budgets and claim amounts carry a venue; the contract score and fee use all venues together, and each venue page shows a venue view. Older data is treated as Mt Smart.
- **Contract dashboard** (opens first): work completed, upcoming events and event history (Schedule 3, Appendix 1 merged with the Events page), the year plan with renovation windows, garden and hard surface programme months, key annual submissions and a Needs attention list.
- **Financials** menu: Summary (budget, spend, variance, commitments, year-end forecast, abatement and a Needs attention list), Budget (by price item and month), Claims (monthly claims from received to certified to paid, with the Monthly Performance Fee certified from the Performance Model), Work orders (quotes, approvals and variations with the cl. 46.7 response times) and Rate adjustments (cl. 51 and 52). Saved in this browser with the rest of the data; Export to Excel saves the summary, budget, claims and work orders.
- **Specifications** menu: the three contract schedules as magazine-style readers with search and links between them: **General spec** (Schedule 1), **Technical spec** (Schedule 2) and **Contract specific spec** (Schedule 3, including the Contract Performance Model).
- **Technical spec**: the full Stadiums Maintenance Technical Specification (Schedule 2, 21 November 2026) laid out like the design-led edition: contents cards, a section reader with a clause bar, each performance standard as a card, and a search box that finds standards (M1.4), clauses (8.3) or words in every clause, with the words highlighted. Standards link to the Model register and back.
- **Collapsible sections and pick lists** (Model overview, Monthly, Model, Setup): click a card heading to open or close it, or use Open all and Close all; the app remembers what was left open. Monthly deductions are entered by choosing the KPI, then the standard; Part F relief reasons come from a list (with Other for free text); the year to date list filters by KPI and status. The Model register filters by KPI, type and category. Weights can be shown for the year average or one month, and Setup can show the weightings grid one month at a time.
- **Specifications readers**: a Go to a section pick list beside the search box; contents groups and clauses open and close (clauses start closed, with Jump to a clause, Open all clauses and Close all); a clause reached from a search result or link opens by itself.
- **Help**: user manual for every tab, the scoring rules and common questions, with an Ask a question box. Typing shows the matching parts of the manual; Send question posts it to Netlify Forms (form `app-question`), or opens an email to Greenspace Consulting if forms are not enabled.
- **Setup**: contractor name, contract year, last month reported, condition trends, all fee and scoring settings, KPI base weightings and the monthly weightings grid, export to Excel, backup and restore (JSON), sample data.

Results are kept in the browser only and are not uploaded to Netlify. Use Export backup and Import backup to move them between people or computers.

## Scoring rules (same as the Calculation Sheet V4)

- Event score: each KPI with event-scored standards starts at 100 at every event and loses 20 points per failed standard (floor of zero).
- KPI result for a month: mean of the month's event scores (100 with no event) less confirmed deductions, capped at 30 points per standard. Category points: B breach (incident, audit or monthly measured) 10, D late or incomplete 5, G report only 0. KPI-U Usage Cameras standards are report only (U1.7 and U1.9 remain critical).
- Monthly weightings: each KPI's weight varies by month (Monthly Weights sheet), so seasonal work counts when it happens: KPI-V 7.5% in November and February only; KPI-GD 10% in August, November, February and May (3% otherwise); KPI-HS 5% in September, November, January, March and May (2% otherwise). The other core turf KPIs share the rest of each month in proportion to their base weights. A KPI at 0% in a month shows as Not scored this month.
- Overall score: weighted sum of KPI results using that month's weights, divided by the weights of the KPIs assessed (relief reallocates a KPI's weight).
- Fee: 90 or above pays 100%; below 90 the fee reduces 1% per full point, capped at 15%.
- Rectification plan: any event failure, any critical standard failure, or two consecutive months below 90.
- Escalation: three months below 90 in any rolling six; six in any twelve. Incentive: nine months at 95 or above with improving condition trends.
- Months after the last month reported are left blank.

## Deploy to Netlify via GitHub

1. Create a private GitHub repository (for example `stadium-performance-model`) and upload the contents of this folder to it (Add file > Upload files, drag everything in, Commit). Leave out `build_model.py`, `make_ts.py` and `ts.json` if you prefer; the site does not need them.
2. In Netlify: Add new site > Import an existing project > GitHub, choose the repository. No build settings are needed (`netlify.toml` publishes the folder as is).
3. Site configuration > Environment variables, add `SITE_PASSWORD` (any username works). Set this before sharing the URL.
4. Deploys > Trigger deploy so the variable takes effect. Later changes pushed to GitHub deploy automatically.

## Updating the model

`js/model.js` is generated by `build_model.py` from the Calculation Sheet V4 (Inputs, Monthly Weights, Standards Register, Band Reconciliation) and the Technical Specification standards tables (`ts.json`, made by `make_ts.py` from the specification Word file). Change the workbook or specification, then regenerate:

    python make_ts.py "Auckland Council Stadiums - Technical Specification 21.11.2026.docx" ts.json
    python build_model.py "Performance Model Calculation Sheet - Draft V4 21.11.2026.xlsx" ts.json js/model.js

The build finds the KPI, month and band rows by their labels, so KPIs can be added on the Inputs sheet without editing the script.

The Technical spec reads `spec.js`, made from the same `ts.json`; the General and Contract specific specs read `sched.js`, made from the Schedule 1 and 3 Word files:

    python make_spec_js.py ts.json spec.js
    python make_sched_js.py "Schedule 1 ... .docx" "Schedule 3 ... .docx" sched.js

Base and monthly weightings, thresholds and points can also be changed in Setup without regenerating. When the model version changes, any weightings saved in a browser are reset once to the new model weightings (a notice explains this); events, deductions and bands are kept.

## Files

- `index.html` app shell
- `css/app.css` styles (same system as the Enhanced Pruning Performance app, in TAU teal)
- `sched.js` Schedules 1 and 3 for the General and Contract specific spec readers (generated by `make_sched_js.py` and `make_sched_json.py`)
- `spec.js` the Technical Specification text for the Tech spec tab (generated by `make_spec_js.py`)
- `js/model.js` the performance model (KPIs, weightings, standards, categories, bands)
- `js/core.js` scoring rules (no DOM)
- `js/sample.js` illustrative FieldTurf NZ data, July to October 2026 (includes one Gardens deduction and one Hard Surfaces event failure)
- `js/app.js` user interface
- `netlify.toml` password gate and headers
- `netlify/edge-functions/auth.js`

## Updating the live site (21 November 2026 changes)

The GitHub repository keeps every file at the top level (no `js` or `css` folders), and its `index.html` refers to `app.css`, `model.js` and so on directly. Upload the changed files there: `index.html` (top-level version), `app.css`, `model.js`, `core.js`, `app.js`, `README.md`, and optionally `build_model.py`, `make_ts.py`, `ts.json`. Commit; Netlify redeploys automatically and the password stays as set.

## Questions from the Help tab

In Netlify: Project configuration > Forms, enable form detection, then redeploy once. Questions then appear under Forms > app-question; add an email notification there to receive them by email.
