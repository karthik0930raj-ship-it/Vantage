# MSFT terminal-value exception review

**NO RATING — generic defaults; company-calibrated underwriting required.**

Exact-state SHA-256: `e1194590f1e941c352d62902fa8559d4e4dcff57ed1e77fbb768bd376171b549`. Independent human review: **NOT PERFORMED**.

The stored five-year linked model is reproduced below. The WACC points include the requested 7.3–7.8% range and 8.3%/9.3% comparisons. None is presented as the correct MSFT WACC. Values are enterprise values in USD billions; no share-price target is calculated.

| Terminal basis | WACC | TV / EV | TV / FY2031E EBITDA | EV ($bn) | >65% trigger |
|---|---:|---:|---:|---:|---|
| Unnormalized last-year FCFF | 7.30% | 84.52% | 7.54× | 2094.89 | BREACH |
| Normalized ROIC 10% | 7.30% | 89.05% | 11.22× | 2960.71 | BREACH |
| Normalized ROIC 15% | 7.30% | 90.29% | 12.83× | 3337.36 | BREACH |
| Normalized ROIC 20% | 7.30% | 90.80% | 13.63× | 3525.68 | BREACH |
| Unnormalized last-year FCFF | 7.80% | 82.91% | 6.75× | 1869.32 | BREACH |
| Normalized ROIC 10% | 7.80% | 87.84% | 10.06× | 2627.13 | BREACH |
| Normalized ROIC 15% | 7.80% | 89.19% | 11.49× | 2956.79 | BREACH |
| Normalized ROIC 20% | 7.80% | 89.76% | 12.21× | 3121.61 | BREACH |
| Unnormalized last-year FCFF | 8.30% | 81.32% | 6.12× | 1686.43 | BREACH |
| Normalized ROIC 10% | 8.30% | 86.64% | 9.11× | 2357.06 | BREACH |
| Normalized ROIC 15% | 8.30% | 88.11% | 10.41× | 2648.78 | BREACH |
| Normalized ROIC 20% | 8.30% | 88.73% | 11.06× | 2794.65 | BREACH |
| Unnormalized last-year FCFF | 9.30% | 78.26% | 5.15× | 1408.05 | BREACH |
| Normalized ROIC 10% | 9.30% | 84.28% | 7.66× | 1946.89 | BREACH |
| Normalized ROIC 15% | 9.30% | 85.97% | 8.76× | 2181.29 | BREACH |
| Normalized ROIC 20% | 9.30% | 86.68% | 9.30× | 2298.49 | BREACH |

## What the normalization does

Normalized next-year FCFF = terminal NOPAT × (1 − growth / ROIC). Total reinvestment is allocated between change in operating working capital and net capex; capex = D&A + reinvestment − ΔNWC. The 10%, 15% and 20% ROIC cases are a sensitivity range, not a company estimate. Final forecast operating ratios are held for this comparison. Lowering reinvestment can increase terminal value and concentration; it does not cure an unsupported terminal assumption. See [Damodaran, growth and reinvestment](https://pages.stern.nyu.edu/adamodar/New_Home_Page/valquestions/a11.htm).

## Evidence required before a company conclusion

- Risk-free rate: dated USD maturity reference; ERP: dated methodology and market; beta: estimation window, benchmark and leverage treatment; borrowing cost: current instrument yields/spreads, not book interest/debt. Reconcile market capital weights and cash/debt treatment. The app accepts source-linked discountRate records; it does not infer them from a credit label.
- Terminal ROIC, EBIT margin, tax and replacement/expansion investment must follow a company-specific operating and capital-capacity build. Capex = D&A is not imposed. Microsoft’s [FY2026 filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) discusses elevated property/equipment investment; a steady-state assumption needs a supported transition.
- Calendarized, economically justified peer multiples are missing. TV-implied multiples are shown, but a peer-median sanity check remains UNAVAILABLE. The four incompatible observations remain quarantined.
- A separate human must inspect the packet, repeat the calculations, assess these assumptions and retain a dated response identifying this state hash. The response template is empty by design.

## Reproduce and review

`node scripts/review-msft-terminal.cjs` reproduces this report and the packet. `node scripts/verify-review-packet.cjs reports/MSFT-REVIEW-PACKET.json` verifies its embedded state hash. Verification proves internal byte consistency only, not source truth, reviewer identity or independent approval. Complete a copy of `MSFT-REVIEW-RESPONSE.template.json`; retain it outside the preparer’s control. No second-person review has been simulated.

Current provider retrieval failed; these are stored artifacts, not freshly observed financial or market data.
