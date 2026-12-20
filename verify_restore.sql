-- Run on an isolated MySQL 8.4 restore. Outputs only aggregate data and table status.
CHECK TABLE users, expenses, monthly_budgets, sessions, attempts, recovery_codes;
SELECT COUNT(*) AS accounts FROM users;
SELECT COUNT(*) AS entries, COALESCE(SUM(rupees),0) AS spent_inr FROM expenses;
SELECT COUNT(*) AS budgets, COALESCE(SUM(rupees),0) AS budget_inr FROM monthly_budgets;
SELECT
  (SELECT COUNT(*) FROM expenses e LEFT JOIN users u ON e.user_id=u.id WHERE u.id IS NULL) AS orphan_expenses,
  (SELECT COUNT(*) FROM monthly_budgets b LEFT JOIN users u ON b.user_id=u.id WHERE u.id IS NULL) AS orphan_budgets,
  (SELECT COUNT(*) FROM sessions s LEFT JOIN users u ON s.user_id=u.id WHERE u.id IS NULL) AS orphan_sessions,
  (SELECT COUNT(*) FROM recovery_codes r LEFT JOIN users u ON r.user_id=u.id WHERE u.id IS NULL) AS orphan_codes;
