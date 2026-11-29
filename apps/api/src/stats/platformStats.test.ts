import { describe, expect, it } from "vitest";
import { summarize, weekStart } from "./platformStats";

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
});
