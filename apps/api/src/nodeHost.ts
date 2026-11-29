import type { IncomingMessage, ServerResponse } from "node:http";

// Templates carry a PDF of up to 5 MB plus its layout; assets carry images.
export const MAX_BODY_BYTES = 12 * 1024 * 1024;
// Everything else is a form or a small command. The limit is chosen before
// anyone is signed in, so it goes by route: a made-up Authorization header
// must not buy room to make the server hold megabytes.
export const MAX_SMALL_BODY_BYTES = 128 * 1024;
const UPLOAD_ROUTE = /^\/v1\/org\/[^/]+\/(?:templates|assets)(?:\/[^/]+)?\/?$/;

export class BodyTooLarge extends Error {}

function readBody(req: IncomingMessage): Promise<Buffer | undefined> {
    if (req.method === "GET" || req.method === "HEAD") return Promise.resolve(undefined);
    const path = (req.url ?? "/").split("?")[0];
    const limit = req.headers.authorization && UPLOAD_ROUTE.test(path) ? MAX_BODY_BYTES : MAX_SMALL_BODY_BYTES;
    if (Number(req.headers["content-length"] ?? 0) > limit) return Promise.reject(new BodyTooLarge());
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let size = 0;
        req.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > limit) {
                req.destroy();
                reject(new BodyTooLarge());
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks)));
        req.on("error", reject);
    });
}

export async function toRequest(req: IncomingMessage): Promise<Request> {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    }
    // The host header is only used to form a valid URL. Links the API hands
    // out are built from PUBLIC_APP_URL, never from this.
    const url = new URL(req.url ?? "/", "http://api.internal");
    const body = await readBody(req);
    return new Request(url, {
        method: req.method,
        headers,
        body: body && body.length > 0 ? new Uint8Array(body) : undefined,
    });
}

export async function sendResponse(res: ServerResponse, response: Response): Promise<void> {
    res.statusCode = response.status;
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.end(Buffer.from(await response.arrayBuffer()));
}
