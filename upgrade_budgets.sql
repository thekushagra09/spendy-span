-- Upgrade the original local installation using the MySQL 8.4 client.
-- All object names are qualified to avoid changing a different project.
CREATE TABLE IF NOT EXISTS spendy_span.monthly_budgets (
    user_id BIGINT NOT NULL,
    month_start DATE NOT NULL CHECK (DAYOFMONTH(month_start) = 1),
    rupees INT UNSIGNED NOT NULL CHECK (rupees BETWEEN 1 AND 9999999),
    PRIMARY KEY (user_id, month_start),
    CONSTRAINT budget_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

GRANT SELECT, INSERT, UPDATE, DELETE ON spendy_span.monthly_budgets TO 'spendy_app'@'127.0.0.1';
SHOW TABLES FROM spendy_span LIKE 'monthly_budgets';
