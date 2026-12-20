# spendy-span

An expense tracker in Python and MySQL 8.4 for whole Indian rupees. Track daily spending, group entries by category, review monthly or calendar-year totals, and export transactions to CSV or print reports.

## Upgrade an existing installation

For an existing Windows installation, make a backup first. From the project folder, launch the MySQL 8.4 client with the administrator command under step 2 below. Skip the first line if you already have monthly budgets.

~~~sql
SOURCE upgrade_budgets.sql
SOURCE upgrade_recovery.sql
SHOW TABLES FROM spendy_span;
exit
~~~

These upgrades add the budget and recovery tables and grant the local application user the required access. They can be run again. The scripts target the local spendy_span database and the spendy_app account on 127.0.0.1. Use the hosted instructions for a remote instance.

After applying the database upgrade, stop the old application in its own terminal with Ctrl+C. Restart it using the step 3 commands below and refresh your browser.

Under Monthly, choose Set budget. For an example using ₹1,800 of spending, a ₹2,000 limit shows ₹200 left and a warning. Lower it to ₹1,500 to see ₹300 over budget. Remove the limit and confirm the total stays ₹1,800. You can set independent limits for other months. Alerts appear inside the app on monthly views, with no external messages.

## Quick start on Windows

**MySQL Server 8.4** stores the records. **MySQL 8.4 Command Line Client** runs the SQL setup and lets you inspect the records. **MySQL Connector/Python** lets the Python web app talk to the server.

Extract the ZIP into a fresh location. Open the spendy-span folder containing app.py, setup.sql and schema.sql in VS Code. In **Terminal > New Terminal**, use PowerShell. Choose Python 3.13 for this project.

### 1. Prepare the Python environment

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
```

The offline tests check your Python code. Step 3 checks the actual database connection. If the Python launcher cannot find your installation, try this for the first command.

```powershell
& "$HOME\AppData\Local\Python\pythoncore-3.13-64\python.exe" -m venv .venv
```

In VS Code, press Ctrl+Shift+P, choose **Python: Select Interpreter** and select the .venv interpreter.

### 2. Create the database with MySQL 8.4 Command Line Client

From that same PowerShell terminal, run the command below. It opens the installed MySQL 8.4 client in your project folder. Enter your existing MySQL administrator password locally when prompted. Never paste passwords into chats or screenshots.

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p
```

At the **mysql>** prompt run the following lines. Do not type the prompt itself. The SOURCE command ends with a newline.

```sql
SELECT VERSION();
SOURCE setup.sql
```

The script creates spendy_span, loads schema.sql and creates a restricted account called spendy_app for 127.0.0.1. It generates an application password on first creation. **Copy that password privately to a password manager before exiting.** Look above the list of tables for the generated password. On later starts, skip setup and reuse it. If the account already exists, the script leaves its password unchanged. Inspect an existing database and account before reusing their names.

Verify that the selected database is spendy_span and the six tables are attempts, expenses, monthly_budgets, recovery_codes, sessions and users.

```sql
USE spendy_span;
SHOW TABLES;
DESCRIBE expenses;
exit
```

Once setup is complete, you can open MySQL 8.4 Command Line Client from the Start menu and inspect the database from any location.

```sql
USE spendy_span;
SHOW TABLES;
```

### 3. Test the live connection and run the website

Back in PowerShell, run each command and type the generated **spendy_app** password when asked. Input is hidden. Your MySQL administrator password is only used in step 2. The website has its own separate sign-in.

```powershell
.\.venv\Scripts\python.exe check_mysql.py
.\.venv\Scripts\python.exe app.py
```

The connection check uses two random test accounts in a transaction. It checks ownership, sign-in, dates, budgets, totals and changes, then rolls back the test records. Auto-increment IDs may have gaps.

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Use **Sign in > Create account** for saved entries. In demo mode, the sample records reset on refresh. Leave the terminal open while using the website and press Ctrl+C to stop. To restart, run the final app.py command.

The offline demo in docs/index.html is a temporary preview. It does not connect to MySQL. The upgrade keeps existing MySQL records. For a fresh installation, sample entries stay in the offline demo.

### Troubleshooting

- If the client says it cannot open setup.sql or schema.sql, type exit, open the folder containing both files in VS Code and relaunch mysql.exe from that terminal.
- Error 2003 or a refused connection means you should check that your MySQL service is running in Windows Services and confirm its port. The default here is 3306. For another port, use the client's -P option and set $env:MYSQL_PORT in PowerShell.
- Error 1045 means you should check which account requested its password. The application connects as spendy_app at 127.0.0.1. The MYSQL_USER, MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE and MYSQL_PASSWORD environment variables can override the defaults.
- If the connector is missing, use the exact .venv Python command from step 1 on an internet connection. If port 8000 is occupied, run app.py 8001 and browse to http://127.0.0.1:8001.
- A server administrator can reset the dedicated application password with the following statement if it is lost. Changing it requires updating all app instances that use it.

```sql
ALTER USER 'spendy_app'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
```


## First exercise

1. Explore the fictional entries in Demo mode. Edits in this mode reset on refresh.
2. Choose **Sign in > Create account**. Use a unique test password with at least 12 characters. Save the recovery code privately. Accounts start empty.
3. Add these fictional entries. Enter only the numbers in the amount box.

| Date | Description | Category | Rupees |
| --- | --- | --- | ---: |
| 2026-12-19 | Weekly vegetables | Groceries | 450 |
| 2026-12-19 | Metro recharge | Transport | 100 |
| 2026-12-20 | Backpack | Shopping | 900 |
| 2027-01-01 | Milk | Groceries | 60 |

4. Select December 2026 on **Reports > Monthly**. Check ₹1,450 total and ₹550 on 19 December. In **Annual**, choose 2027 and check that only ₹60 appears.
5. Try entering 125.50, 0 and -5. All should be rejected. Change the backpack amount to 850. The December total should become ₹1,400. Delete it and check ₹550.
6. Sign out. Use a second account and check that it starts empty. Return to your original account and check that your entries survive a restart.
7. Use **Export CSV** for the selected period's individual expenses. **Print / PDF** prints the report with aggregated amounts. In the browser print dialog, select Save as PDF.

## Check the updated dashboard

- Select a category name in Overview to see its entries for the selected period. View all expenses clears the filters.
- Select a month in the annual breakdown to open that month's daily report.
- Days and months with no spending are hidden from the breakdown by default. Choose **Show ₹0 days** or **Show ₹0 months** to restore the calendar. This affects the table and its printout only.
- Each bar shows the row's share of total spending. For example, ₹300 in November plus ₹1,800 in December gives 14.3% and 85.7% of ₹2,100. Shares are rounded separately.
- The average includes zero-spending days or months. The dashboard shows the number of days or months it used.

## Learn the code in this order

| File | What to study |
| --- | --- |
| `db.py` | MySQL connection settings, parameter binding and transactions |
| `schema.sql` | Users, expenses, monthly budgets, sessions, ownership and the date index |
| `ledger.py` | Input validation, parameterised SQL, calendar boundaries and SUM with GROUP BY |
| `test_app.py` | Offline tests for input validation, queries and report formatting |
| `app.py` | The JSON API, login, session checks and local server |
| `static/index.html` and `style.css` | Forms, table layout and responsive design |
| `static/app.js` | Reading a form, calling Python, drawing charts and exporting CSV |

Trace a saved expense from the entry form to POST /api/save, then ledger.save, then the SQL INSERT. The page calls GET /api/report?period=2026-12 to redraw the period. In demo mode the same interface reads fictional in-memory rows.

Amounts are whole rupees from ₹1 through ₹99,99,999 per entry. Only the displayed averages are rounded to the nearest rupee. The average divides total spending by calendar days or months, including empty ones. For a current period, the denominator runs through today in India or the last recorded date if later. Dates are calendar dates, including dates entered ahead of time.

## A SQL exercise

Open MySQL 8.4 Command Line Client. Select spendy_span and find your test user with SELECT id, username FROM users; on your own development database. Replace 1 in the exercise with your test user ID.

```sql
USE spendy_span;
SELECT category, SUM(rupees) AS spent
FROM expenses
WHERE user_id = 1
  AND spent_on >= '2026-12-01'
  AND spent_on < '2027-01-01'
GROUP BY category
ORDER BY spent DESC;
```

Type `exit` to exit. The app binds the account ID and dates as parameters. Try changing the grouping to `LEFT(CAST(spent_on AS CHAR), 7)` and using a full calendar year as the date range.

**Your first feature to build** — Add a Books category in ledger.py and a matching colour and SVG icon path in static/app.js. Restart Python and refresh. Save a ₹350 textbook entry. Add a unit test confirming that the Books total is ₹350. Explain why a category must be known to both the form and Python.

## Take a test version online

Use a Python WSGI host and a managed MySQL 8.4 instance that can reach each other. Check costs, version availability and data storage terms before choosing a plan. Avoid exposing the database on your laptop.

1. Push a clean copy of the project to GitHub after reviewing your local files. Provision a separate MySQL 8.4 database for the online copy. Select that database in the provider console and run **schema.sql** there. The local setup.sql creates a Windows development account for 127.0.0.1, so it is unsuitable for a remote app.
2. Create an app login restricted to the web service. Grant SELECT and INSERT on users, UPDATE on its salt and password_hash columns, SELECT, INSERT and DELETE on recovery_codes, sessions and attempts, and SELECT, INSERT, UPDATE and DELETE on both expenses and monthly_budgets. Use the provider's private network or restrict connections to the app host.
3. In a Linux Python web service with Python 3.13, choose the directory containing wsgi.py as the working directory. Install the dependencies and a production WSGI server using the build command below.

```bash
python -m pip install -r requirements.txt gunicorn
```

4. Set MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER and MYSQL_PASSWORD through the web host’s settings or secret manager. Mount the database provider’s CA certificate and set MYSQL_SSL_CA to its absolute path. For remote hosts the app requires a trusted CA and verifies the server name. Keep credentials and private keys out of Git.
5. Start the service using the following command on a host that supplies PORT. Enable HTTPS and configure HTTP to HTTPS redirects.

```bash
gunicorn --bind 0.0.0.0:$PORT wsgi:application
```

6. Check the HTTPS link from another device. Test two accounts with fictional records, edit an expense and verify the CSV and printed reports. Check that the records survive an application restart. Add the link to your portfolio only after it works.

## Password recovery

Save your code when you create an account. Existing users should sign in and select **Recovery code** at the bottom of the dashboard, then confirm the current password. This also replaces a lost or expiring code. The previous code stops working immediately.

Choose **Sign in > Forgot password?** and enter your username, saved code and new password twice. Save the replacement code and sign in again. The reset revokes your sessions on all devices. Expenses and budgets stay in your account.

Each code is shown once, works once and expires after 365 days. Only a digest is stored in MySQL. Keep the code private and separate from your password. Never include it in a screenshot, support request or post. There is no email reset or manual override if you lose both the password and code.

## Verify a backup

1. Check the hosted database's **Backups** page for a completed restore point and its expiry. Make a manual backup before schema upgrades. Record the time, database version and table list.
2. For a restore drill, obtain a private database dump. Keep it out of the repository. Use an isolated, disposable MySQL 8.4 instance with no app connected. A dump can contain database names and table replacements, so a second schema on the live server is unsafe.
3. Decompress a trusted export privately and load it using the MySQL client's `SOURCE` command on that isolated instance. Check for import errors. Run `SOURCE verify_restore.sql` in the restored schema and compare aggregate counts and totals with the source at the backup time. Expect zero orphan rows and an OK result for every table. A backup made before recovery was added has only five tables. Apply the new CREATE TABLE statement separately on the disposable copy before checking it.
4. Verify login, budget and report totals with fictional test data. A fresh dump tests logical recovery separately from the provider's Restore action. Keep a dated record of which path was tested. Never expose the dump or user data in logs, screenshots or public files.
5. Before returning a restored database to service, invalidate any restored sessions and recovery codes in the isolated copy. Reconcile password changes since the backup and re-enroll users. Keep the original service intact until the replacement has been validated.

### Limits and next steps

This student project has separate logins and owner-filtered queries. The host administrator can read database records. Passwords are stored as salted PBKDF2 hashes. Before collecting real personal data, arrange an independent security review, a privacy notice, regular restore drills, account deletion and abuse controls suited to your host. No bank connection is required.


### Reference links

- [MySQL 8.4 client and SOURCE](https://dev.mysql.com/doc/refman/8.4/en/mysql-batch-commands.html)
- [MySQL account creation and random passwords](https://dev.mysql.com/doc/refman/8.4/en/create-user.html)
- [Connector/Python version compatibility](https://dev.mysql.com/doc/connector-python/en/connector-python-versions.html)
- [Connector/Python connections and TLS](https://dev.mysql.com/doc/connector-python/en/connector-python-connectargs.html)
- [Parameterised queries](https://dev.mysql.com/doc/connector-python/en/connector-python-api-mysqlcursor-execute.html)
