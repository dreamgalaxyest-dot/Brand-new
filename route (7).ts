import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { runPayouts } from '@/lib/payouts'

export const dynamic = 'force-dynamic'

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

/** Weekly Friday disbursement of approved payouts, triggered by Vercel Cron (see vercel.json). */
export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
  try {
    return NextResponse.json(await runPayouts())
  } catch (error) {
    console.error('[cron-payouts] failed', error)
    return NextResponse.json({ error: 'Payout run failed.' }, { status: 500 })
  }
}
