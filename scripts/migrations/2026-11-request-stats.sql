-- How much the API is used: requests per day, route pattern and status class
-- (2 = 2xx, 4 = 4xx, 5 = 5xx). The route is the pattern
-- ("/org/:slug/submissions"), never the path, so a row names no organisation,
-- submission or person. No IP, user or user agent is counted. Rows older than
-- TRAFFIC_RETENTION_DAYS are deleted (apps/api/src/stats/traffic.ts).
CREATE TABLE IF NOT EXISTS request_stats (
    day date NOT NULL,
    route text NOT NULL,
    status_class smallint NOT NULL,
    count int NOT NULL DEFAULT 0,
    total_ms bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (day, route, status_class)
);

-- After running: track the `request_stats` table in Hasura.
