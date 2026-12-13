import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import nodemailer from 'nodemailer'
import { z } from 'zod'
import { db } from '../db/database.js'
import { account, session, user, verification } from '../db/schema.js'

const production = process.env.NODE_ENV === 'production'
const origin = z.url().transform((value) => new URL(value).origin)
export const config = z
    .object({
        BETTER_AUTH_SECRET: z.string().min(32),
        BETTER_AUTH_URL: origin,
        WEB_ORIGIN: origin,
        SMTP_URL: production ? z.url() : z.url().optional(),
        MAIL_FROM: z.email()
    })
    .parse(process.env)
if (production && [config.BETTER_AUTH_URL, config.WEB_ORIGIN].some((url) => !url.startsWith('https://'))) {
    throw new Error('Production origins require HTTPS')
}
const mailer = config.SMTP_URL ? nodemailer.createTransport(config.SMTP_URL) : undefined
export async function sendMail(to: string, subject: string, text: string) {
    if (!mailer) {
        await mkdir('.local/mail', { recursive: true, mode: 0o700 })
        const file = `.local/mail/${Date.now()}-${randomUUID()}.txt`
        await writeFile(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600, flag: 'wx' })
        return
    }
    await mailer.sendMail({ from: config.MAIL_FROM, to, subject, text })
}
export const auth = betterAuth({
    appName: 'RelayDesk',
    baseURL: config.BETTER_AUTH_URL,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.WEB_ORIGIN],
    database: drizzleAdapter(db, { provider: 'pg', schema: { account, session, user, verification } }),
    emailAndPassword: {
        enabled: true,
        minPasswordLength: 10,
        requireEmailVerification: true,
        sendResetPassword: async ({ user, url }) => sendMail(user.email, 'Reset your RelayDesk password', url),
        revokeSessionsOnPasswordReset: true
    },
    emailVerification: {
        sendOnSignUp: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }) => sendMail(user.email, 'Verify your RelayDesk email address', url)
    },
    rateLimit: { enabled: true },
    advanced: { useSecureCookies: production, ipAddress: { ipAddressHeaders: ['x-relaydesk-client-ip'] } }
})
