import { hasuraAdmin } from "./hasura";
import { newInviteCode } from "./inviteCode";

export async function slugIsTaken(slug: string): Promise<boolean> {
    const data = await hasuraAdmin<{ organizations: Array<{ id: string }> }>(
        `query OrgExists($slug: String!) {
            organizations(where: { slug: { _eq: $slug } }, limit: 1) { id }
        }`,
        { slug },
    );
    return data.organizations.length > 0;
}

export async function createOrganization(slug: string, name: string): Promise<string> {
    const organizationId = crypto.randomUUID();
    await hasuraAdmin(
        `mutation CreateOrg($id: uuid!, $slug: String!, $name: String!) {
            insert_organizations_one(object: { id: $id, slug: $slug, name: $name }) { id }
        }`,
        { id: organizationId, slug, name },
    );
    return organizationId;
}

// A new organisation's first member is invited, never attached: accounts are
// not email-verified, so only the code sent to the address proves it.
export async function createInvite(
    organizationId: string,
    email: string,
    createdBy: string | null,
): Promise<string> {
    const { code, token } = newInviteCode();
    await hasuraAdmin(
        `mutation CreateInvite($organizationId: uuid!, $email: String!, $createdBy: uuid, $token: uuid!) {
            insert_invites_one(object: {
                organization_id: $organizationId,
                email: $email,
                created_by: $createdBy,
                token: $token
            }) { id }
        }`,
        { organizationId, email, createdBy, token },
    );
    return code;
}
