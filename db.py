"""Connections for the web app. Local passwords are prompted for, never hard-coded."""
from contextlib import contextmanager
from getpass import getpass
import os


class DatabaseError(Exception):
    pass


class Duplicate(DatabaseError):
    pass


def settings(prompt=False):
    host = os.getenv("MYSQL_HOST", "127.0.0.1")
    password = os.getenv("MYSQL_PASSWORD")
    if not password and prompt:
        password = getpass("MySQL password for the application user (input hidden): ")
    if not password:
        raise DatabaseError("Set MYSQL_PASSWORD or start app.py in an interactive terminal.")
    config = dict(host=host, port=int(os.getenv("MYSQL_PORT", "3306")),
                  user=os.getenv("MYSQL_USER", "spendy_app"), password=password,
                  database=os.getenv("MYSQL_DATABASE", "spendy_span"),
                  charset="utf8mb4", autocommit=False, connection_timeout=8)
    if host not in ("localhost", "127.0.0.1", "::1"):
        if not os.getenv("MYSQL_SSL_CA"):
            raise DatabaseError("Set MYSQL_SSL_CA to the CA certificate path for remote MySQL.")
        config.update(ssl_ca=os.environ["MYSQL_SSL_CA"], ssl_verify_cert=True,
                      ssl_verify_identity=True)
    return config


class Database:
    """Keep SQL in the application and bind each value through Connector/Python."""
    def __init__(self, connection):
        self.connection = connection

    def execute(self, sql, values=()):
        cursor = self.connection.cursor(dictionary=True, buffered=True)
        try:
            cursor.execute(sql, values)
            rows = cursor.fetchall() if cursor.with_rows else []
            return Result(rows, cursor.rowcount, cursor.lastrowid)
        finally:
            cursor.close()

    def commit(self):
        self.connection.commit()


class Result:
    def __init__(self, rows, count, key):
        self.rows, self.rowcount, self.lastrowid = rows, count, key

    def fetchone(self):
        return self.rows[0] if self.rows else None


@contextmanager
def database(config):
    try:
        import mysql.connector as connector
    except ImportError:
        raise DatabaseError("Install the connector with python -m pip install -r requirements.txt") from None
    connection = None
    try:
        connection = connector.connect(**config)
        try:
            yield Database(connection)
            connection.commit()
        except Exception:
            connection.rollback()
            raise
    except connector.Error as error:
        if error.errno == 1062:
            raise Duplicate("That record already exists.") from None
        hint = {1045: "Check the application username and password.",
                1049: "Run setup.sql in MySQL first.",
                1146: "Run schema.sql in the selected database.",
                2003: "Check that MySQL Server is running on the configured port."}
        raise DatabaseError(f"MySQL error {error.errno}. " +
                            hint.get(error.errno, "Check your database settings.")) from None
    finally:
        if connection is not None:
            connection.close()


def check(config):
    with database(config) as db:
        info = db.execute("SELECT VERSION() AS version, DATABASE() AS db_name").fetchone()
        for table in ("users", "expenses", "sessions", "attempts", "recovery_codes"):
            db.execute("SELECT 1 FROM " + table + " LIMIT 0")
        return info
