import { betterAuth } from 'better-auth'
import { twoFactor } from 'better-auth/plugins'
import { pool } from '@/lib/db'
import { sendEmail } from '@/lib/email'

export const auth = betterAuth({
  database: pool,
  plugins: [twoFactor({ issuer: 'Dream Galaxy EST' })],
  databaseHooks: {
    session: {
      create: {
        // Only the newest session per account stays valid (enforced in getSessionUser). Tell the player when
        // a second device signs in so an unexpected login is noticed.
        after: async (session) => {
          try {
            const others = await pool.query('SELECT 1 FROM session WHERE "userId" = $1 AND id <> $2 LIMIT 1', [
              session.userId,
              session.id,
            ])
            if (others.rowCount) {
              await pool.query(
                `INSERT INTO notifications ("userId", type, title, message, link)
                 VALUES ($1, 'system', 'New sign-in detected', 'You signed in on a new device. Other devices were signed out. If this was not you, change your password in Settings.', '/profile')`,
                [session.userId],
              )
            }
          } catch (error) {
            console.error('[auth] session notice failed', error)
          }
        },
      },
    },
  },
  baseURL:
    process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.V0_RUNTIME_URL),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    // Not awaited, so response timing never reveals whether an account exists.
    sendResetPassword: async ({ user, url }) => {
      void (async () => {
        const sent = await sendEmail({
          to: user.email,
          subject: 'Reset your Dream Galaxy EST password',
          text: `Someone asked to reset the password for your Dream Galaxy EST account.\n\nChoose a new password (link expires in 1 hour):\n${url}\n\nIf this was not you, ignore this email. Your password will not change.`,
        })
        // Without an email provider, surface the link in server logs during development only.
        if (!sent && process.env.NODE_ENV === 'development') {
          console.log(`[auth] Password reset link for ${user.email}: ${url}`)
        }
      })()
    },
  },
  trustedOrigins: [
    ...(process.env.NODE_ENV === 'development'
      ? [
          'http://localhost:3000',
          ...(process.env.V0_RUNTIME_URL ? [process.env.V0_RUNTIME_URL] : []),
          ...(process.env.V0_DEV_APP_URL ? [process.env.V0_DEV_APP_URL] : []),
          ...(process.env.V0_BUILD_URL ? [process.env.V0_BUILD_URL] : []),
          ...(process.env.V0_SANDBOX_URL ? [process.env.V0_SANDBOX_URL] : []),
        ]
      : []),
    ...(process.env.NODE_ENV === 'production'
      ? [
          ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
          ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
            : []),
        ]
      : []),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  ...(process.env.NODE_ENV === 'development'
    ? {
        advanced: {
          // Required by the cross-site v0 preview iframe. Without these
          // attributes, login succeeds but the next request appears signed out.
          defaultCookieAttributes: {
            sameSite: 'none' as const,
            secure: true,
          },
        },
      }
    : {}),
})
