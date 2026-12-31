import type { ElementConstructor, EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { SCENE } from './scene.js'

const SCENE_NAME = 'hidden-leaf-live'

const { theme, problems } = makeColors({
  label: 'Hidden Leaf Live',
  only: 'dark',
  roles: { accent: '#ff9a4a', danger: '#ff6b6b', success: '#86d26a', warning: '#ffd166', pro: '#b99cff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#100a13',
        'surface-1': '#17101b',
        'surface-2': '#1e1623',
        'surface-3': '#261c2c',
        'text-primary': '#fbf2ea',
        'text-secondary': '#e0d0c8',
        'text-muted': '#aa9a94',
      },
    },
  },
})

// On Windows the backdrop shows only with Settings > Personalization > Colors > Transparency
// effects on (anthropics/claude-code#109853). No blur on the glass: blurring a moving backdrop
// costs CPU on every change underneath.
const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 0, tint: '#0f0912', opacity: 0.36 } },
}

// The theme's sound. It is numbers, never a recording: the desktop app makes it from these layers
// of tones and noise once the person turns theme sound on with the speaker in the title bar.
// Typed off ThemeSetArgs, so the numbers are checked wherever this Claude Code knows sound.
type Sound = ThemeSetArgs extends { sound?: infer Known } ? NonNullable<Known> : object
const SOUND: Sound = { ambience: { reverb: 0.6, layers: [{ wave: 'pink', drone: true, gain: 0.15, filter: { type: 'bandpass', hz: 700, to: 1900 }, tremolo: { hz: 0.11, depth: 0.6 } }, { wave: 'triangle', notes: ['D4', 'E4', 'G4', 'A4', 'B4', 'D5'], scatter: 0.05, attack: 0.004, release: 1.6, gain: 0.05, filter: { type: 'lowpass', hz: 1800 } }, { wave: 'sine', notes: ['B6', 'D7'], scatter: 0.03, attack: 0.003, release: 0.12, gain: 0.014 }] }, cues: { click: { reverb: 0.3, layers: [{ wave: 'sine', notes: ['G3'], glide: -9, attack: 0.002, release: 0.16, gain: 0.24 }, { wave: 'pink', attack: 0.001, release: 0.05, gain: 0.1, filter: { type: 'bandpass', hz: 1800, to: 700 } }] }, send: { reverb: 0.5, layers: [{ wave: 'triangle', notes: ['A4', 'D5'], step: 0.08, attack: 0.004, release: 0.5, gain: 0.14 }] }, done: { reverb: 0.7, layers: [{ wave: 'triangle', notes: ['D4', 'G4', 'A4', 'D5'], step: 0.12, attack: 0.004, release: 1.6, gain: 0.13 }] }, ask: { reverb: 0.6, layers: [{ wave: 'triangle', notes: ['B4', 'E5'], step: 0.18, attack: 0.004, release: 0.9, gain: 0.14 }] }, error: { reverb: 0.4, layers: [{ wave: 'sine', notes: ['D3'], glide: -5, attack: 0.01, release: 0.6, gain: 0.26 }] } } }
// Set once a Claude Code from before theme sound has refused it.
let isSoundRefused = false

// The theme stands for the session; re-send it when a client attaches so one that joined late gets it.
async function applyLook($: EngineInterface): Promise<void> {
  let set: Awaited<ReturnType<EngineInterface['theme']['set']>> | undefined
  if (!isSoundRefused) {
    try {
      set = await $.theme.set({ ...LOOK, sound: SOUND } as ThemeSetArgs)
    } catch {
      isSoundRefused = true
    }
  }
  set ??= await $.theme.set(LOOK)

  $.ui.status(set.isDrawn ? undefined : set.reason)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    await applyLook($)

    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    const result = await next(e)

    await applyLook($)

    return result
  })

  // Drawn once, as a plain image (cheaper than isInteractive's frame); the scene's own CSS moves it.
  // Never redraw it on a timer: each redraw blanks the backdrop and slows the app.
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.props.plugin !== $.plugin.name || e.props.scene !== SCENE_NAME) {
      return next(e)
    }
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const still = <Svg source={SCENE} alt="A ninja village at sunset under a tall rock cliff with wooden scaffolding: at the left, three rope-bound training posts and a round straw target with a throwing star stuck in it stand between tall trees in front of a low sun, and at the right, tiled and domed roofs lead down to a ramen stall with a red paper lantern and a steaming bowl, with green leaves blowing across and a puff of white smoke over the stall" />
    // A shader (./shader.ts) draws the scene live on the GPU and answers the pointer. A Claude Code
    // from before shaders gives no Shader, and the Svg is then the whole scene; the app also falls
    // back to it under Reduce Motion or on a weak GPU, so it is a finished picture by itself.
    // The engine finds the file by reading this source: the element must be named Shader and the
    // path written out as a string.
    const { Shader } = $.ui.resolve(e) as unknown as { Shader?: ElementConstructor<{ module: string }> }

    return Shader === undefined ? still : <Shader module="./shader.ts">{still}</Shader>
  })
}
