import type { Metadata } from 'next'
import Image from 'next/image'
import { cookies } from 'next/headers'
import { ArrowRight } from 'lucide-react'
import PlaybookForm from '@/app/playbook-social-commerce/PlaybookForm'
import { frameworksPdfUrl, linkedinReceiptCookie, verifyFrameworksDownload } from '@/lib/frameworks-download'
import { frameworksMaterial } from '@/lib/lead-materials'
import VideoAula from './VideoAula'
import Slides from './Slides'
import slideFiles from './slides.json'
import styles from './frameworks.module.css'

const headline = 'Domine as estratégias do seu e-commerce, aula gratuita em 30 minutos'

export const metadata: Metadata = {
  title: `${frameworksMaterial.label} | Ciclo E-commerce`,
  description: headline,
  robots: { index: false, follow: false },
}

export default async function Page() {
  const slides = slideFiles.map((file: string) => `/frameworks/${file}`)
  const ready = slides.length > 0 && Boolean(frameworksPdfUrl())
  const receipt = verifyFrameworksDownload((await cookies()).get(linkedinReceiptCookie)?.value)

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <header className={styles.hero}>
          <Image className={styles.logo} src="/logo-ciclo-white.png" alt="Ciclo E-commerce" width={1010} height={250} />
          <h1>{headline}</h1>
        </header>
        <VideoAula />
        <section className={styles.material} aria-label="Material da aula">
          <div className={styles.deck}>
            <h2>{frameworksMaterial.label}</h2>
            {slides.length ? <Slides slides={slides} /> : (
              <p className={styles.pending}>A apresentação da aula será disponibilizada aqui.</p>
            )}
          </div>
          <ArrowRight className={styles.arrow} aria-hidden="true" />
          <div className={styles.form} id="baixar-material">
            <h2>Gostou do material? Quer baixar?</h2>
            <PlaybookForm variant="frameworks" linkedinReceipt={receipt ?? undefined} previewOnly={!ready} />
          </div>
        </section>
      </div>
    </main>
  )
}
