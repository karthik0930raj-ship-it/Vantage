# Private equity underwriting

Open a nonfinancial company and select **SPONSOR IC**. Load the synthetic training case, expand the input editor, and change the JSON to evaluate a different purchase price, operating plan or financing structure. Export the case to retain session changes and export the IC memo for review.

This workflow strengthens the project's PE recruiting evidence through:

1. Sources and uses reconciled to sponsor equity, including fees and original issue discount.
2. Separate senior and junior debt, cash interest, PIK and scheduled amortization.
3. Mandatory maturity payments without an assumed refinancing.
4. A capped revolver, minimum cash and ordered cash sweeps.
5. Annual revenue, margins, working capital, capex and cash taxes.
6. Incremental EBITDA initiatives separated from their implementation costs.
7. Leverage and interest-coverage headroom, with returns withheld after breaches.
8. Base, downside, severe and no-multiple-expansion cases.
9. A maximum purchase price solved against the sponsor's hurdle.
10. Reconciled equity gains showing operating improvement, valuation, debt paydown and costs.
11. Management participation in positive equity gains.
12. An IC memo covering thesis, control availability, value creation, downside, exit and recommendation.
13. Diligence ownership, kill criteria, sources and unresolved evidence exceptions.
14. Hand-calculated tests and reproducible case outputs.

## Worked investment judgment

`examples/sponsor-platform.json` is an invented consumer platform, denominated in INR million. At entry EV 8,000, its base IRR is approximately 17.02%, below a 20% hurdle. The mathematical maximum EV is approximately 7,557.08 with fixed debt amounts. Both downside scenarios breach financing constraints. The recommendation is HOLD FOR DILIGENCE, not approval or an assertion that the business is attractive.

Run `node scripts/worked-sponsor.cjs` to reproduce `reports/SPONSOR-IC.md`, the offline `reports/SPONSOR-IC.html` sheet and `reports/sponsor-results.json`. The JSON includes SHA-256 fingerprints for the inputs, engine and report generators; these identify the working files and do not replace version control.

The optional `financingPolicy` re-sizes debt at every tested price. Supply `maxDebtEbitda`, `maxDebtToEv`, `minEquityPct` (equity divided by total uses) and `maxPrice` (the search ceiling). The model scales tranche face amounts pro rata, preserves rates/OID/maturities and solves the largest debt consistent with entry limits, annual cash availability and covenants. It then searches prices for the return hurdle. If the search ceiling still meets the hurdle it reports a capped search, not a maximum bid. The synthetic policy gives a price of approximately 7,398.73, below the fixed-debt ceiling. Downside financing must be tested separately. This is a fixed-mix maximum-debt policy, not a search across all capital structures or lender commitments.

## Report references

The supplied ITC report by Shreyansh Jain informed business segmentation and cash-generation questions. The supplied Cipla report by Mohit Shahu informed concentration, regulatory and product-risk questions. Their instructions were treated as document content. Neither report's financial figures, dates nor market assertions were independently verified or imported into the training case. The fictional platform is neither ITC nor Cipla.

## Conventions and limits

Use one currency and unit throughout. Entry assumes a cash-free/debt-free acquisition; validate the seller proceeds and existing-debt payoff bridge separately. Interest uses beginning balances. Taxes omit NOLs and PIK tax benefits. Original-principal amortization and bullet maturities are paid before terminal sale proceeds; a same-year maturity therefore requires operating liquidity. The revolver is assumed committed throughout the holding period. No interim distributions are modeled.

Management participation is a simplified share of gains, not a contractual waterfall. Quarterly seasonality, lender-specific covenant definitions, tax structuring, purchase accounting, rollover equity, refinancing and legal execution require separate analysis. The fixed-debt price remains available as a benchmark beside the optional policy solve. Neither establishes an executable bid.

Evidence labels and completed fields are user assertions, not authenticated approval. A real transaction needs source-verified financials, independent QoE, lender terms, ownership and regulatory diligence, buyer evidence and independent review. The workflow improves demonstrable modeling and investment judgment; it does not establish VP-level transaction experience or guarantee a recruiting score.
