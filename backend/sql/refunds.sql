-- Refunds and credits the rules proposed in the selected window, and what people decided (SQLite).
SELECT
    COUNT(*)                                                         AS proposed,
    COALESCE(SUM(status = 'approved'), 0)                            AS approved,
    COALESCE(SUM(status = 'declined'), 0)                            AS declined,
    COALESCE(SUM(status = 'pending'), 0)                             AS pending,
    COALESCE(SUM(needs_manager), 0)                                  AS needed_manager,
    ROUND(COALESCE(SUM(CASE WHEN status = 'approved' THEN amount END), 0), 2) AS approved_amount,
    ROUND(AVG(CASE WHEN decided_at IS NOT NULL
                   THEN (julianday(decided_at) - julianday(proposed_at)) * 24 END), 2) AS avg_hours_to_decide
FROM account_actions
WHERE proposed_at >= :start;
