import { describe, expect, it } from "vitest";
import { summarize, summarizeTraffic, weekStart } from "./platformStats";

describe("platform stats", () => {
    it("weeks start on Monday", () => {
        expect(weekStart(new Date("2026-11-29T12:00:00Z"))).toBe("2026-11-23");
        expect(weekStart(new Date("2026-11-23T00:00:00Z"))).toBe("2026-11-23");
    });

    it("counts certificates per week and per organisation, and pending per organisation", () => {
        const now = new Date("2026-11-29T12:00:00Z");
        const s = summarize(now, {
            organizations: [{ id: "a", slug: "a", name: "A" }, { id: "b", slug: "b", name: "B" }],
            recent: [
                { organization_id: "a", created_at: "2026-11-24T10:00:00Z" },
                { organization_id: "a", created_at: "2026-11-17T10:00:00Z" },
                { organization_id: "b", created_at: "2026-11-25T10:00:00Z" },
            ],
            pending: [{ organization_id: "b" }, { organization_id: "b" }],
        });
        expect(s.weeks).toHaveLength(12);
        expect(s.weeks.at(-1)).toEqual({ week: "2026-11-23", certificates: 2 });
        expect(s.weeks.at(-2)).toEqual({ week: "2026-11-16", certificates: 1 });
        expect(s.organizations).toEqual([
            { slug: "b", name: "B", certificates: 1, pending: 2, lastIssued: "2026-11-25T10:00:00Z" },
            { slug: "a", name: "A", certificates: 2, pending: 0, lastIssued: "2026-11-24T10:00:00Z" },
        ]);
    });

    it("adds traffic up per route, busiest first", () => {
        expect(summarizeTraffic([
            { route: "/templates", status_class: 2, count: 3, total_ms: 30 },
            { route: "/org/:slug/submissions", status_class: 2, count: 8, total_ms: 80 },
            { route: "/org/:slug/submissions", status_class: 4, count: 1, total_ms: 10 },
            { route: "/org/:slug/submissions", status_class: 5, count: 1, total_ms: 110 },
        ])).toEqual([
            { route: "/org/:slug/submissions", requests: 10, clientErrors: 1, serverErrors: 1, avgMs: 20 },
            { route: "/templates", requests: 3, clientErrors: 0, serverErrors: 0, avgMs: 10 },
        ]);
    });
});
