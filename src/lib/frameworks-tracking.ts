'use client'

import { frameworksMaterial } from './lead-materials'
import { track } from './track'

type Interaction = 'form_start' | 'material_slide' | 'material_download' | 'video_play' | 'video_progress' | 'video_complete'

export function trackFrameworks(action: Interaction, details: Record<string, string | number> = {}) {
  if (navigator.doNotTrack === '1') return
  const w = window as Window & { dataLayer?: unknown[] }
  const meta = { form: frameworksMaterial.form, material: frameworksMaterial.slug, ...details }
  w.dataLayer ??= []
  w.dataLayer.push({ event: `frameworks_${action}`, ...meta })
  track(action, meta)
}
