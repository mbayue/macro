/**
 * Demo baseline admin, run on the VM inside the API container. Reads the same
 * SQLite database as the API (`DATA_DIR`, default `/var/lib/macro`):
 *
 *   docker exec macro-api bun src/admin/trends.ts runs              # one row per public run with samples
 *   docker exec macro-api bun src/admin/trends.ts route <routeId>   # per-run stats for one route
 *   docker exec macro-api bun src/admin/trends.ts worst [n]         # worst per-second averages (default 10)
 *
 * Public runs only. `avg ms` is the per-request average from latency sums;
 * `max ms` is the worst single second's max. SQLite WAL makes this safe while
 * the API is running.
 */
import { Store } from '../store/db.ts';

const args = process.argv.slice(2);
const [command, ...rest] = args;
const store = Store.open(process.env['DATA_DIR'] ?? '/var/lib/macro');

function usage(): never {
  console.error('Usage: bun src/admin/trends.ts runs | route <routeId> | worst [n]');
  process.exit(2);
}

function csv(...cells: (string | number)[]): string {
  return cells
    .map((c) => {
      const s = String(c);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    })
    .join(',');
}

function day(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '?';
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

function avgMs(sum: number, requests: number): string {
  if (requests <= 0) return 'n/a';
  return String(Math.round((sum / requests) * 10) / 10);
}

const publicRuns = `JOIN runs r ON r.id = s.run_id
  LEFT JOIN stages st ON st.run_id = s.run_id AND st.idx = s.stage_idx
  WHERE r.visibility = 'public' AND r.kind = 'run'`;

if (command === 'runs') {
  const rows = store.db
    .prepare<
      {
        run_id: string;
        stages: number;
        seconds: number;
        requests: number;
        errors: number;
        first_ms: number | null;
        last_ms: number | null;
      },
      []
    >(
      `SELECT s.run_id AS run_id,
              COUNT(DISTINCT s.stage_idx) AS stages,
              COUNT(*) AS seconds,
              SUM(s.requests) AS requests,
              SUM(s.errors) AS errors,
              MIN(COALESCE(st.started_at, r.started_at)) AS first_ms,
              MAX(COALESCE(st.started_at, r.started_at) + s.second * 1000) AS last_ms
       FROM stage_samples s
       ${publicRuns}
       GROUP BY s.run_id
       ORDER BY MIN(COALESCE(st.started_at, r.started_at)) DESC`,
    )
    .all();
  console.log(csv('run', 'stages', 'seconds', 'requests', 'errors', 'window (UTC)'));
  for (const r of rows) {
    console.log(
      csv(r.run_id, r.stages, r.seconds, r.requests, r.errors, `${day(r.first_ms)} → ${day(r.last_ms)}`),
    );
  }
} else if (command === 'route') {
  const routeId = rest[0];
  if (routeId === undefined || routeId === '') usage();
  const rows = store.db
    .prepare<
      {
        run_id: string;
        stage_idx: number;
        requests: number;
        errors: number;
        latency_sum_ms: number;
        max_ms: number;
        first_ms: number | null;
      },
      [string]
    >(
      `SELECT s.run_id AS run_id, s.stage_idx AS stage_idx,
              SUM(s.requests) AS requests,
              SUM(s.errors) AS errors,
              SUM(s.latency_sum_ms) AS latency_sum_ms,
              MAX(s.latency_max_ms) AS max_ms,
              MIN(COALESCE(st.started_at, r.started_at)) AS first_ms
       FROM stage_samples s
       ${publicRuns}
         AND s.route = ?
       GROUP BY s.run_id, s.stage_idx
       ORDER BY MIN(COALESCE(st.started_at, r.started_at)), s.stage_idx`,
    )
    .all(routeId);
  console.log(csv('run', 'stage', 'requests', 'errors', 'avg ms', 'max ms', 'first sample (UTC)'));
  for (const r of rows) {
    console.log(
      csv(r.run_id, r.stage_idx, r.requests, r.errors, avgMs(r.latency_sum_ms, r.requests), r.max_ms, day(r.first_ms)),
    );
  }
} else if (command === 'worst') {
  const n = /^\d+$/.test(rest[0] ?? '') ? Number(rest[0]) : 10;
  const rows = store.db
    .prepare<
      {
        run_id: string;
        stage_idx: number;
        second: number;
        route: string;
        requests: number;
        errors: number;
        latency_sum_ms: number;
        max_ms: number;
      },
      [number]
    >(
      `SELECT s.run_id AS run_id, s.stage_idx AS stage_idx, s.second AS second, s.route AS route,
              s.requests AS requests, s.errors AS errors,
              s.latency_sum_ms AS latency_sum_ms, s.latency_max_ms AS max_ms
       FROM stage_samples s
       JOIN runs r ON r.id = s.run_id
       WHERE r.visibility = 'public' AND r.kind = 'run' AND s.requests > 0
       ORDER BY (s.latency_sum_ms / s.requests) DESC
       LIMIT ?`,
    )
    .all(n);
  console.log(csv('run', 'stage', 'second', 'route', 'requests', 'errors', 'avg ms', 'max ms'));
  for (const r of rows) {
    console.log(
      csv(r.run_id, r.stage_idx, r.second, r.route, r.requests, r.errors, avgMs(r.latency_sum_ms, r.requests), r.max_ms),
    );
  }
} else {
  usage();
}

store.close();
