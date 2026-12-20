"""Offline tests. Run check_mysql.py separately to check MySQL integration."""
from datetime import date
from decimal import Decimal
from unittest.mock import Mock, patch
from unittest import TestCase
import json
import os
import db
import ledger
import app
import hashlib


class TestRecovery(TestCase):
    def test_only_digest_in_database(self):
        con = Mock()
        with patch("app.time", return_value=100):
            issued = app.issue_code(con, 17)
        raw = issued["code"].replace("-", "")
        self.assertRegex(raw, "^[A-Z2-7]{32}$")
        self.assertNotIn(raw, str(con.execute.call_args_list))
        self.assertEqual(con.execute.call_args.args[1],
                         (17, hashlib.sha256(raw.encode()).hexdigest(), 100 + app.CODE_LIFETIME))

    def test_unknown_expired_malformed_have_same_response_and_no_writes(self):
        code = "A" * 32
        digest = hashlib.sha256(code.encode()).hexdigest()
        failures = set()
        for row, stored, supplied in [
                (None, None, code),
                ({"id": 7}, None, code),
                ({"id": 7}, {"code_hash": digest, "expires": 100}, code),
                ({"id": 7}, {"code_hash": digest, "expires": 101}, "B"*32),
                ({"id": 7}, {"code_hash": digest, "expires": 101}, None)]:
            con = Mock()
            con.execute.side_effect = [db.Result([r] if r else [], 1, None) for r in (row, stored)]
            with patch("app.time", return_value=100), self.assertRaises(app.Problem) as error:
                app.reset_password(con, {"username":"alex", "password":"a test password!", "code":supplied})
            failures.add((error.exception.code, error.exception.message))
            self.assertTrue(all(c.args[0].startswith("SELECT") for c in con.execute.call_args_list))
        self.assertEqual(len(failures), 1)
        self.assertEqual(failures.pop()[0], 403)

    def test_recovery_attempt_limit(self):
        con = Mock()
        con.execute.return_value.fetchone.side_effect = [{"total":0}, {"total":5}]
        with self.assertRaises(app.Problem) as error:
            app.limit_attempts(con, "127.0.0.1", "FromMobile")
        self.assertEqual(error.exception.code, 429)
        self.assertNotIn("FromMobile", str(con.execute.call_args_list))


def expense(**kw):
    return dict({"description":"Milk", "category":"Groceries", "spent_on":"2026-12-31",
                 "amount":"99"}, **kw)


class TestLedger(TestCase):
    def test_whole_rupees(self):
        self.assertEqual(ledger.to_rupees("125"), 125)
        self.assertIsInstance(ledger.to_rupees("9"), int)

    def test_invalid_amounts(self):
        for value in ("0", "-1", "125.50", "10.00", "0.01", "1e8", None, 8.5, "10000000"):
            with self.subTest(value=value), self.assertRaises(ledger.Invalid):
                ledger.to_rupees(value)

    def test_invalid_entries(self):
        for row in (expense(spent_on="2026-02-29"), expense(category="Missing"),
                    expense(description=" "), expense(spent_on="20261201")):
            with self.assertRaises(ledger.Invalid):
                ledger.save(None, 1, row)

    def test_periods(self):
        self.assertEqual(ledger.bounds("2024-02"), (date(2024,2,1), date(2024,3,1)))
        self.assertEqual(ledger.bounds("2026-12")[1], date(2027,1,1))
        self.assertEqual(ledger.bounds("2026"), (date(2026,1,1),date(2027,1,1)))
        for period in ("2025-13", "2011-00", "2025-1", "abc"):
            with self.assertRaises(ledger.Invalid):
                ledger.bounds(period)

    def test_bound_insert(self):
        con = Mock()
        con.execute.return_value.lastrowid = 34
        row = expense(description="Sam's book")
        self.assertEqual(ledger.save(con, 7, row), 34)
        query, args = con.execute.call_args.args
        self.assertNotIn(row["description"], query)
        self.assertEqual(query.count("%s"), 5)
        self.assertEqual(args, ("2026-12-31", "Groceries", "Sam's book", 99, 7))

    def test_owner_required_for_edit_and_delete(self):
        con = Mock()
        con.execute.return_value = db.Result([],0,None)
        with self.assertRaises(ledger.Invalid):
            ledger.save(con, 4, expense(id=33))
        with self.assertRaises(ledger.Invalid):
            ledger.delete(con, 4, 33)
        for call in con.execute.call_args_list:
            query, args = call.args
            self.assertIn("user_id=%s AND id=%s",query)
            self.assertEqual(args[-2:],(4,33))

    def test_report_serializes_mysql_types(self):
        con = Mock()
        con.execute.side_effect = [
            db.Result([{"spent_on":date(2026,12,31),"rupees":99}],1,None),
            db.Result([{"category":"Groceries","total":Decimal(99)}],1,None),
            db.Result([{"bucket":"2026-12","total":Decimal(99)}],1,None)]
        result = ledger.report(con, 12, "2026")
        self.assertEqual(json.loads(json.dumps(result))["rows"][0]["spent_on"],"2026-12-31")
        self.assertEqual(result["total"],99)
        self.assertEqual(result["buckets"],{"2026-12":99})
        for call in con.execute.call_args_list:
            self.assertEqual(call.args[1][-3:],(12,date(2026,1,1),date(2027,1,1)))

    def test_missing_login(self):
        with patch.dict(os.environ,{},clear=True), self.assertRaises(db.DatabaseError):
            db.settings()

    def test_remote_db_requires_ca(self):
        with patch.dict(os.environ,{"MYSQL_HOST":"example.net","MYSQL_PASSWORD":"test"},clear=True):
            with self.assertRaises(db.DatabaseError):
                db.settings()

    def test_assets_are_public_only(self):
        self.assertEqual(set(app.STATIC), {"/","/style.css","/app.js","/leaf.svg"})
        for file, _ in app.STATIC.values():
            self.assertTrue((app.ROOT / "static" / file).is_file())

    def test_budget_binds_owner_and_month(self):
        con = Mock()
        ledger.change_budget(con, 7, {"action": "save", "month": "2026-12", "amount": "2000"})
        sql, params = con.execute.call_args.args
        self.assertIn("ON DUPLICATE KEY UPDATE", sql)
        self.assertEqual(params, (7, date(2026, 12, 1), 2000, 2000))
        ledger.change_budget(con, 7, {"action": "remove", "month": "2026-12"})
        sql, params = con.execute.call_args.args
        self.assertIn("DELETE FROM monthly_budgets WHERE user_id=%s AND month_start=%s", sql)
        self.assertEqual(params, (7, date(2026, 12, 1)))

    def test_invalid_budgets_do_not_write(self):
        con = Mock()
        record = {"action": "save", "month": "2026-12", "amount": "2000"}
        for change in ({"month": "2026"}, {"month": "2026-13"}, {"month": None},
                       {"amount": "10.50"}, {"amount": "0"}, {"action": "clear"}):
            with self.subTest(change=change), self.assertRaises(ledger.Invalid):
                ledger.change_budget(con, 7, {**record, **change})
        con.execute.assert_not_called()

    def test_before_upgrade_reports_keep_working(self):
        con = Mock()
        con.execute.side_effect = [
            db.Result([], 0, None), db.Result([], 0, None), db.Result([], 0, None),
            db.Result([{"total": 0}], 1, None)]
        report = ledger.report(con, 7, "2026-12")
        self.assertFalse(report["budgets_available"])
        self.assertEqual(report["total"], 0)

    def test_monthly_report_reads_correct_budget(self):
        con = Mock()
        con.execute.side_effect = [
            db.Result([], 0, None), db.Result([], 0, None), db.Result([], 0, None),
            db.Result([{"total": 1}], 1, None), db.Result([{"rupees": 2000}], 1, None)]
        report = ledger.report(con, 7, "2026-12")
        self.assertEqual(report["budget"], 2000)
        self.assertEqual(con.execute.call_args.args[1], (7, date(2026, 12, 1)))
