"""Exercise report routes against stub PostgREST, without production writes."""
import ast
from datetime import date, timedelta
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

SOURCE = ast.parse((Path(__file__).parents[1] / "api.py").read_text())
FUNCTIONS = [
    n for n in SOURCE.body if isinstance(n, ast.FunctionDef)
    and n.name in {"fetch_all", "get_terminal_report", "get_coverage"}
]


class Select:
    """Mimics filtering before pagination and a two-row server response cap."""

    def __init__(self, rows):
        self.rows = rows
        self.filters = {}
        self.windows = []

    def select(self, fields):
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def order(self, key):
        self.rows = sorted(self.rows, key=lambda row: row[key])
        return self

    def gte(self, key, value):
        self.min_date = value
        return self

    def range(self, start, end):
        self.windows.append(start)
        self.start = start
        return self

    def execute(self):
        matching = [r for r in self.rows
                    if all(r.get(k) == v for k, v in self.filters.items())
                    and r["report_date"] >= getattr(self, "min_date", "")]
        return SimpleNamespace(data=matching[self.start:self.start + 2])


class TerminalReadsTests(unittest.TestCase):
    def setUp(self):
        self.report_date = date.today().isoformat()
        self.quotes = [
            dict(market="New York", market_type="terminal",
                 commodity_type="fruits", report_date=self.report_date,
                 row_hash=str(i), price_low=19 + i)
            for i in range(5)
        ]
        self.other = [
            dict(self.quotes[0], row_hash="boston", market="Boston"),
            dict(self.quotes[0], row_hash="veg", commodity_type="vegetables"),
            dict(self.quotes[0], row_hash="shipping", market_type="shipping_point"),
            dict(self.quotes[0], row_hash="old", report_date="1999-01-01"),
        ]
        self.select = Select(self.quotes + self.other)
        self.db = Mock()
        self.db.table.return_value = self.select
        app = FastAPI()
        ns = dict(app=app, supabase=self.db, TABLE="produce_prices", log=Mock(),
                  HTTPException=HTTPException, date=date, timedelta=timedelta)
        exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), "api.py", "exec"), ns)
        self.client = TestClient(app)

    def test_scoped_report_filters_before_paging_and_preserves_every_quote(self):
        result = self.client.get("/reports/terminal", params={
            "date": self.report_date, "market": "New York", "category": "fruits",
        })
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), self.quotes)
        self.assertEqual(self.select.filters, {
            "market_type": "terminal", "report_date": self.report_date,
            "market": "New York", "commodity_type": "fruits",
        })
        self.assertEqual(self.select.windows, [0, 2, 4, 5])

    def test_original_date_only_request_returns_all_terminal_categories_and_markets(self):
        result = self.client.get("/reports/terminal", params={"date": self.report_date})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), self.quotes + self.other[:2])

    def test_coverage_aggregates_without_fetching_quote_pages(self):
        want = [{"market": "New York", "latest_date": self.report_date, "rows": 6}]
        self.db.rpc.return_value.execute.return_value.data = want
        result = self.client.get("/reports/coverage?lookback_days=14")
        self.assertEqual(result.json(), want)
        self.db.rpc.assert_called_once_with("terminal_report_coverage", {
            "since_date": (date.today() - timedelta(days=14)).isoformat(),
        })
        self.db.table.assert_not_called()

    def test_coverage_supports_api_rollout_before_database_migration(self):
        error = RuntimeError("function not found in schema")
        error.code = "PGRST202"
        self.db.rpc.return_value.execute.side_effect = error
        result = self.client.get("/reports/coverage?lookback_days=14")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), [
            {"market": "Boston", "latest_date": self.report_date, "rows": 1},
            {"market": "New York", "latest_date": self.report_date, "rows": 6},
        ])

    def test_database_timeout_remains_an_error_without_a_second_expensive_scan(self):
        self.db.rpc.return_value.execute.side_effect = TimeoutError("database timed out")
        result = self.client.get("/reports/coverage?lookback_days=14")
        self.assertEqual(result.status_code, 500)
        self.db.table.assert_not_called()
