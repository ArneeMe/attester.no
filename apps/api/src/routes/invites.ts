import { json } from "../http";
import { hasuraAdmin } from "../lib/hasura";
import { createInvite } from "../lib/createOrg";
import { requireOrgMemberBySlug } from "../lib/apiAuth";
import { sendInviteEmail } from "../lib/notify";
import { serverError } from "../lib/apiError";
import { isEmail } from "../lib/input";

export async function POST(
    req: Request,
    { params }: { params: Promise<{ slug: string }> },
) {
    const { slug } = await params;
    const auth = await requireOrgMemberBySlug(req, slug);
    if (auth instanceof Response) return auth;

    const { email } = await req.json().catch(() => ({} as { email?: unknown }));
    if (!isEmail(email)) {
        return json({ error: "Ugyldig e-postadresse" }, { status: 400 });
    }
    const normalized = email.trim().toLowerCase();

    try {
        const [code, org] = await Promise.all([
            createInvite(auth.organizationId, normalized, auth.userId),
            hasuraAdmin<{ organizations: Array<{ name: string }> }>(
                `query OrgName($id: uuid!) {
                    organizations(where: { id: { _eq: $id } }, limit: 1) { name }
                }`,
                { id: auth.organizationId },
            ),
        ]);
        const orgName = org.organizations[0]?.name ?? slug;
        const emailed = await sendInviteEmail(normalized, orgName, code);
        // Sent by email, the code stays with the invited person. Handing it to
        // the inviter too would let them redeem it from an account of their own.
        return json({ code: emailed ? null : code, emailed });
    } catch (e) {
        return serverError(e, "api/org/[slug]/invites");
    }
}
