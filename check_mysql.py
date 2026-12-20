"""Optional live MySQL check. All test rows are rolled back."""
from secrets import token_hex, token_urlsafe
import sys
from app import authenticate, issue_code, reset_password, Problem
from db import DatabaseError, check, database, settings
from ledger import Invalid, change_budget, delete, report, save


class RollBackTest(Exception):
    pass


def exercise(config):
    info = check(config)
    print(f"MySQL {info['version']} connected to {info['db_name']}.")
    try:
        with database(config) as db:
            def new_user():
                data = {"username": "check_" + token_hex(7), "password": token_urlsafe(20)}
                _, profile = authenticate(db, data, True)
                _, again = authenticate(db, data, False)
                assert profile["username"] == again["username"]
                assert "code" not in again and not again["needs_code"]
                key = db.execute("SELECT id FROM users WHERE username=%s",
                                 (data["username"],)).fetchone()["id"]
                return key, data, profile["code"]

            (owner, original, code), (other, _, other_code) = new_user(), new_user()
            def entry(day, amount, category):
                return {"spent_on": day, "description": "Test user's purchase",
                        "amount": str(amount), "category": category}
            key = save(db, owner, entry("2026-12-19", 450, "Groceries"))
            save(db, owner, entry("2026-12-19", 100, "Transport"))
            save(db, owner, entry("2026-12-20", 900, "Shopping"))
            save(db, owner, entry("2027-01-01", 60, "Groceries"))
            month = report(db, owner, "2026-12")
            assert month["total"] == 1450 and month["buckets"]["2026-12-19"] == 550
            assert month["categories"]["Shopping"] == 900
            assert month["budgets_available"], "Run upgrade_budgets.sql first."
            budget = {"action": "save", "month": "2026-12", "amount": "1600"}
            change_budget(db, owner, budget)
            def must_reject(fn, *args):
                try:
                    fn(*args)
                except Problem as error:
                    assert error.code == 403
                else:
                    raise AssertionError("Unexpected account access")

            changed = dict(original, password=token_urlsafe(22))
            must_reject(reset_password, db, dict(changed, code=other_code))
            rotated = issue_code(db, owner)["code"]
            must_reject(reset_password, db, dict(changed, code=code))
            replaced = reset_password(db, dict(changed, code=rotated.lower().replace("-", "")))
            assert replaced["code"] != rotated
            must_reject(reset_password, db, dict(changed, code=rotated))
            must_reject(authenticate, db, original, False)
            assert not db.execute("SELECT 1 AS active FROM sessions WHERE user_id=%s", (owner,)).rows
            assert db.execute("SELECT 1 AS active FROM sessions WHERE user_id=%s", (other,)).rows
            authenticate(db, changed, False)
            assert report(db, owner, "2026-12")["total"] == 1450
            assert report(db, owner, "2026-12")["budget"] == 1600
            assert report(db, other, "2026-12")["budget"] is None
            assert report(db, owner, "2027-01")["budget"] is None
            change_budget(db, owner, dict(budget, amount="1200"))
            change_budget(db, other, dict(budget, action="remove"))
            assert report(db, owner, "2026-12")["budget"] == 1200
            change_budget(db, owner, dict(budget, action="remove"))
            restored = report(db, owner, "2026-12")
            assert restored["budget"] is None and restored["total"] == 1450
            assert report(db, owner, "2026")["buckets"] == {"2026-12": 1450}
            assert report(db, owner, "2027")["total"] == 60
            assert not report(db, other, "2026")["rows"]
            try:
                delete(db, other, key)
            except Invalid:
                pass
            else:
                raise AssertionError("A different user was able to delete the entry")
            updated = dict(entry("2024-02-29", 300, "Education"), id=key)
            save(db, owner, updated)
            save(db, owner, updated)  # No-op update is valid.
            assert report(db, owner, "2024-02")["total"] == 300
            delete(db, owner, key)
            assert report(db, owner, "2024")["total"] == 0
            raise RollBackTest
    except RollBackTest:
        print("MySQL checks passed, including password reset and session revocation. Test rows rolled back.")


if __name__ == "__main__":
    try:
        exercise(settings(prompt=True))
    except DatabaseError as error:
        sys.exit(str(error))
