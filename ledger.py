"""Money, dates and SQL. No web-server knowledge is needed in this file."""
from calendar import monthrange
from datetime import date, timedelta
import re

CATEGORIES = ("Groceries", "Shopping", "Dining", "Transport", "Bills",
              "Health", "Education", "Entertainment", "Other")


class Invalid(ValueError):
    """Only messages from this exception are safe to display in the page."""


def to_rupees(value):
    # A whole-rupee string enters the API. Store and sum that integer directly.
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,7}", value) or int(value) < 1:
        raise Invalid("Use whole rupees from ₹1 to ₹99,99,999.")
    return int(value)


def expense_id(value):
    if type(value) is not int or not 0 < value < 2**63:
        raise Invalid("Choose a valid expense.")
    return value


def save(db, owner, data):
    category = data.get("category")
    if category not in CATEGORIES:
        raise Invalid("Choose a listed category.")
    description = data.get("description")
    if not isinstance(description, str) or not 1 <= len(description.strip()) <= 80:
        raise Invalid("Use a description of 1 to 80 characters.")
    if any(ord(c) < 32 or 0xD800 <= ord(c) <= 0xDFFF for c in description):
        raise Invalid("Use a single line of text.")
    try:
        day = date.fromisoformat(data.get("spent_on"))
        if day.isoformat() != data["spent_on"] or not 1900 <= day.year <= 2100:
            raise ValueError
    except (TypeError, ValueError):
        raise Invalid("Choose a valid date from 1900 through 2100.") from None
    row = (day.isoformat(), category, description.strip(), to_rupees(data.get("amount")), owner)
    if data.get("id") is None:
        return db.execute("""
            INSERT INTO expenses(spent_on, category, description, rupees, user_id)
            VALUES (%s, %s, %s, %s, %s)""", row).lastrowid
    key = expense_id(data["id"])
    change = db.execute("""
        UPDATE expenses SET spent_on=%s, category=%s, description=%s, rupees=%s
        WHERE user_id=%s AND id=%s""", (*row, key))
    # MySQL may report zero changed rows when a user presses Save without changes.
    if not change.rowcount and not db.execute(
            "SELECT id FROM expenses WHERE user_id=%s AND id=%s", (owner, key)).fetchone():
        raise Invalid("Expense not found. Refresh your list.")
    return key


def delete(db, owner, key):
    change = db.execute("DELETE FROM expenses WHERE user_id=%s AND id=%s",
                        (owner, expense_id(key)))
    if not change.rowcount:
        raise Invalid("Expense not found. Refresh your list.")


def bounds(period):
    """Return [first, next) for a year or a calendar month."""
    if not re.fullmatch(r"(19[0-9]{2}|20[0-9]{2}|2100)(-(0[1-9]|1[0-2]))?", period):
        raise Invalid("Use YYYY or YYYY-MM.")
    if len(period) == 4:
        return date(int(period), 1, 1), date(int(period) + 1, 1, 1)
    first = date.fromisoformat(period + "-01")
    return first, first + timedelta(days=monthrange(first.year, first.month)[1])


def budgets_available(db):
    # Existing installations can still read expenses before the one-time upgrade.
    result = db.execute(
        "SELECT COUNT(*) AS total FROM information_schema.tables "
        "WHERE table_schema=DATABASE() AND table_name='monthly_budgets'"
    ).fetchone()
    return bool(result["total"])


def change_budget(db, owner, data):
    month = data.get("month")
    if not isinstance(month, str) or len(month) != 7:
        raise Invalid("Choose a calendar month.")
    first, _ = bounds(month)
    if data.get("action") == "remove":
        db.execute("DELETE FROM monthly_budgets WHERE user_id=%s AND month_start=%s",
                   (owner, first))
        return
    if data.get("action") != "save":
        raise Invalid("Choose Save or Remove.")
    amount = to_rupees(data.get("amount"))
    db.execute("INSERT INTO monthly_budgets (user_id, month_start, rupees) "
               "VALUES (%s, %s, %s) ON DUPLICATE KEY UPDATE rupees=%s",
               (owner, first, amount, amount))


def report(db, owner, period):
    first, end = bounds(period)
    args = (owner, first, end)
    where = " FROM expenses WHERE user_id=%s AND spent_on>=%s AND spent_on<%s "
    rows = db.execute("SELECT id, spent_on, category, description, rupees" + where +
                      "ORDER BY spent_on DESC, id DESC", args).rows
    for row in rows:
        row["spent_on"] = row["spent_on"].isoformat()

    categories = db.execute("SELECT category, SUM(rupees) AS total" + where +
                            "GROUP BY category", args).rows
    # Group calendar years by month and calendar months by day.
    length = 7 if len(period) == 4 else 10
    buckets = db.execute("SELECT LEFT(CAST(spent_on AS CHAR), %s) AS bucket, "
                         "SUM(rupees) AS total" + where + "GROUP BY bucket",
                         (length, *args)).rows
    # MySQL returns SUM of integers as a Decimal. The API returns whole rupees.
    by_category = {row["category"]: int(row["total"]) for row in categories}
    result = {"period": period, "rows": rows, "total": sum(by_category.values()),
              "categories": by_category,
              "buckets": {row["bucket"]: int(row["total"]) for row in buckets}}
    if len(period) == 7:
        result["budgets_available"] = budgets_available(db)
        if result["budgets_available"]:
            row = db.execute("SELECT rupees FROM monthly_budgets "
                             "WHERE user_id=%s AND month_start=%s", (owner, first)).fetchone()
            result["budget"] = row["rupees"] if row else None
    return result
