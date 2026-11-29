import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNoticeChannelForTests } from "../channels";
import type { Notice } from "../ports";
import { notifyPlatformOwner, resetOwnerNotificationsForTests } from "./notifyOwner";

let sent: Notice[];

beforeEach(() => {
    sent = [];
    resetOwnerNotificationsForTests();
    process.env.PLATFORM_ADMIN_EMAILS = "eier@attester.no, Nestleder@attester.no";
    useNoticeChannelForTests({ async send(n) { sent.push(n); } });
    vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
    delete process.env.PLATFORM_ADMIN_EMAILS;
    useNoticeChannelForTests(undefined);
    vi.restoreAllMocks();
});

describe("notifyPlatformOwner", () => {
    it("emails every platform admin, without a link", async () => {
        await notifyPlatformOwner("Emne", "En organisasjon venter.");
        expect(sent).toHaveLength(1);
        expect(sent[0].to).toEqual(["eier@attester.no", "nestleder@attester.no"]);
        expect(sent[0].text).not.toMatch(/https?:/);
    });

    it("sends at most one an hour", async () => {
        const t = Date.now();
        await notifyPlatformOwner("Emne", "Tekst", t);
        await notifyPlatformOwner("Emne", "Tekst", t + 30 * 60 * 1000);
        await notifyPlatformOwner("Emne", "Tekst", t + 61 * 60 * 1000);
        expect(sent).toHaveLength(2);
    });

    it("sends nothing without email or platform admins", async () => {
        useNoticeChannelForTests(null);
        await notifyPlatformOwner("Emne", "Tekst");
        useNoticeChannelForTests({ async send(n) { sent.push(n); } });
        delete process.env.PLATFORM_ADMIN_EMAILS;
        await notifyPlatformOwner("Emne", "Tekst");
        expect(sent).toHaveLength(0);
    });

    it("does not throw when sending fails", async () => {
        useNoticeChannelForTests({ async send() { throw new Error("down"); } });
        await expect(notifyPlatformOwner("Emne", "Tekst")).resolves.toBeUndefined();
    });
});
