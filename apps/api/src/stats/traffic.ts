import { hasuraAdmin } from "../lib/hasura";

// Counts per day, route pattern and status class. A route is a pattern, so a
// row says how much a kind of request was used, never by whom or for what.
export const TRAFFIC_RETENTION_DAYS = 400;
const MAX_TRACKED = 2000;
const DAY = 24 * 3600_000;

type Key = { day: string; route: string; status_class: number };
type Counts = { count: number; total_ms: number };

const pending = new Map<string, Key & Counts>();

export function countRequest(route: string, status: number, ms: number, now: Date = new Date()): void {
    const key = { day: now.toISOString().slice(0, 10), route, status_class: Math.floor(status / 100) };
    const id = `${key.day}|${key.route}|${key.status_class}`;
    let entry = pending.get(id);
    if (!entry) {
        if (pending.size >= MAX_TRACKED) return;
        entry = { ...key, count: 0, total_ms: 0 };
        pending.set(id, entry);
    }
    entry.count++;
    entry.total_ms += Math.max(0, Math.round(ms));
}

/** Never throws. Counts that fail to be written are kept for the next round. */
export async function flushTraffic(): Promise<void> {
    const entries = [...pending.values()];
    pending.clear();
    for (const e of entries) {
        try {
            await hasuraAdmin(
                `mutation FlushRequestStats($day: date!, $route: String!, $status_class: smallint!, $count: Int!, $total_ms: bigint!) {
                    insert_request_stats_one(
                        object: { day: $day, route: $route, status_class: $status_class }
                        on_conflict: { constraint: request_stats_pkey, update_columns: [] }
                    ) { day }
                    update_request_stats_by_pk(
                        pk_columns: { day: $day, route: $route, status_class: $status_class }
                        _inc: { count: $count, total_ms: $total_ms }
                    ) { count }
                }`,
                e,
            );
        } catch {
            const id = `${e.day}|${e.route}|${e.status_class}`;
            const back = pending.get(id);
            if (back) {
                back.count += e.count;
                back.total_ms += e.total_ms;
            } else if (pending.size < MAX_TRACKED) {
                pending.set(id, e);
            }
        }
    }
}

/** Never throws. */
export async function pruneTraffic(now: Date = new Date()): Promise<void> {
    try {
        await hasuraAdmin(
            `mutation PruneRequestStats($before: date!) {
                delete_request_stats(where: { day: { _lt: $before } }) { affected_rows }
            }`,
            { before: new Date(now.getTime() - TRAFFIC_RETENTION_DAYS * DAY).toISOString().slice(0, 10) },
        );
    } catch {
        // The next round tries again.
    }
}
