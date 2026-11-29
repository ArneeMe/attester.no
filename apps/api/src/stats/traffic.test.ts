import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countRequest, flushTraffic, pruneTraffic } from "./traffic";

type Call = { query: string; variables: Record<string, unknown> };
let calls: Call[];
let fail: boolean;

beforeEach(async () => {
    process.env.HASURA_GRAPHQL_URL = "http://hasura.test/v1/graphql";
    process.env.NHOST_ADMIN_SECRET = "test-secret";
    calls = [];
    fail = false;
    vi.stubGlobal("fetch", async (_input: unknown, init?: RequestInit) => {
        if (fail) throw new Error("down");
        calls.push(JSON.parse(String(init?.body)) as Call);
        return Response.json({ data: {} });
    });
    await flushTraffic();
    calls = [];
});

afterEach(() => vi.unstubAllGlobals());

describe("traffic", () => {
    it("adds requests up per day, route and status class", async () => {
        const now = new Date("2026-11-29T12:00:00Z");
        countRequest("/org/:slug/submissions", 200, 10, now);
        countRequest("/org/:slug/submissions", 201, 30, now);
        countRequest("/org/:slug/submissions", 404, 5, now);
        await flushTraffic();
        expect(calls.map((c) => c.variables)).toEqual([
            { day: "2026-11-29", route: "/org/:slug/submissions", status_class: 2, count: 2, total_ms: 40 },
            { day: "2026-11-29", route: "/org/:slug/submissions", status_class: 4, count: 1, total_ms: 5 },
        ]);
        await flushTraffic();
        expect(calls).toHaveLength(2);
    });

    it("keeps counts that could not be written for the next round", async () => {
        const now = new Date("2026-11-29T12:00:00Z");
        countRequest("/templates", 200, 10, now);
        fail = true;
        await flushTraffic();
        countRequest("/templates", 200, 20, now);
        fail = false;
        await flushTraffic();
        expect(calls.map((c) => c.variables)).toEqual([
            { day: "2026-11-29", route: "/templates", status_class: 2, count: 2, total_ms: 30 },
        ]);
    });

    it("deletes days older than the retention window", async () => {
        await pruneTraffic(new Date("2026-11-29T12:00:00Z"));
        expect(calls[0].variables).toEqual({ before: "2025-10-25" });
    });
});
