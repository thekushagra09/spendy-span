-- Run ONCE inside the MySQL 8.4 command line client, from the project folder.
-- The result of CREATE USER contains the newly generated password. Keep it private.
CREATE DATABASE IF NOT EXISTS spendy_span CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE spendy_span;
SOURCE schema.sql
CREATE USER IF NOT EXISTS 'spendy_app'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT ON spendy_span.users TO 'spendy_app'@'127.0.0.1';
GRANT UPDATE (salt, password_hash) ON spendy_span.users TO 'spendy_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON spendy_span.recovery_codes TO 'spendy_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON spendy_span.expenses TO 'spendy_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON spendy_span.sessions TO 'spendy_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON spendy_span.attempts TO 'spendy_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON spendy_span.monthly_budgets TO 'spendy_app'@'127.0.0.1';
SELECT VERSION() AS mysql_version, DATABASE() AS current_database;
SHOW TABLES;
