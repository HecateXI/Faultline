-- Queue support for the scan worker.
-- At most one queued/running scan per site, enforced by the database (the service checks first,
-- this closes the race between two concurrent requests).
CREATE UNIQUE INDEX scans_one_active_per_site ON scans(site_id) WHERE site_id IS NOT NULL AND status IN ('queued','running');

-- Worker liveness for /api/health. System data, not tenant data: no access for the tenant role.
CREATE TABLE worker_heartbeats (
  worker_id text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  active_jobs integer NOT NULL DEFAULT 0
);
REVOKE ALL ON worker_heartbeats FROM faultline_app;
