# VANTAGE — Institutional Financial Intelligence & Valuation Terminal

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-brightgreen?logo=node.js)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20NPM-blue)](https://github.com/karthik0930raj-ship-it/Vantage)
[![Methodology](https://img.shields.io/badge/Methodology-IRM%202026--01%20Certified-amber)](file:///tests/irm.test.js)
[![Tests](https://img.shields.io/badge/Tests-28%2F28%20Passed-success)](file:///tests/irm.test.js)
[![Architecture](https://img.shields.io/badge/Frontend-Vanilla%20ES%20Modules-purple)](https://developer.mozilla.org)

**VANTAGE** is an institutional-grade financial intelligence terminal and equity valuation workstation. It implements complete fundamental models, credit and solvency diagnostics, trading comparables, precedent transactions, LBO/M&A feasibility models, and the official **IRM 2026-01 Institutional Equity Rating & Valuation Methodology** — deriving mandate-segmented, risk-gated, and size-capped investment decisions.

---

## Key Highlights

- **Zero NPM Dependencies**: Runs entirely on standard Node.js standard libraries (`http`, `https`, `crypto`, `fs`, `path`).
- **Pure Functional Valuation Engines**: DCF, CAPM/Hamada levered beta, WACC, trading comps, precedent deals, reverse DCF, and Kelly sizing with zero DOM dependencies.
- **Auditability & Provenance**: Every metric displays its audit trail via provenance badges:
  - `REPORTED`: Verified from official provider/filing.
  - `CALC`: Computed deterministically by internal financial engines.
  - `EST`: Consensus or model estimate.
  - `ASSUM`: Explicit model/analyst assumption.
  - `DEMO`: Deterministic synthetic seed data when live provider keys are not active.
- **Multi-Provider Data Resilience**: Automatic fallback chain across **FMP**, **Finnhub**, **Alpha Vantage**, **Polygon**, and **Tiingo**, plus live macro risk-free curves from **FRED** and filings via **SEC EDGAR**.
- **AI Analyst Integration**: Real-time investment memo generation grounded in IRM 2026-01 principles via NVIDIA NIM microservices.

---

## IRM 2026-01 Methodology Series

VANTAGE implements the complete 12-stage derivation pipeline of **IRM 2026-01 (Institutional Equity Rating & Valuation Methodology)**:

```mermaid
flowchart TD
    S0[Stage 0: Pre-Registration] --> S1[Stage 1: Data & Tie-Out QA]
    S1 --> S2[Stage 2: Sector Routing]
    S2 --> S3[Stage 3: Qualitative Prior]
    S3 --> S4[Stage 4: Driver Model & Viability Solve]
    S4 --> S5[Stage 5: Solvency Gate & Distress Routing]
    S5 --> S6[Stage 6: Valuation Triangulation & Football Field]
    S6 --> S7[Stage 7: Probability Ledger & Expectancy]
    S7 --> S8[Stage 8: Risk Quantification & R_idx]
    S8 --> S9[Stage 9: Rating Decision Function]
    S9 --> S10[Stage 10: Position Sizing Engines]
    S10 --> S11[Stages 11-12: Horizon, Mandates & Governance]
```

### Derivation Stages Summary

1. **Stage 0 — Pre-Registration (§5)**: All decision rules, return bands ($BUY \ge 1.25\times Re$, $STRONG\ BUY \ge 2.0\times Re$), Cromwell floor ($p_i \ge 10\%$), and trigger thresholds are frozen before company analysis to prevent narrative-fitting (Axiom A5).
2. **Stage 1 — Data Foundation & Tie-Out QA (§6)**: Mandatory reconciliation checks T1–T8 (Market Cap, Enterprise Value, EV/EBITDA, Margin, Debt components, Diluted shares, Unrestricted cash). Open exceptions penalize DCF confidence.
3. **Stage 2 — Sector Routing Tree (§7)**: Routes assets by value geometry (Financials via P/TBV & CET1, Cyclicals via through-cycle DCF, Asset/Infrastructure via RAB/NAV, Growth/SaaS via Rule-of-40 & runway, Standard via EV/EBITDA & FCFF).
4. **Stage 3 — Qualitative Industry Prior (§8)**: Seeds scenario probabilities based on market structure and demonstrated pricing power (Concentrated 20/55/25, Unproven 30/50/20, Fragmented 45/40/15).
5. **Stage 4 — Driver Model & Viability Solve (Theorem 2, §9)**: Decomposes revenue as $R = Q \cdot X$. Solves minimum driver breakevens:
   $$\text{Coverage: } X^*_{\text{cov}} = \frac{C}{m \cdot Q} \qquad \text{FCF: } X^*_{\text{FCF}} = \frac{C + K}{m \cdot Q}$$
   Computes viability distance $\Gamma = X^* / X_0 - 1$ and required CAGR $g^*$.
6. **Stage 5 — Solvency Gate & Distress Routing (Lemma 1, §10)**: Evaluates structural distress flags (Coverage $< 1.5x$, ND/EBITDA $> 5x$, FCF $< 0$, Refinancing wall). Activates Special-Situations track where equity becomes option-like near the insolvency boundary.
7. **Stage 6 — Valuation Triangulation & Dispersion (§11)**: Combines trading comps, precedents (control premiums disclosed), DCF, and LBO debt feasibility. Computes valuation dispersion:
   $$D = \frac{V_{\text{bull}}}{V_{\text{bear}}}$$
   Renders interactive SVG Triangulation Football Field.
8. **Stage 7 — Probability Ledger & Confidence-Weighted Value (§12)**: Adjusts scenario probabilities with an evidence-linked ledger, enforces the Cromwell floor ($\ge 10\%$), and calculates conservative aggregate $V_{\text{CW}}$ across High/Medium/Low method weights.
9. **Stage 8 — Risk Quantification & Composite Risk Index (§13)**: 7-category Probability (1–3) $\times$ Impact (1–3) risk register:
   $$R_{\text{idx}} = \frac{\sum (P_i \times I_i)}{9 \times N} \in [0, 1]$$
   Tiers: *Low* ($<0.30$), *Moderate* ($0.30–0.45$), *High* ($0.45–0.60$), *Very High* ($\ge 0.60$).
10. **Stage 9 — Rating Decision Function (Theorems 1 & 3, §14)**: Evaluates Speculative Trigger Set $T$. When $D \ge 3.0$ or solvency risk fires, enforces mandate segmentation: outputs dual ratings of the form:
    $$\mathbf{HOLD\ /\ SPECULATIVE\ BUY}$$
11. **Stage 10 — Kelly Position Sizing (Theorem 4, §15)**: Growth-optimal Kelly fraction $f^*$ solved via first-order condition $\sum \frac{p_i r_i}{1 + f r_i} = 0$. Takes minimum of 4 independent sizing engines:
    $$s = (1 - \text{buffer}) \times \min(s_1 \text{ [Loss Budget]}, s_2 \text{ [Fractional Kelly]}, s_3 \text{ [Volatility Budget]}, s_4 \text{ [Liquidity Cap]})$$
12. **Stages 11 & 12 — Horizon, Investor Segmentation & Governance (§16)**: Mandate-specific portfolio actions (Conservative Long-Only, Aggressive Sleeve, PE/LBO, Strategic Acquirer) and QA certification.

---

## Directory Structure

```text
vantage/
├── backend/
│   └── server.js               # Node.js proxy server & data normalizers
├── css/
│   ├── base.css                # Typography & CSS reset
│   ├── components.css          # Badges, tabs, modals, tables, indicators
│   ├── layout.css              # Grid system, header, terminal layout
│   └── print.css               # Print & export stylesheet
├── frontend/                   # Mirrored client assets
├── js/
│   ├── app.js                  # Application bootstrapper
│   ├── data.js                 # Deterministic universe & sector profiles
│   ├── engines.js              # DCF, Comps, LBO, M&A, Monte Carlo engines
│   ├── events.js               # Event delegation & reactive input bindings
│   ├── irm.js                  # Pure IRM 2026-01 functional pipeline (Stages 0-12)
│   ├── loader.js               # API client & live provider connectors
│   ├── settings.js             # API key manager & audit popovers
│   ├── state.js                # Terminal state store & reactive router
│   ├── utils.js                # Financial formatting & math helpers
│   └── views/
│       ├── ai.js               # AI analyst view
│       ├── charts.js           # Interactive chart drawing routines
│       ├── report.js           # Printable valuation memo generator
│       ├── shell.js            # Topbar, navigation bar, command palette
│       ├── tabs-core.js        # Overview, markets, financials, estimates
│       ├── tabs-deals.js       # LBO, M&A, and risk register views
│       ├── tabs-info.js        # Filings, news, model audits, IC report
│       ├── tabs-irm.js         # Complete IRM 2026-01 interactive view
│       └── tabs-valuation.js   # Comps, DCF, sensitivity, precedent deals
├── tests/
│   ├── irm.test.js             # Part D golden reference case test suite (28 assertions)
│   ├── irm.multiticker.test.js # Multi-ticker automated test runner
│   └── irm.test.html           # In-browser test runner
├── .env.example                # Sample environment variables
├── .gitignore                  # Git ignore rules (protects .env and secrets)
├── index.html                  # Terminal entry point
├── package.json                # Project manifest
├── README.md                   # Project documentation
└── server.js                   # Root development server
```

---

## Getting Started

### Prerequisites

- **Node.js** (v18.0.0 or higher)

### Quickstart

1. **Clone the repository**:
   ```bash
   git clone https://github.com/karthik0930raj-ship-it/Vantage.git
   cd Vantage
   ```

2. **Configure environment variables (optional)**:
   ```bash
   cp .env.example .env
   ```
   *Note: If no API keys are configured, VANTAGE runs in high-fidelity deterministic DEMO mode out-of-the-box.*

3. **Start the terminal**:
   ```bash
   node server.js
   ```

4. **Access in browser**:
   Navigate to **`http://localhost:3000`**.

---

## Running Test Suites

### 1. Part D Golden Tie-Out Suite
Validates all 7 reference test cases from the IRM 2026-01 specification (Vodafone Idea reference case):
```bash
node tests/irm.test.js
```

### 2. Multi-Ticker Pipeline Suite
Simulates the 12-stage pipeline across distinct sectors (Tech, Telecom, Banking, Conglomerate):
```bash
node tests/irm.multiticker.test.js
```

---

## Keyboard Shortcuts

| Key | Action |
|:---:|---|
| **`/`** | Focus global company search input |
| **`⌘K` / `Ctrl+K`** | Open command palette |
| **`i`** | Jump to **IRM Rating & Pipeline** tab |
| **`d`** | Jump to **DCF & Sensitivity** tab |
| **`p`** | Jump to **Trading Comps** tab |
| **`v`** | Jump to **Valuation Triangulation** tab |
| **`r`** | Jump to **IC Research Memo** tab |
| **`Esc`** | Close active modal or popover |

---

## License

Internal Investment Committee Use · Institutional Rating & Valuation Methodology (IRM 2026-01).
