'use client'

import { useState } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { trackFrameworks } from '@/lib/frameworks-tracking'
import styles from './frameworks.module.css'

export default function Slides({ slides }: { slides: string[] }) {
  const [index, setIndex] = useState(0)

  function goTo(next: number) {
    if (next < 0 || next >= slides.length) return
    setIndex(next)
    trackFrameworks('material_slide', { slide: next + 1, slide_count: slides.length })
  }

  return (
    <div className={styles.slides}>
      <div className={styles.slide}>
        <Image src={slides[index]} alt={`Slide ${index + 1} da apresentação`} fill sizes="(max-width: 820px) 94vw, 700px" unoptimized />
      </div>
      <div className={styles.slideControls}>
        <button type="button" aria-label="Slide anterior" disabled={index === 0} onClick={() => goTo(index - 1)}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <span aria-live="polite">{index + 1} de {slides.length}</span>
        <button type="button" aria-label="Próximo slide" disabled={index === slides.length - 1} onClick={() => goTo(index + 1)}>
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
