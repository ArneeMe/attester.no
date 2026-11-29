import { createTransport } from "nodemailer";
import type { Notice, NoticeChannel } from "../ports";

export type SmtpConfig = { host: string; port: number; user?: string; password?: string; from: string };

// The provider's error text can quote an address, so only its code leaves here.
export function smtpNoticeChannel(config: SmtpConfig): NoticeChannel {
    const transport = createTransport({
        host: config.host,
        port: config.port,
        secure: config.port === 465,
        requireTLS: Boolean(config.user),
        auth: config.user ? { user: config.user, pass: config.password } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
    });
    return {
        async send(notice: Notice): Promise<void> {
            try {
                await transport.sendMail({ from: config.from, to: notice.to, subject: notice.subject, text: notice.text });
            } catch (e) {
                const err = e as { code?: string; responseCode?: number };
                throw new Error(`SMTP failed: ${err.code ?? "unknown"} ${err.responseCode ?? ""}`.trim());
            }
        },
    };
}

export function smtpConfigFromEnv(): SmtpConfig | null {
    const host = process.env.SMTP_HOST;
    const from = process.env.NOTIFY_EMAIL_FROM;
    if (!host || !from) return null;
    return {
        host,
        port: Number(process.env.SMTP_PORT ?? 587),
        user: process.env.SMTP_USER || undefined,
        password: process.env.SMTP_PASSWORD || undefined,
        from,
    };
}
