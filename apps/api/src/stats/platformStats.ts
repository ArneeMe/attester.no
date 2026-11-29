import { hasuraAdmin } from "../lib/hasura";

const WEEKS = 12;
const DAY = 24 * 3600_000;

type Row = { organization_id: string; created_at?: string };

export type PlatformMetrics = {
    totals: { organizations: number; members: number; templates: number; certificates: number; pending: number };
    weeks: Array<{ week: string; certificates: number }>;
    organizations: Array<{ slug: string; name: string; certificates: number; pending: number; lastIssued: string | null }>;
    users: { total: number; active7: number; active30: number; sessions: number } | null;
};

export type PlatformOps = {
    queues: { notices: number; deliveries: Record<string, number> };
    process: { startedAt: string; memoryMb: number };
    traffic: Array<{ route: string; requests: number; clientErrors: number; serverErrors: number; avgMs: number }>;
};

export function weekStart(d: Date): string {
    const day = (d.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
}

export function summarizeTraffic(rows: Array<{ route: string; status_class: number; count: number; total_ms: number }>): PlatformOps["traffic"] {
    const routes = new Map<string, { requests: number; clientErrors: number; serverErrors: number; ms: number }>();
    for (const r of rows) {
        const t = routes.get(r.route) ?? { requests: 0, clientErrors: 0, serverErrors: 0, ms: 0 };
        t.requests += r.count;
        t.ms += Number(r.total_ms);
        if (r.status_class === 4) t.clientErrors += r.count;
        if (r.status_class === 5) t.serverErrors += r.count;
        routes.set(r.route, t);
    }
    return [...routes]
        .map(([route, { ms, ...t }]) => ({ route, ...t, avgMs: t.requests ? Math.round(ms / t.requests) : 0 }))
        .sort((a, b) => b.requests - a.requests);
}

export function summarize(
    now: Date,
    data: {
        organizations: Array<{ id: string; slug: string; name: string }>;
        recent: Row[];
        pending: Row[];
    },
): Pick<PlatformMetrics, "weeks" | "organizations"> {
    const weeks = new Map<string, number>();
    for (let i = WEEKS - 1; i >= 0; i--) weeks.set(weekStart(new Date(now.getTime() - i * 7 * DAY)), 0);
    const perOrg = new Map(data.organizations.map((o) => [o.id, { certificates: 0, pending: 0, lastIssued: null as string | null }]));
    for (const c of data.recent) {
        const w = weekStart(new Date(c.created_at!));
        if (weeks.has(w)) weeks.set(w, weeks.get(w)! + 1);
        const o = perOrg.get(c.organization_id);
        if (!o) continue;
        o.certificates++;
        if (!o.lastIssued || c.created_at! > o.lastIssued) o.lastIssued = c.created_at!;
    }
    for (const s of data.pending) {
        const o = perOrg.get(s.organization_id);
        if (o) o.pending++;
    }
    return {
        weeks: [...weeks].map(([week, certificates]) => ({ week, certificates })),
        organizations: data.organizations
            .map((o) => ({ slug: o.slug, name: o.name, ...perOrg.get(o.id)! }))
            .sort((a, b) => b.pending - a.pending || b.certificates - a.certificates),
    };
}

const startedAt = new Date().toISOString();

async function userStats(now: Date): Promise<PlatformMetrics["users"]> {
    try {
        const d = await hasuraAdmin<{
            total: { aggregate: { count: number } };
            active7: { aggregate: { count: number } };
            active30: { aggregate: { count: number } };
            sessions: { aggregate: { count: number } };
        }>(
            `query UserStats($d7: timestamptz!, $d30: timestamptz!, $now: timestamptz!) {
                total: usersAggregate { aggregate { count } }
                active7: usersAggregate(where: { lastSeen: { _gte: $d7 } }) { aggregate { count } }
                active30: usersAggregate(where: { lastSeen: { _gte: $d30 } }) { aggregate { count } }
                sessions: authRefreshTokensAggregate(where: { expiresAt: { _gt: $now } }) { aggregate { count } }
            }`,
            {
                d7: new Date(now.getTime() - 7 * DAY).toISOString(),
                d30: new Date(now.getTime() - 30 * DAY).toISOString(),
                now: now.toISOString(),
            },
        );
        return {
            total: d.total.aggregate.count,
            active7: d.active7.aggregate.count,
            active30: d.active30.aggregate.count,
            sessions: d.sessions.aggregate.count,
        };
    } catch {
        return null;
    }
}

export async function platformMetrics(now: Date = new Date()): Promise<PlatformMetrics> {
    const since = new Date(now.getTime() - WEEKS * 7 * DAY).toISOString();
    const [d, users] = await Promise.all([
        hasuraAdmin<{
            organizations: Array<{ id: string; slug: string; name: string }>;
            members: { aggregate: { count: number } };
            templates: { aggregate: { count: number } };
            certificates: { aggregate: { count: number } };
            recent: Row[];
            pending: Row[];
        }>(
            `query PlatformMetrics($since: timestamptz!) {
                organizations(order_by: { name: asc }) { id slug name }
                members: user_organizations_aggregate { aggregate { count } }
                templates: templates_aggregate { aggregate { count } }
                certificates: certificates_aggregate { aggregate { count } }
                recent: certificates(where: { created_at: { _gte: $since } }) { organization_id created_at }
                pending: submissions(where: { issued_at: { _is_null: true } }) { organization_id }
            }`,
            { since },
        ),
        userStats(now),
    ]);
    return {
        totals: {
            organizations: d.organizations.length,
            members: d.members.aggregate.count,
            templates: d.templates.aggregate.count,
            certificates: d.certificates.aggregate.count,
            pending: d.pending.length,
        },
        ...summarize(now, d),
        users,
    };
}

export async function platformOps(now: Date = new Date()): Promise<PlatformOps> {
    const d = await hasuraAdmin<{
        notices: { aggregate: { count: number } };
        deliveries: Array<{ status: string }>;
        traffic: Array<{ route: string; status_class: number; count: number; total_ms: number }>;
    }>(
        `query PlatformOps($trafficSince: date!) {
            notices: notices_aggregate { aggregate { count } }
            deliveries { status }
            traffic: request_stats(where: { day: { _gte: $trafficSince } }) { route status_class count total_ms }
        }`,
        { trafficSince: new Date(now.getTime() - 30 * DAY).toISOString().slice(0, 10) },
    );
    const deliveries: Record<string, number> = {};
    for (const r of d.deliveries) deliveries[r.status] = (deliveries[r.status] ?? 0) + 1;
    return {
        queues: { notices: d.notices.aggregate.count, deliveries },
        process: { startedAt, memoryMb: Math.round(process.memoryUsage().rss / 1e6) },
        traffic: summarizeTraffic(d.traffic),
    };
}
