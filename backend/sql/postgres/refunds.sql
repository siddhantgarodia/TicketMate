-- Refunds and credits the rules proposed in the selected window, and what people decided (Postgres; same logic as
-- ../refunds.sql).
SELECT
    COUNT(*)                                                                  AS proposed,
    COUNT(*) FILTER (WHERE status = 'approved')                               AS approved,
    COUNT(*) FILTER (WHERE status = 'declined')                               AS declined,
    COUNT(*) FILTER (WHERE status = 'pending')                                AS pending,
    COUNT(*) FILTER (WHERE needs_manager)                                     AS needed_manager,
    ROUND(COALESCE(SUM(amount) FILTER (WHERE status = 'approved'), 0)::numeric, 2)::float8 AS approved_amount,
    ROUND(AVG(EXTRACT(EPOCH FROM (decided_at - proposed_at)) / 3600.0)
          FILTER (WHERE decided_at IS NOT NULL), 2)::float8                   AS avg_hours_to_decide
FROM account_actions
WHERE proposed_at >= :start;
