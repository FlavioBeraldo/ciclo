'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Script from 'next/script'
import { Play } from 'lucide-react'
import { trackFrameworks } from '@/lib/frameworks-tracking'
import styles from './frameworks.module.css'

const videoId = 'iKin5SNqMbI'
const watchUrl = `https://www.youtube.com/watch?v=${videoId}`
const milestones = [25, 50, 75]

type Player = {
  getPlayerState(): number
  getDuration(): number
  getCurrentTime(): number
  getIframe(): HTMLIFrameElement
  destroy(): void
}

type YouTubeWindow = Window & {
  YT?: { Player: new (element: HTMLElement, options: {
    host: string
    videoId: string
    playerVars: Record<string, string | number>
    events: {
      onReady: (event: { target: Player }) => void
      onStateChange: (event: { data: number; target: Player }) => void
    }
  }) => Player }
}

function embedUrl() {
  const embed = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`)
  embed.search = new URLSearchParams({ autoplay: '1', playsinline: '1' }).toString()
  return embed.toString()
}

function prepareIframe(iframe: HTMLIFrameElement) {
  iframe.title = 'Aula sobre estratégias de e-commerce'
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  iframe.allowFullscreen = true
  iframe.focus()
}

export default function VideoAula() {
  const [active, setActive] = useState(false)
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!active || !container.current) return
    const host = container.current
    // O player é criado pela API do YouTube desde o início. Ligar a API a um
    // iframe já carregado deixava o player sem getDuration quando outro script
    // (ex.: medição de vídeo do GA4) se conectava antes, e o progresso não saía.
    const mount = document.createElement('div')
    host.append(mount)
    let fallback: HTMLIFrameElement | undefined

    let player: Player | undefined
    let progressTimer: number | undefined
    let started = false
    let completed = false
    const reached = new Set<number>()
    const details = { video_id: videoId }

    function reportProgress(target: Player) {
      if (typeof target.getDuration !== 'function' || typeof target.getCurrentTime !== 'function') return
      const duration = target.getDuration()
      const percentage = duration > 0 ? 100 * target.getCurrentTime() / duration : 0
      for (const milestone of milestones) {
        if (percentage < milestone || reached.has(milestone)) continue
        reached.add(milestone)
        trackFrameworks('video_progress', { ...details, video_percent: milestone })
      }
    }

    function onStateChange(data: number, target: Player) {
      window.clearInterval(progressTimer)
      if (data === 1) {
        if (!started) {
          started = true
          trackFrameworks('video_play', details)
        }
        progressTimer = window.setInterval(() => reportProgress(target), 1000)
      }
      if (data === 0 && !completed) {
        completed = true
        reportProgress(target)
        trackFrameworks('video_complete', { ...details, video_percent: 100 })
      }
    }

    const poll = window.setInterval(() => {
      const YT = (window as YouTubeWindow).YT
      if (!YT?.Player) return
      window.clearInterval(poll)
      window.clearTimeout(pollTimeout)
      player = new YT.Player(mount, {
        host: 'https://www.youtube-nocookie.com',
        videoId,
        playerVars: { autoplay: 1, playsinline: 1, origin: window.location.origin },
        events: {
          onReady: ({ target }) => {
            prepareIframe(target.getIframe())
            onStateChange(target.getPlayerState(), target)
          },
          onStateChange: ({ data, target }) => onStateChange(data, target),
        },
      })
    }, 150)
    // Sem a API do YouTube a aula continua disponível, apenas sem medição de progresso.
    const pollTimeout = window.setTimeout(() => {
      window.clearInterval(poll)
      if (player) return
      fallback = document.createElement('iframe')
      fallback.src = embedUrl()
      mount.replaceWith(fallback)
      prepareIframe(fallback)
    }, 10000)

    return () => {
      window.clearInterval(poll)
      window.clearInterval(progressTimer)
      window.clearTimeout(pollTimeout)
      player?.destroy()
      fallback?.remove()
      host.querySelector('iframe')?.remove()
      mount.remove()
    }
  }, [active])

  return (
    <div className={styles.videoShell}>
      <div className={styles.video} ref={container}>
        {active ? <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" /> : (
          <button type="button" className={styles.play} aria-label="Reproduzir aula gratuita" onClick={() => setActive(true)}>
            <Image src={`https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`} alt="" fill sizes="(max-width: 900px) 94vw, 840px" unoptimized />
            <span><Play size={26} fill="currentColor" aria-hidden="true" /></span>
          </button>
        )}
      </div>
      <noscript><a href={watchUrl}>Assistir à aula no YouTube</a></noscript>
    </div>
  )
}
