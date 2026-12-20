-- Turnaround and SLA breaches per category, tickets created in the selected window and resolved (SQLite).
-- Targets must match SLA_TARGETS_HOURS in config.py (a test checks this).
-- The median uses ROW_NUMBER over each category; with an even count it takes the lower middle value.
WITH targets(category, target_hours) AS (
    VALUES ('billing', 4), ('technical', 8), ('refund', 24), ('other', 24)
),
resolved AS (
    SELECT
        COALESCE(json_extract(classification_json, '$.category'), 'other') AS category,
        (julianday(resolved_at) - julianday(created_at)) * 24             AS tat_hours
    FROM tickets
    WHERE resolved_at IS NOT NULL AND created_at >= :start
),
ranked AS (
    SELECT
        r.category, r.tat_hours, g.target_hours,
        ROW_NUMBER() OVER (PARTITION BY r.category ORDER BY r.tat_hours) AS rn,
        COUNT(*)     OVER (PARTITION BY r.category)                      AS n
    FROM resolved r
    JOIN targets g ON g.category = r.category
)
SELECT
    category,
    n                                                              AS resolved,
    target_hours,
    ROUND(AVG(tat_hours), 2)                                       AS avg_tat_hours,
    ROUND(MAX(CASE WHEN rn = (n + 1) / 2 THEN tat_hours END), 2)   AS median_tat_hours,
    SUM(tat_hours > target_hours)                                  AS breaches,
    ROUND(100.0 * SUM(tat_hours > target_hours) / n, 1)            AS breach_rate_pct
FROM ranked
GROUP BY category, n, target_hours
ORDER BY category;
