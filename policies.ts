/** Bump a version to make every user re-accept that document the next time they open the app. */
export const POLICY_VERSIONS = {
  terms: '2026-12-01',
  privacy: '2026-12-01',
  fairPlay: '2026-12-01',
} as const

export type PolicyKey = keyof typeof POLICY_VERSIONS

export type PolicyDoc = {
  key: PolicyKey
  title: string
  authorizeLabel: string
  sections: { heading: string; body: string }[]
}

export const POLICY_DOCS: PolicyDoc[] = [
  {
    key: 'terms',
    title: 'Terms of Service',
    authorizeLabel: 'I have read and authorize the Terms of Service',
    sections: [
      {
        heading: '1. Your account',
        body: 'You must be 18 or older, or the age of majority where you live. You are responsible for activity on your account and for keeping your password private. One person, one account.',
      },
      {
        heading: '2. Competing and backing',
        body: 'Dream Galaxy EST hosts skill-based competitions and crowdfunded matches. Backing a match supports the players and earns Backer Rating; it is not a wager and does not guarantee a return of any kind.',
      },
      {
        heading: '3. Payments and refunds',
        body: 'Pledges are held until a match is funded. If a match is cancelled by staff, every backer is refunded in full and any rating points earned from that match are reversed.',
      },
      {
        heading: '4. Suspension and removal',
        body: 'We may suspend or remove accounts that break these terms or the Fair-Play Rules. You can delete your own account at any time from Settings, subject to settling open matches and balances.',
      },
    ],
  },
  {
    key: 'privacy',
    title: 'Privacy Policy',
    authorizeLabel: 'I agree to the Privacy Policy',
    sections: [
      {
        heading: '1. What we collect',
        body: 'Account details (email, username, display name), gameplay and rating history, linked gaming accounts you connect, and technical data such as IP address and browser when you accept policies or sign in.',
      },
      {
        heading: '2. How we use it',
        body: 'To run matches and rankings, process payouts and refunds, prevent fraud and cheating, and send the notifications you opt into. We do not sell your personal information.',
      },
      {
        heading: '3. Your choices',
        body: 'Edit your profile and notification preferences in Settings at any time. Deleting your account removes your profile and sign-in; financial and audit records are kept in anonymized form as the law requires.',
      },
    ],
  },
  {
    key: 'fairPlay',
    title: 'Fair-Play & Escrow Rules',
    authorizeLabel: 'I accept the Fair-Play & Escrow Rules',
    sections: [
      {
        heading: '1. Fair play',
        body: 'No cheating, match-fixing, boosting, collusion, or use of unauthorized software. Players must report results honestly; disputed results are reviewed by staff and their decision is final.',
      },
      {
        heading: '2. Escrow',
        body: 'Backing funds are held in escrow until the match concludes. Funds are released only when a result is verified, or refunded in full if the match is cancelled.',
      },
      {
        heading: '3. Penalties',
        body: 'Violations can lead to forfeited matches, reversal of rating points, locked accounts, and permanent removal. Overdue extra-backing repayments lock hosting, joining and queuing until settled.',
      },
    ],
  },
]

export type PolicyStatus = {
  current: typeof POLICY_VERSIONS
  accepted: Record<PolicyKey, string | null>
  acceptedAt: string | null
  needsAcceptance: boolean
}
