'use client'

import { useEffect, useRef } from 'react'

type RGB = readonly [number, number, number]

type Star = {
  x: number
  y: number
  size: number
  depth: number
  phase: number
  twinkle: number
  fill: string
  sprite: number
  flare: boolean
}

type Mote = {
  x: number
  y: number
  size: number
  depth: number
  phase: number
  vx: number
  vy: number
  sprite: number
}

type Orb = {
  x: number
  y: number
  pad: number
  depth: number
  phase: number
  sprite: HTMLCanvasElement
}

type Meteor = { x: number; y: number; vx: number; vy: number; born: number; tint: number }

type Scene = {
  width: number
  height: number
  dpr: number
  cx: number
  cy: number
  radius: number
  nebula: HTMLCanvasElement
  outerArms: HTMLCanvasElement
  innerCore: HTMLCanvasElement
  sprites: HTMLCanvasElement[]
  orbs: Orb[]
  stars: Star[]
  motes: Mote[]
}

// Canvas can't read the oklch design tokens directly; these are the sRGB equivalents of
// --background, --primary (violet) and --accent (cyan), plus a warm white for the core.
// MAGENTA and ORANGE are the Tune-world and basketball accents, kept faint so violet stays dominant.
const BG_RGB: RGB = [8, 7, 22]
const BACKGROUND = `rgb(${BG_RGB.join(', ')})`
const VIOLET: RGB = [139, 92, 246]
const CYAN: RGB = [64, 214, 232]
const INDIGO: RGB = [88, 80, 236]
const MAGENTA: RGB = [214, 76, 224]
const ORANGE: RGB = [255, 140, 56]
const WARM: RGB = [255, 228, 244]
const STAR_WHITE: RGB = [236, 240, 255]

const TILT = -0.38
const FLATTEN = 0.46
const PULSE_SECONDS = 5.5
const RING_SECONDS = 7
const MAX_DPR = 1.5

function rgba([r, g, b]: RGB, a: number) {
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gaussian(rand: () => number) {
  return (rand() + rand() + rand() + rand() - 2) / 2
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  return canvas
}

function softBlob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: RGB, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(color, alpha))
  g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

function buildNebula(width: number, height: number, dpr: number, rand: () => number) {
  const canvas = makeCanvas(width * dpr, height * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.globalCompositeOperation = 'lighter'
  const span = Math.max(width, height)

  softBlob(ctx, width * 0.08, height * 0.02, span * 0.6, VIOLET, 0.2)
  softBlob(ctx, width * 0.95, height * 1.02, span * 0.55, CYAN, 0.1)
  softBlob(ctx, width * 0.45, height * 0.75, span * 0.5, INDIGO, 0.09)
  softBlob(ctx, width * 0.88, height * 0.12, span * 0.4, MAGENTA, 0.08)
  softBlob(ctx, width * 0.1, height * 0.95, span * 0.32, ORANGE, 0.045)

  // Drifting dust ribbons: chains of soft blobs along a wavy line read as nebula filaments.
  const ribbons: [RGB, RGB][] = [
    [VIOLET, MAGENTA],
    [INDIGO, CYAN],
    [MAGENTA, VIOLET],
    [CYAN, INDIGO],
    [VIOLET, ORANGE],
  ]
  for (const [from, to] of ribbons) {
    const x0 = rand() * width
    const y0 = rand() * height
    const angle = rand() * Math.PI * 2
    const length = span * (0.35 + rand() * 0.4)
    const sway = span * (0.04 + rand() * 0.08)
    const bend = rand() * Math.PI * 2
    for (let i = 0; i < 22; i++) {
      const t = i / 21
      const offset = Math.sin(t * Math.PI * 2 + bend) * sway
      const x = x0 + Math.cos(angle) * length * t - Math.sin(angle) * offset
      const y = y0 + Math.sin(angle) * length * t + Math.cos(angle) * offset
      softBlob(ctx, x, y, span * (0.05 + rand() * 0.07), mix(from, to, t), 0.02 + rand() * 0.03)
    }
  }

  for (let i = 0; i < 34; i++) {
    const roll = rand()
    const color = roll < 0.5 ? VIOLET : roll < 0.68 ? CYAN : roll < 0.84 ? INDIGO : MAGENTA
    softBlob(ctx, rand() * width, rand() * height, span * (0.06 + rand() * 0.16), color, 0.015 + rand() * 0.03)
  }
  return canvas
}

function buildOuterArms(radius: number, dpr: number, rand: () => number) {
  const size = radius * 2
  const canvas = makeCanvas(size * dpr, size * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.translate(radius, radius)
  ctx.globalCompositeOperation = 'lighter'

  softBlob(ctx, 0, 0, radius, VIOLET, 0.07)

  const arms = 4
  const winding = 5.2
  const armPoint = (spread: number) => {
    const arm = Math.floor(rand() * arms)
    const t = 0.1 + Math.pow(rand(), 0.85) * 0.9
    const angle = (arm / arms) * Math.PI * 2 + t * winding + gaussian(rand) * 0.32 * (1.1 - t)
    const r = t * radius + gaussian(rand) * radius * spread
    return { t, x: Math.cos(angle) * r, y: Math.sin(angle) * r }
  }

  for (let i = 0; i < 340; i++) {
    const { t, x, y } = armPoint(0.05)
    const color = t < 0.4 ? mix(WARM, VIOLET, t / 0.4) : rand() < 0.55 ? VIOLET : rand() < 0.6 ? CYAN : INDIGO
    softBlob(ctx, x, y, radius * (0.04 + rand() * 0.08), color, 0.06 + rand() * 0.07)
  }

  const particles = Math.min(14000, Math.round(radius * 18))
  for (let i = 0; i < particles; i++) {
    const { t, x, y } = armPoint(rand() < 0.7 ? 0.05 : 0.11)
    if (t > 1) continue
    const base = t < 0.3 ? mix(WARM, VIOLET, t / 0.3) : t < 0.7 ? mix(VIOLET, INDIGO, (t - 0.3) / 0.4) : mix(INDIGO, CYAN, (t - 0.7) / 0.3)
    const color = rand() < 0.12 ? STAR_WHITE : rand() < 0.08 ? MAGENTA : base
    const alpha = (0.25 + rand() * 0.65) * (1 - t * 0.55)
    const s = 0.35 + rand() * rand() * 1.6
    ctx.fillStyle = rgba(color, alpha)
    if (s < 1) {
      ctx.fillRect(x, y, s, s)
    } else {
      ctx.beginPath()
      ctx.arc(x, y, s, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return canvas
}

function buildInnerCore(radius: number, dpr: number, rand: () => number) {
  const coreRadius = radius * 0.42
  const size = coreRadius * 2
  const canvas = makeCanvas(size * dpr, size * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.translate(coreRadius, coreRadius)
  ctx.globalCompositeOperation = 'lighter'

  for (let i = 0; i < 2600; i++) {
    const twoArm = rand() < 0.55
    let x: number
    let y: number
    let t: number
    if (twoArm) {
      t = Math.pow(rand(), 0.7)
      const angle = (rand() < 0.5 ? 0 : Math.PI) + t * 3.4 + gaussian(rand) * 0.25
      const r = t * coreRadius * 0.95
      x = Math.cos(angle) * r
      y = Math.sin(angle) * r
    } else {
      t = Math.min(1, Math.abs(gaussian(rand)) * 0.9)
      const angle = rand() * Math.PI * 2
      x = Math.cos(angle) * t * coreRadius * 0.6
      y = Math.sin(angle) * t * coreRadius * 0.6
    }
    const color = mix(WARM, VIOLET, Math.min(1, t * 1.2))
    ctx.fillStyle = rgba(color, (0.3 + rand() * 0.6) * (1 - t * 0.7))
    const s = 0.4 + rand() * 1.1
    ctx.fillRect(x, y, s, s)
  }
  return canvas
}

function buildSprite(color: RGB) {
  const canvas = makeCanvas(64, 64)
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, rgba(STAR_WHITE, 0.9))
  g.addColorStop(0.18, rgba(color, 0.55))
  g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return canvas
}

function buildOrb(radius: number, dpr: number, color: RGB, ring: boolean) {
  const pad = radius * 2.6
  const canvas = makeCanvas(pad * 2 * dpr, pad * 2 * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.translate(pad, pad)

  softBlob(ctx, 0, 0, pad, color, 0.2)

  const ringArc = (from: number, to: number) => {
    ctx.beginPath()
    ctx.ellipse(0, 0, radius * 1.9, radius * 0.55, -0.35, from, to)
    ctx.stroke()
  }
  ctx.lineWidth = radius * 0.14
  ctx.strokeStyle = rgba(mix(color, STAR_WHITE, 0.4), 0.45)
  if (ring) ringArc(Math.PI, Math.PI * 2)

  const body = ctx.createRadialGradient(-radius * 0.4, -radius * 0.4, radius * 0.1, 0, 0, radius)
  body.addColorStop(0, rgba(mix(color, STAR_WHITE, 0.55), 1))
  body.addColorStop(0.45, rgba(color, 1))
  body.addColorStop(1, rgba(mix(color, BG_RGB, 0.88), 1))
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 1.2
  ctx.strokeStyle = rgba(color, 0.5)
  ctx.stroke()

  ctx.lineWidth = radius * 0.14
  ctx.strokeStyle = rgba(mix(color, STAR_WHITE, 0.4), 0.45)
  if (ring) ringArc(0, Math.PI)
  return { canvas, pad }
}

function buildScene(width: number, height: number): Scene {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
  const rand = seeded(0xd6a1)
  const desktop = width >= 1024
  const radius = desktop ? Math.min(Math.max(width * 0.36, height * 0.62), 860) : Math.max(width, height) * 0.4
  const cx = desktop ? width * 0.7 : width * 0.68
  const cy = desktop ? height * 0.38 : height * 0.6

  const starCount = Math.min(1100, Math.round((width * height) / 1800))
  const stars: Star[] = Array.from({ length: starCount }, () => {
    const depth = 0.15 + rand() * 0.85
    const roll = rand()
    const [color, sprite]: [RGB, number] =
      roll < 0.62
        ? [STAR_WHITE, 0]
        : roll < 0.74
          ? [mix(STAR_WHITE, VIOLET, 0.5), 0]
          : roll < 0.84
            ? [mix(STAR_WHITE, CYAN, 0.5), 1]
            : roll < 0.92
              ? [mix(STAR_WHITE, MAGENTA, 0.5), 2]
              : [mix(STAR_WHITE, ORANGE, 0.55), 3]
    return {
      x: rand() * width,
      y: rand() * height,
      size: 0.4 + depth * depth * 1.5,
      depth,
      phase: rand() * Math.PI * 2,
      twinkle: 0.6 + rand() * 2.4,
      fill: rgba(color, 1),
      sprite,
      flare: depth > 0.8 && rand() < 0.2,
    }
  })

  const unit = Math.min(width, height)
  const makeOrb = (fx: number, fy: number, scale: number, min: number, max: number, color: RGB, ring: boolean): Orb => {
    const { canvas, pad } = buildOrb(Math.min(max, Math.max(min, unit * scale)), dpr, color, ring)
    return { x: width * fx, y: height * fy, pad, depth: 0.4 + rand() * 0.5, phase: rand() * Math.PI * 2, sprite: canvas }
  }
  const orbs: Orb[] = [
    makeOrb(0.17, 0.84, 0.075, 26, 72, ORANGE, false),
    makeOrb(0.36, 0.1, 0.034, 12, 32, CYAN, false),
    makeOrb(0.91, 0.88, 0.05, 20, 52, MAGENTA, true),
  ]

  const moteCount = Math.min(70, Math.round(width / 22))
  const motes: Mote[] = Array.from({ length: moteCount }, () => {
    const depth = 0.3 + rand() * 0.7
    return {
      x: rand() * width,
      y: rand() * height,
      size: 6 + depth * 22,
      depth,
      phase: rand() * Math.PI * 2,
      vx: (rand() - 0.5) * 3,
      vy: -(1.5 + rand() * 4) * depth,
      sprite: rand() < 0.5 ? 0 : rand() < 0.5 ? 1 : rand() < 0.6 ? 2 : 3,
    }
  })

  return {
    width,
    height,
    dpr,
    cx,
    cy,
    radius,
    nebula: buildNebula(width, height, dpr, rand),
    outerArms: buildOuterArms(radius, dpr, rand),
    innerCore: buildInnerCore(radius, dpr, rand),
    sprites: [buildSprite(VIOLET), buildSprite(CYAN), buildSprite(MAGENTA), buildSprite(ORANGE)],
    orbs,
    stars,
    motes,
  }
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  time: number,
  delta: number,
  parallax: { x: number; y: number },
  meteor: Meteor | null,
) {
  const { width, height, dpr, cx, cy, radius } = scene
  const pulse = 0.5 + 0.5 * Math.sin((time / PULSE_SECONDS) * Math.PI * 2)
  const breath = 0.5 + 0.5 * Math.sin((time / (PULSE_SECONDS * 1.7)) * Math.PI * 2 + 1.3)

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.fillStyle = BACKGROUND
  ctx.fillRect(0, 0, width, height)

  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.7 + breath * 0.3
  ctx.drawImage(scene.nebula, 0, 0, width, height)

  for (const star of scene.stars) {
    star.x -= star.depth * 2.2 * delta
    if (star.x < -4) star.x += width + 8
    const sx = star.x + parallax.x * star.depth * 18
    const sy = star.y + parallax.y * star.depth * 12
    const shimmer = 0.55 + 0.45 * Math.sin(time * star.twinkle + star.phase)
    const alpha = (0.25 + star.depth * 0.6) * shimmer
    ctx.globalAlpha = alpha
    ctx.fillStyle = star.fill
    ctx.fillRect(sx, sy, star.size, star.size)
    if (star.flare) {
      ctx.globalAlpha = alpha * 0.4
      ctx.drawImage(scene.sprites[star.sprite], sx + star.size / 2 - 11, sy + star.size / 2 - 11, 22, 22)
      ctx.globalAlpha = alpha
      const len = star.size * 5 * shimmer
      ctx.globalAlpha = alpha * 0.45
      ctx.fillRect(sx - len + star.size / 2, sy + star.size / 2 - 0.25, len * 2, 0.5)
      ctx.fillRect(sx + star.size / 2 - 0.25, sy - len + star.size / 2, 0.5, len * 2)
    }
  }

  ctx.globalCompositeOperation = 'source-over'
  for (const orb of scene.orbs) {
    const ox = orb.x + parallax.x * orb.depth * 14
    const oy = orb.y + parallax.y * orb.depth * 10 + Math.sin(time * 0.25 + orb.phase) * 4
    ctx.globalAlpha = 0.72 + 0.2 * Math.sin(time * 0.6 + orb.phase)
    ctx.drawImage(orb.sprite, ox - orb.pad, oy - orb.pad, orb.pad * 2, orb.pad * 2)
  }
  ctx.globalCompositeOperation = 'lighter'

  const gx = cx + parallax.x * 10
  const gy = cy + parallax.y * 7

  ctx.save()
  ctx.translate(gx, gy)
  ctx.rotate(TILT)
  ctx.scale(1, FLATTEN)
  ctx.globalAlpha = 0.82 + pulse * 0.12
  ctx.save()
  ctx.rotate(time * 0.012)
  ctx.drawImage(scene.outerArms, -radius, -radius, radius * 2, radius * 2)
  ctx.restore()
  const coreRadius = radius * 0.42
  ctx.rotate(time * 0.022)
  ctx.globalAlpha = 0.9
  ctx.drawImage(scene.innerCore, -coreRadius, -coreRadius, coreRadius * 2, coreRadius * 2)
  ctx.restore()

  ctx.save()
  ctx.translate(gx, gy)
  ctx.rotate(TILT)
  ctx.scale(1, 0.62)
  ctx.globalAlpha = 1
  const glow = radius * 0.24 * (1 + pulse * 0.16)
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, glow)
  core.addColorStop(0, rgba(WARM, 0.5 + pulse * 0.3))
  core.addColorStop(0.12, rgba(mix(WARM, VIOLET, 0.4), 0.32 + pulse * 0.15))
  core.addColorStop(0.45, rgba(VIOLET, 0.1 + pulse * 0.06))
  core.addColorStop(1, rgba(VIOLET, 0))
  ctx.fillStyle = core
  ctx.fillRect(-glow, -glow, glow * 2, glow * 2)
  ctx.restore()

  ctx.lineWidth = 1.2
  for (let i = 0; i < 2; i++) {
    const phase = ((time + i * RING_SECONDS * 0.5) % RING_SECONDS) / RING_SECONDS
    const r = radius * (0.12 + phase * 1.05)
    const fade = Math.pow(1 - phase, 2.2)
    ctx.globalAlpha = fade * 0.32
    ctx.strokeStyle = rgba(i === 0 ? VIOLET : CYAN, 1)
    ctx.beginPath()
    ctx.ellipse(gx, gy, r, r * FLATTEN, TILT, 0, Math.PI * 2)
    ctx.stroke()
  }

  for (const mote of scene.motes) {
    mote.x += mote.vx * delta
    mote.y += mote.vy * delta
    if (mote.y < -40) mote.y += height + 80
    if (mote.x < -40) mote.x += width + 80
    if (mote.x > width + 40) mote.x -= width + 80
    const mx = mote.x + parallax.x * mote.depth * 30
    const my = mote.y + parallax.y * mote.depth * 20
    ctx.globalAlpha = (0.12 + 0.28 * mote.depth) * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 0.8 + mote.phase)))
    ctx.drawImage(scene.sprites[mote.sprite], mx - mote.size / 2, my - mote.size / 2, mote.size, mote.size)
  }

  if (meteor) {
    const age = time - meteor.born
    const x = meteor.x + meteor.vx * age
    const y = meteor.y + meteor.vy * age
    const fade = Math.sin(Math.min(1, age / 1.1) * Math.PI)
    const tail = ctx.createLinearGradient(x, y, x - meteor.vx * 0.18, y - meteor.vy * 0.18)
    tail.addColorStop(0, rgba(STAR_WHITE, 0.85 * fade))
    tail.addColorStop(1, rgba(meteor.tint === 0 ? CYAN : meteor.tint === 1 ? MAGENTA : ORANGE, 0))
    ctx.globalAlpha = 1
    ctx.strokeStyle = tail
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - meteor.vx * 0.18, y - meteor.vy * 0.18)
    ctx.stroke()
  }

  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

export function GalaxyCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const meteorRand = seeded(Date.now() & 0xffff)
    const parallax = { x: 0, y: 0 }
    const pointer = { x: 0, y: 0 }
    let scene: Scene
    let frame = 0
    let last = 0
    let time = 0
    let meteor: Meteor | null = null
    let nextMeteor = 6

    const resize = () => {
      const width = window.innerWidth
      const height = window.innerHeight
      scene = buildScene(width, height)
      canvas.width = Math.round(width * scene.dpr)
      canvas.height = Math.round(height * scene.dpr)
      if (motionQuery.matches) drawFrame(ctx, scene, 0, 0, parallax, null)
    }

    const tick = (now: number) => {
      const delta = last ? Math.min(0.05, (now - last) / 1000) : 0
      last = now
      time += delta
      parallax.x += (pointer.x - parallax.x) * 0.04
      parallax.y += (pointer.y - parallax.y) * 0.04

      if (meteor && time - meteor.born > 1.2) meteor = null
      if (!meteor && time > nextMeteor) {
        const speed = 700 + meteorRand() * 400
        const angle = 0.35 + meteorRand() * 0.35
        meteor = {
          x: scene.width * (0.2 + meteorRand() * 0.7),
          y: scene.height * meteorRand() * 0.35,
          vx: -Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          born: time,
          tint: Math.floor(meteorRand() * 3),
        }
        nextMeteor = time + 5 + meteorRand() * 8
      }

      drawFrame(ctx, scene, time, delta, parallax, meteor)
      frame = requestAnimationFrame(tick)
    }

    const start = () => {
      cancelAnimationFrame(frame)
      if (motionQuery.matches || document.hidden) {
        drawFrame(ctx, scene, time, 0, parallax, null)
        return
      }
      last = 0
      frame = requestAnimationFrame(tick)
    }

    // Rebuilding the scene renders thousands of particles, so wait for resizing to settle and
    // ignore small height changes such as mobile browser toolbars sliding in and out.
    let resizeTimer: ReturnType<typeof setTimeout> | undefined
    const onResize = () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        const sameWidth = window.innerWidth === scene.width
        if (sameWidth && Math.abs(window.innerHeight - scene.height) < 120) return
        resize()
        start()
      }, 200)
    }

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pointer.x = (event.clientX / window.innerWidth - 0.5) * 2
      pointer.y = (event.clientY / window.innerHeight - 0.5) * 2
    }

    resize()
    start()

    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onPointer, { passive: true })
    document.addEventListener('visibilitychange', start)
    motionQuery.addEventListener('change', start)

    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(resizeTimer)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', start)
      motionQuery.removeEventListener('change', start)
    }
  }, [])

  return <canvas ref={canvasRef} className="absolute inset-0 size-full" />
}
