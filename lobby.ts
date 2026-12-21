'use server'

import { revalidatePath } from 'next/cache'
import {
  admitPlayers,
  createOpenLobby,
  joinLobby,
  leaveLobby,
  rejectPlayer,
  reviewResult,
  startLobby,
  submitResult,
  updateSetup,
  type ResultInput,
  type SetupInput,
} from '@/lib/lobby'
import { HttpError, requireUser } from '@/lib/session'

export type LobbyActionState = { error?: string; ok?: boolean; id?: string }

function fail(error: unknown): LobbyActionState {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[lobby] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

async function run(work: () => Promise<string | void>, paths: string[] = []): Promise<LobbyActionState> {
  try {
    const id = await work()
    for (const path of paths) revalidatePath(path)
    return { ok: true, id: id ?? undefined }
  } catch (error) {
    return fail(error)
  }
}

export async function goLiveAction(input: SetupInput): Promise<LobbyActionState> {
  return run(async () => createOpenLobby(await requireUser(), input), ['/matches'])
}

export async function updateSetupAction(id: string, input: SetupInput): Promise<LobbyActionState> {
  return run(async () => {
    await updateSetup(await requireUser(), id, input)
  })
}

export async function joinLobbyAction(id: string, side: 'A' | 'B'): Promise<LobbyActionState> {
  return run(async () => {
    await joinLobby(await requireUser(), id, side)
  }, ['/matches'])
}

export async function admitPlayersAction(id: string, target: string): Promise<LobbyActionState> {
  return run(async () => {
    await admitPlayers(await requireUser(), id, target)
  })
}

export async function rejectPlayerAction(id: string, targetId: string): Promise<LobbyActionState> {
  return run(async () => {
    await rejectPlayer(await requireUser(), id, targetId)
  })
}

export async function startLobbyAction(id: string): Promise<LobbyActionState> {
  return run(async () => {
    await startLobby(await requireUser(), id)
  }, ['/matches'])
}

export async function leaveLobbyAction(id: string): Promise<LobbyActionState> {
  return run(async () => {
    await leaveLobby(await requireUser(), id)
  }, ['/matches'])
}

export async function submitResultAction(id: string, input: ResultInput): Promise<LobbyActionState> {
  return run(async () => {
    await submitResult(await requireUser(), id, input)
  }, ['/admin/results'])
}

export async function reviewResultAction(
  id: string,
  decision: 'verify' | 'reject',
  winnerOverride: string,
  reviewNote: string,
): Promise<LobbyActionState> {
  return run(async () => {
    await reviewResult(await requireUser(), id, decision, winnerOverride, reviewNote)
  }, ['/admin/results', '/admin/matches'])
}
