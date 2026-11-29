import { noticeChannel } from "../channels";

/**
 * Email an org invite code. Returns true if an email was actually sent,
 * false when no provider is configured (caller then shows the code for
 * manual sharing) or the send failed.
 */
export async function sendInviteEmail(
    to: string,
    orgName: string,
    code: string,
): Promise<boolean> {
    const channel = noticeChannel();
    if (!channel) return false;
    try {
        await channel.send({
            to: [to],
            subject: `Du er invitert til ${orgName} på attester.no`,
            text:
                `Du er invitert som administrator for ${orgName} på attester.no.\n\n`
                + `Logg inn på attester.no med denne e-postadressen, eller lag en konto med den. `
                + `Skriv så inn denne koden:\n\n${code}\n\n`
                + `Koden virker i 7 dager.`,
        });
        return true;
    } catch {
        return false;
    }
}
