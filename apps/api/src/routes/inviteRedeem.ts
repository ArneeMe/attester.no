import { json } from "../http";
import { hasuraAdmin } from "../lib/hasura";
import { requireSession } from "../lib/apiAuth";
import { getUsersByIds } from "../lib/authUsers";
import { serverError } from "../lib/apiError";
import { tokenFromCode } from "../lib/inviteCode";

type InviteRow = {
    id: string;
    organization_id: string;
    email: string;
    expires_at: string;
    redeemed_at: string | null;
};

/**
 * Redeem an invite code. Accounts are not email-verified, so the code, which
 * only reached the invited mailbox, is the proof. The caller's email must
 * also match, so a leaked code alone grants nothing.
 */
export async function POST(req: Request) {
    const session = await requireSession(req);
    if (session instanceof Response) return session;

    const { code } = await req.json().catch(() => ({} as { code?: unknown }));
    const token = tokenFromCode(code);
    if (!token) {
        return json({ error: "Koden er feil eller utløpt" }, { status: 404 });
    }

    try {
        const data = await hasuraAdmin<{ invites: InviteRow[] }>(
            `query GetInvite($token: uuid!) {
                invites(where: { token: { _eq: $token } }, limit: 1) {
                    id organization_id email expires_at redeemed_at
                }
            }`,
            { token },
        );
        const invite = data.invites[0];
        if (!invite || invite.redeemed_at || Date.parse(invite.expires_at) < Date.now()) {
            return json({ error: "Koden er feil eller utløpt" }, { status: 404 });
        }

        const [user] = await getUsersByIds([session.userId]);
        if (!user?.email || user.email.toLowerCase() !== invite.email.toLowerCase()) {
            return json(
                { error: "Koden gjelder en annen e-postadresse enn kontoen din" },
                { status: 403 },
            );
        }

        const existing = await hasuraAdmin<{ user_organizations: Array<{ user_id: string }> }>(
            `query AlreadyMember($userId: uuid!, $organizationId: uuid!) {
                user_organizations(where: {
                    user_id: { _eq: $userId },
                    organization_id: { _eq: $organizationId }
                }, limit: 1) { user_id }
            }`,
            { userId: session.userId, organizationId: invite.organization_id },
        );
        if (existing.user_organizations.length === 0) {
            await hasuraAdmin(
                `mutation Join($userId: uuid!, $organizationId: uuid!) {
                    insert_user_organizations_one(object: {
                        user_id: $userId,
                        organization_id: $organizationId
                    }) { user_id }
                }`,
                { userId: session.userId, organizationId: invite.organization_id },
            );
        }
        await hasuraAdmin(
            `mutation MarkRedeemed($id: uuid!) {
                update_invites_by_pk(pk_columns: { id: $id }, _set: { redeemed_at: "now()" }) { id }
            }`,
            { id: invite.id },
        );

        const org = await hasuraAdmin<{ organizations: Array<{ slug: string; name: string }> }>(
            `query OrgById($id: uuid!) {
                organizations(where: { id: { _eq: $id } }, limit: 1) { slug name }
            }`,
            { id: invite.organization_id },
        );
        return json({ organization: org.organizations[0] ?? null });
    } catch (e) {
        return serverError(e, "api/invites/redeem");
    }
}
