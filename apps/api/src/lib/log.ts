import { requestContext } from "./requestContext";

// One JSON object per line on stdout. That is the whole logging interface:
// any collector reads it, and nothing here depends on a host or a vendor.

type Level = "info" | "warn" | "error";
type Fields = Record<string, string | number | boolean | null | undefined>;

/**
 * Makes free text safe to keep. Error messages from Hasura, a JSON parser or
 * a provider can quote the value that caused them, and that value may be a
 * volunteer's. Everything that could be data goes: quoted text, emails, ids
 * and long digit runs. What stays is the shape of the message.
 */
// For stack traces, where line and column numbers must survive. A frame is
// a function name and a code position; anything that is not one is dropped.
export function scrubStack(stack: string): string {
    return stack
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => /^at\s|^[\w$.<>/\[\]*]*@(?:https?:|webpack|\/)/.test(line))
        .slice(0, 10)
        .map((line) =>
            line
                .replace(/\?[^\s):]*/g, "")
                .replace(/"(?:[^"\\]|\\.)*"/g, '"…"')
                .replace(/'(?:[^'\\]|\\.)*'/g, "'…'")
                .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}(?![\w/.:])/gi, "<email>")
                .slice(0, 300),
        )
        .join("\n");
}

export function scrub(text: string): string {
    return text
        .replace(/(\S)[?#]\S+/g, "$1")
        .replace(/"(?:[^"\\]|\\.)*"/g, '"…"')
        .replace(/'(?:[^'\\]|\\.)*'/g, "'…'")
        .replace(/`[^`]*`/g, "`…`")
        .replace(/«[^»]*»/g, "«…»")
        .replace(/“[^”]*”/g, "“…”")
        .replace(/‘[^’]*’/g, "‘…’")
        .replace(/[^\s@"'<>]+(?:@|%40)[^\s@"'<>]+\.[^\s@"'<>]+/gi, "<email>")
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
        .replace(/\+?\d(?:[ .-]?\d){4,}/g, "#")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 300);
}

export function log(level: Level, event: string, fields: Fields = {}): void {
    const ctx = requestContext();
    const line = JSON.stringify({
        time: new Date().toISOString(),
        level,
        event,
        ...(ctx ? { requestId: ctx.id, method: ctx.method, route: ctx.route } : {}),
        ...fields,
    });
    if (level === "error") console.error(line);
    else console.log(line);
}
