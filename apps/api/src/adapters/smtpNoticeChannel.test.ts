import { afterEach, describe, expect, it } from "vitest";
import { smtpConfigFromEnv, smtpNoticeChannel } from "./smtpNoticeChannel";

afterEach(() => {
    for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "NOTIFY_EMAIL_FROM"]) delete process.env[k];
});

describe("smtp notice channel", () => {
    it("is off without a host or a sender", () => {
        process.env.SMTP_HOST = "smtp.example.test";
        expect(smtpConfigFromEnv()).toBeNull();
        process.env.NOTIFY_EMAIL_FROM = "varsel@attester.no";
        expect(smtpConfigFromEnv()).toEqual({ host: "smtp.example.test", port: 587, user: undefined, password: undefined, from: "varsel@attester.no" });
    });

    it("reports a failure by code, never with the address it was sending to", async () => {
        const channel = smtpNoticeChannel({ host: "127.0.0.1", port: 9, from: "varsel@attester.no" });
        const error = await channel.send({ to: ["ola@example.com"], subject: "s", text: "t" }).catch((e: Error) => e);
        expect(String(error)).toMatch(/^Error: SMTP failed: E[A-Z]+/);
        expect(String(error)).not.toContain("ola@example.com");
    });
});
