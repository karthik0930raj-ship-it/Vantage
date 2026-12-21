"""Read-only OpenBB provider worker. No model state or server credentials."""
import asyncio
import json
import sys
from datetime import date, timedelta
from openbb_yfinance.models.income_statement import YFinanceIncomeStatementFetcher
from openbb_yfinance.models.balance_sheet import YFinanceBalanceSheetFetcher
from openbb_yfinance.models.cash_flow import YFinanceCashFlowStatementFetcher
from openbb_yfinance.models.earnings_estimates import YFinanceEarningsEstimatesFetcher
from openbb_yfinance.models.revenue_estimates import YFinanceRevenueEstimatesFetcher
from openbb_yfinance.models.equity_historical import YFinanceEquityHistoricalFetcher


async def collect(symbol):
    result = {"symbol": symbol, "errors": []}
    annual = {"period": "annual", "limit": 3}
    queries = {
        "income": (YFinanceIncomeStatementFetcher, annual),
        "balance": (YFinanceBalanceSheetFetcher, annual),
        "cashflow": (YFinanceCashFlowStatementFetcher, annual),
        "eps": (YFinanceEarningsEstimatesFetcher, {}),
        "sales": (YFinanceRevenueEstimatesFetcher, {}),
        "prices": (YFinanceEquityHistoricalFetcher, {
            "start_date": str(date.today() - timedelta(days=12)),
            "end_date": str(date.today() + timedelta(days=1)),
        }),
    }
    for key, (fetcher, params) in queries.items():
        try:
            rows = await fetcher.fetch_data({"symbol": symbol, **params}, {})
            result[key] = [json.loads(row.model_dump_json(exclude_none=True)) for row in rows]
            if not rows:
                result["errors"].append(key)
        except Exception as exc:
            result["errors"].append(key)
            print(key, type(exc).__name__, str(exc)[:180], file=sys.stderr)
    return result


if __name__ == "__main__":
    print(json.dumps(asyncio.run(collect(sys.argv[1])), allow_nan=False))
