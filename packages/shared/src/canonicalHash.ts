export async function canonicalHash(searchParams: URLSearchParams): Promise<string> {
    const copy = new URLSearchParams(searchParams);
    copy.delete("t");
    const sorted = [...copy.entries()]
        // Fixed to English: the issuer's Node sorts that way, and a browser in
        // Norwegian or Danish would put "aa" after "z".
        .sort(([a], [b]) => a.localeCompare(b, "en"))
        .map(([k, v]) => `${k}=${v}`)
        .join("&");
    const msgBuffer = new TextEncoder().encode(sorted);
    const hashBuffer = await crypto.subtle.digest("SHA-512", msgBuffer);
    return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}
