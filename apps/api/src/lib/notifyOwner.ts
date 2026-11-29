import { noticeChannel } from "../channels";
import { log } from "./log";
import { platformAdminEmails } from "./platformAdmin";

// Tells the platform admins by email that something waits for them. Like
// every email here, it says only that, with no link and nothing from the
// request. At most one an hour, so a script filing requests cannot flood the
// owner's inbox. Never throws.
const QUIET_MS = 60 * 60 * 1000;
let lastSent = 0;

export async function notifyPlatformOwner(subject: string, text: string, now: number = Date.now()): Promise<void> {
    const channel = noticeChannel();
    const to = [...platformAdminEmails()];
    if (!channel || to.length === 0 || now - lastSent < QUIET_MS) return;
    lastSent = now;
    try {
        await channel.send({ to, subject, text });
    } catch (e) {
        log("warn", "owner_notification_failed", { kind: (e as Error).name });
    }
}

export function resetOwnerNotificationsForTests(): void {
    lastSent = 0;
}
