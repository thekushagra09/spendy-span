-- MySQL 8.4. Select your database before loading this file.
CREATE TABLE IF NOT EXISTS users (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(24) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
    salt CHAR(32) CHARACTER SET ascii NOT NULL,
    password_hash CHAR(64) CHARACTER SET ascii NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS recovery_codes (
    user_id BIGINT NOT NULL PRIMARY KEY,
    code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires BIGINT NOT NULL,
    CONSTRAINT recovery_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS expenses (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    spent_on DATE NOT NULL,
    category VARCHAR(32) NOT NULL,
    description VARCHAR(80) NOT NULL,
    rupees INT UNSIGNED NOT NULL CHECK (rupees BETWEEN 1 AND 9999999),
    INDEX owner_date (user_id, spent_on),
    CONSTRAINT expenses_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    user_id BIGINT NOT NULL,
    csrf CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires BIGINT NOT NULL,
    INDEX expiry_index (expires),
    CONSTRAINT sessions_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attempts (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    client VARCHAR(64) NOT NULL,
    attempted_at BIGINT NOT NULL,
    INDEX attempts_time (attempted_at),
    INDEX client_index (client)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS monthly_budgets (
    user_id BIGINT NOT NULL,
    month_start DATE NOT NULL CHECK (DAYOFMONTH(month_start) = 1),
    rupees INT UNSIGNED NOT NULL CHECK (rupees BETWEEN 1 AND 9999999),
    PRIMARY KEY (user_id, month_start),
    CONSTRAINT budget_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
