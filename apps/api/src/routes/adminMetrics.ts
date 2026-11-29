import { json } from "../http";
import { requirePlatformAdmin } from "../lib/platformAdmin";
import { serverError } from "../lib/apiError";
import { platformMetrics } from "../stats/platformStats";

export async function GET(req: Request) {
    const auth = await requirePlatformAdmin(req);
    if (auth instanceof Response) return auth;

    try {
        return json(await platformMetrics());
    } catch (e) {
        return serverError(e, "api/admin/metrics");
    }
}
