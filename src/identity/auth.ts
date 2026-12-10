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
        DATABASE_URL: z.string().min(1),
        BETTER_AUTH_SECRET: z.string().min(32),
        BETTER_AUTH_URL: origin,
        WEB_ORIGIN: origin,
        SMTP_URL: z.url(),
        MAIL_FROM: z.email()
    })
    .parse(process.env)
if (production && [config.BETTER_AUTH_URL, config.WEB_ORIGIN].some((url) => !url.startsWith('https://'))) {
    throw new Error('Production origins require HTTPS')
}
const mailer = nodemailer.createTransport(config.SMTP_URL)
export async function sendMail(to: string, subject: string, text: string) {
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
