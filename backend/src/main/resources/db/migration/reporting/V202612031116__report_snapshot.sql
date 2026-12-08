CREATE SCHEMA IF NOT EXISTS reporting;

-- Immutable applied summaries. The nullable invalidation time is an explicit tombstone;
-- age alone says nothing about the availability of a materialized result.
CREATE TABLE reporting.applied_snapshot (
    id uuid PRIMARY KEY,
    principal_id uuid NOT NULL,
    realm text NOT NULL,
    metric_group text NOT NULL,
    summary jsonb NOT NULL,
    invalidated_at timestamptz
);
