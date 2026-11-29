import { json } from "../http";
import { requirePlatformAdmin } from "../lib/platformAdmin";
import { serverError } from "../lib/apiError";
import { platformOps } from "../stats/platformStats";

export async function GET(req: Request) {
    const auth = await requirePlatformAdmin(req);
    if (auth instanceof Response) return auth;

    try {
        return json(await platformOps());
    } catch (e) {
        return serverError(e, "api/admin/ops");
    }
}
