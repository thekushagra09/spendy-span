# spendy-span

Track daily expenses in whole Indian rupees, set a monthly budget and see where the money went. A small Python web app with MySQL 8.4 and a responsive HTML, CSS and JavaScript interface.

![Sample monthly overview showing ₹1,450 spent and ₹150 remaining across three categories](docs/overview.svg)

## Try the demo

Download or clone this project and open [docs/index.html](docs/index.html) in a browser. The demo uses fictional transactions and resets on refresh. It works offline without a database or sign-in.

1. Choose **Monthly** and edit the budget. Try ₹15,000 against the demo’s ₹14,282 starting total. The dashboard will show ₹718 left.
2. Lower the limit to ₹14,000 to see an overspending alert for ₹282. Removing the budget keeps every expense.
3. Select a category to filter its transactions. Open **Reports**, choose **Annual**, then select a month to inspect its daily totals.

## Features

| Task | What the app does |
| --- | --- |
| Record spending | Add, edit, delete or search entries across nine categories. |
| Plan a month | Set an optional limit per account and calendar month. In-app alerts appear at 80%, at the limit and over budget. |
| Review trends | Follow cumulative spending and see category shares. Hide ₹0 rows or show the full calendar. |
| Export a period | Download individual transactions as CSV or print a summary to PDF. |
| Keep records separate | The signed-in account determines which expenses and budgets each database query can access. |
| Recover a password | Save a single-use recovery code privately. A reset signs out every device and issues a replacement code. |

## Run the full app

Use Python 3.13, MySQL Server 8.4 and its command-line client. From the project directory on Windows, run these PowerShell commands.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
& "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p
```

At the MySQL prompt, choose **one** setup path. The scripts expect the local database name `spendy_span` and a restricted application account named `spendy_app` at `127.0.0.1`.

| Your installation | Run in the MySQL client |
| --- | --- |
| Fresh installation | `SOURCE setup.sql` |
| Existing four-table installation | `SOURCE upgrade_budgets.sql` followed by `SOURCE upgrade_recovery.sql` |
| Existing five-table installation with budgets | `SOURCE upgrade_recovery.sql` |

The first setup generates a password for the app account. Save it privately. The upgrade adds one table and grants access to it. It leaves existing records and the app password in place. Type `exit` to return to PowerShell.

```powershell
.\.venv\Scripts\python.exe check_mysql.py
.\.venv\Scripts\python.exe app.py
```

Enter the **application** password at each prompt. Open [localhost](http://127.0.0.1:8000). Choose **Sign in** and **Create account** to save entries. Website accounts use separate passwords.

See [the setup guide](GUIDE.md) for troubleshooting, example queries, live checks and hosting.

## How it works

- [app.py](app.py) serves static assets and handles JSON requests, authentication and session checks.
- [ledger.py](ledger.py) validates amounts and dates. SQL groups each account’s expenses by category, day or month. [db.py](db.py) handles parameter binding and transactions through Connector/Python.
- [schema.sql](schema.sql) defines six InnoDB tables. A composite key on user and month keeps each budget unique. A user and date index supports range queries. Each user can have one active recovery code.
- [static/app.js](static/app.js) renders the dashboard, handles input and generates CSV downloads. Monthly alerts compare the whole month’s total with its limit, including when a category filter is active.

## Tests and maintenance

```powershell
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe build_demo.py
node tests/dashboard.cjs
```

Python unit tests run without MySQL. The optional Node.js checks exercise the demo and alert thresholds. Rebuild the standalone demo after changing the web assets. The live check in `check_mysql.py` uses a transaction and rolls back its temporary records. See the [recovery and backup guide](GUIDE.md#password-recovery) for enrollment and an isolated restore checklist.

## Project status

This learning project supports manual entries in INR. Alerts appear on monthly views. No bank access, external messages or background notifications are involved. Use fictional data to demonstrate it. Before handling real financial records on a public server, review access controls, backup and recovery, privacy, retention and deletion.
