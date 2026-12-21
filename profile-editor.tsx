'use client'

import { useActionState, useRef, useState } from 'react'
import { Check, Loader2, Upload } from 'lucide-react'
import { saveProfileAction, type ActionState } from '@/app/actions/firestore'
import { PlayerAvatar, AVATAR_IDS } from '@/components/player-avatar'
import { UsernameField } from '@/components/username-field'
import { Button } from '@/components/ui/button'
import { REGIONS } from '@/lib/data'
import { US_STATES } from '@/lib/us-states'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

type ProfileValues = {
  tag: string
  displayName: string
  region: string
  mainGame: string
  bio: string
  city: string
  state: string
  twitch: string
  youtube: string
  avatar: string
}

const AVATAR_SIZE = 192

/** Center-crops to a square and re-encodes as JPEG so the stored avatar stays a few tens of KB. */
async function resizeToAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.82)
}

export function ProfileEditor({ profile }: { profile: ProfileValues }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveProfileAction, {})
  const [avatar, setAvatar] = useState(profile.avatar)
  const [uploadError, setUploadError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Choose a JPEG, PNG or WebP image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('That image is over 8 MB. Choose a smaller one.')
      return
    }
    try {
      setAvatar(await resizeToAvatar(file))
    } catch {
      setUploadError('Could not read that image. Try another one.')
    }
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <fieldset className="flex flex-col gap-2 sm:col-span-2">
        <legend className="mb-1 text-xs font-medium text-muted-foreground">Avatar</legend>
        <input type="hidden" name="avatar" value={avatar} />
        <div className="flex flex-wrap gap-3">
          {AVATAR_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={avatar === id}
              aria-label={`Use the ${id} avatar`}
              onClick={() => setAvatar(id)}
              className={cn(
                'rounded-2xl p-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                avatar === id ? 'ring-2 ring-primary' : 'opacity-70 hover:opacity-100',
              )}
            >
              <PlayerAvatar avatar={id} tag={profile.tag} className="size-14 rounded-2xl text-lg" />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {avatar.startsWith('data:image/') ? (
            <PlayerAvatar avatar={avatar} tag={profile.tag} className="size-14 rounded-2xl ring-2 ring-primary" />
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Upload a profile picture"
            onChange={onFile}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload aria-hidden="true" />
            {avatar.startsWith('data:image/') ? 'Replace picture' : 'Upload profile picture'}
          </Button>
          {avatar.startsWith('data:image/') ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => setAvatar(profile.avatar.startsWith('data:image/') ? AVATAR_IDS[0] : profile.avatar)}>
              Remove
            </Button>
          ) : null}
        </div>
        {uploadError ? (
          <p role="alert" className="text-xs text-destructive">
            {uploadError}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">JPEG, PNG or WebP. Photos are cropped square and resized. Remember to save changes.</p>
        )}
      </fieldset>

      <UsernameField defaultValue={profile.tag} />
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Display name</span>
        <input name="displayName" defaultValue={profile.displayName} maxLength={40} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">City</span>
        <input name="city" defaultValue={profile.city} maxLength={60} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">State</span>
        <select name="state" defaultValue={profile.state} className={fieldClass}>
          <option value="">Select</option>
          {US_STATES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Region</span>
        <select name="region" defaultValue={profile.region} className={fieldClass}>
          {REGIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Main game</span>
        <input name="mainGame" defaultValue={profile.mainGame} maxLength={40} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Twitch username</span>
        <input name="twitch" defaultValue={profile.twitch} maxLength={25} placeholder="yourchannel" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">YouTube channel URL</span>
        <input
          name="youtube"
          defaultValue={profile.youtube}
          placeholder="https://youtube.com/@yourhandle"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Bio</span>
        <textarea name="bio" defaultValue={profile.bio} rows={3} maxLength={160} className={fieldClass} />
      </label>
      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        {state.error ? (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        ) : null}
        {state.ok && !pending ? (
          <span role="status" className="flex items-center gap-1 text-sm text-success">
            <Check className="size-4" aria-hidden="true" />
            Profile saved
          </span>
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="px-5">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Save changes
        </Button>
      </div>
    </form>
  )
}
