import { describe, expect, it } from "vitest";
import { newInviteCode, tokenFromCode } from "./inviteCode";

describe("invite code", () => {
    it("is eight easy characters, and only its hash is the token", () => {
        const { code, token } = newInviteCode();
        expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
        expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
        expect(token).not.toContain(code.replace("-", "").toLowerCase());
    });

    it("forgives case, spaces and the dash", () => {
        const { code, token } = newInviteCode();
        expect(tokenFromCode(code.toLowerCase().replace("-", " "))).toBe(token);
    });

    it("refuses anything that cannot be a code", () => {
        expect(tokenFromCode("55555555-5555-5555-5555-555555555555")).toBeNull();
        expect(tokenFromCode("ABCD-EFG0")).toBeNull();
        expect(tokenFromCode(42)).toBeNull();
    });
});
