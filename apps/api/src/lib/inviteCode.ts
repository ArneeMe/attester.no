import { createHash, randomInt } from "node:crypto";

// No 0/O, 1/I/L or U: easy to read aloud and to type from an email.
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const LENGTH = 8;

/**
 * The invite's secret. Only a hash of the code is stored, in the existing
 * uuid `token` column, so a copy of the database cannot redeem an invite.
 */
export function newInviteCode(): { code: string; token: string } {
    let raw = "";
    for (let i = 0; i < LENGTH; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
    const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    return { code, token: tokenFromCode(code)! };
}

export function tokenFromCode(input: unknown): string | null {
    if (typeof input !== "string") return null;
    const raw = input.toUpperCase().replace(/[\s-]/g, "");
    if (raw.length !== LENGTH || [...raw].some((c) => !ALPHABET.includes(c))) return null;
    const h = createHash("sha256").update(raw).digest("hex");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
