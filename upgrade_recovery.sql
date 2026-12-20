-- MySQL 8.4, local installation only. Run with SOURCE from the project folder.
USE spendy_span;
CREATE TABLE IF NOT EXISTS recovery_codes (
    user_id BIGINT NOT NULL PRIMARY KEY,
    code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires BIGINT NOT NULL,
    CONSTRAINT recovery_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
GRANT UPDATE (salt, password_hash) ON spendy_span.users TO 'spendy_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON spendy_span.recovery_codes TO 'spendy_app'@'127.0.0.1';
SHOW TABLES LIKE 'recovery_codes';
