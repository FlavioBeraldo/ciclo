'use client'

import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { BadgeCheck } from 'lucide-react'

// lucide não distribui mais ícones de marca — logo do LinkedIn inline
function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
    </svg>
  )
}
import PlaybookProfileFields from './PlaybookProfileFields'
import { missingProfileAnswer, type Answers } from '@/lib/playbook-profile'
import { corporateEmailMessage, isPersonalPlaybookEmail, manualPlaybookEmail } from '@/lib/playbook-email'
import { publishClassifiedLead } from './publishClassifiedLead'
import PhoneField from '@/components/ui/PhoneField'
import { getAttributionPayload, isLinkedInTraffic } from '@/lib/attribution'
import { track } from '@/lib/track'
import { newEventId, pushConversion, splitName, whenTagsReady } from '@/lib/conversions'

import { frameworksMaterial, playbookMaterial } from '@/lib/lead-materials'
import { trackFrameworks } from '@/lib/frameworks-tracking'

const LINKEDIN_ENABLED = process.env.NEXT_PUBLIC_LINKEDIN_ENABLED === '1'

const schema = z.object({
  name: z.string().min(2, 'Digite seu nome'),
  email: manualPlaybookEmail,
  company: z.string().min(2, 'Digite o nome da sua empresa'),
  phone: z.string().min(8, 'WhatsApp é obrigatório'),
  lgpd: z.boolean().refine((v) => v === true, 'Aceite a política de privacidade para continuar'),
})


type FormData = z.infer<typeof schema>

type Material = typeof playbookMaterial | typeof frameworksMaterial

const inputClass =
  'w-full bg-white border border-[#1A1917]/15 rounded-xl px-4 py-3.5 text-[#1A1917] placeholder-[#1A1917]/35 text-sm focus:outline-none focus:border-[#1A1917] focus:ring-1 focus:ring-[#1A1917] transition-all'

const errorClass = 'text-[#C0392B] text-xs mt-1'

function triggerDownload(material: Material) {
  const a = document.createElement('a')
  a.href = material.download
  a.download = material.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// A volta do LinkedIn acontece em outra página. Guardamos as respostas na aba
// para associá-las ao recibo gerado pelo callback.
const linkedinDraftKey = 'ciclo_playbook_respostas_pendentes'

function takeLinkedInDraft(key: string): Answers | null {
  try {
    const draft = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (!draft) return null
    const saved = JSON.parse(draft)
    const age = Date.now() - saved.createdAt
    return Number.isFinite(age) && age >= 0 && age < 15 * 60_000 ? saved.answers : null
  } catch { return null }
}

async function saveProfile(receipt: string, answers: Answers) {
  const payload = JSON.stringify({ recibo: receipt, respostas: answers })
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, attempt * 1500))
    const response = await fetch('/api/playbook/perfil', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: payload,
    }).catch(() => null)
    if (response?.ok) {
      publishClassifiedLead(await response.json())
      return
    }
    if (response?.status === 400 || response?.status === 403) return
  }
}

export default function PlaybookForm({ variant = 'playbook', linkedinReceipt, previewOnly = false }: {
  variant?: Material['form']
  linkedinReceipt?: string
  previewOnly?: boolean
}) {
  const isFrameworks = variant === 'frameworks'
  const linkedinEnabled = isFrameworks || LINKEDIN_ENABLED
  const material = isFrameworks ? frameworksMaterial : playbookMaterial
  const key = isFrameworks ? `${linkedinDraftKey}_frameworks` : linkedinDraftKey
  const started = useRef(false)
  const eventIdRef = useRef<string | null>(null)
  const [submitError, setSubmitError] = useState(false)

  function trackStart() {
    if (previewOnly || !isFrameworks || started.current) return
    started.current = true
    trackFrameworks('form_start')
  }
  const [profile, setProfile] = useState<Answers>({})
  const [showProfileErrors, setShowProfileErrors] = useState(false)
  const missing = missingProfileAnswer(profile)
  function checkProfile() {
    setShowProfileErrors(true)
    if (missing) document.getElementById('playbook-' + missing)?.focus()
    return !missing
  }
  const [sent, setSent] = useState(false)
  const [viaLinkedIn, setViaLinkedIn] = useState(false)
  const [liError, setLiError] = useState(false)
  // Botão só para quem veio do LinkedIn (decidido pós-hidratação para não divergir do SSR)
  const [showLiButton, setShowLiButton] = useState(false)

  useEffect(() => {
    if (LINKEDIN_ENABLED) setShowLiButton(isLinkedInTraffic())
  }, [])
  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })
  const email = useWatch({ control, name: 'email', defaultValue: '' })
  const emailError = isPersonalPlaybookEmail(email) ? corporateEmailMessage : errors.email?.message

  // Volta do OAuth: o cadastro já foi feito no servidor (callback) ->
  // mostra o sucesso direto e dispara o download, sem formulário
  useEffect(() => {
    if (!linkedinEnabled || previewOnly) return
    const params = new URLSearchParams(window.location.search)
    const li = params.get('li')
    if (li === 'done' && (!isFrameworks || linkedinReceipt === (params.get('eid') ?? 'linkedin'))) {
      setViaLinkedIn(true)
      setSent(true)
      const attribution = getAttributionPayload()
      // O lead foi criado no servidor (callback), que já enviou a CAPI com este
      // event_id (?eid=). O Pixel usa o mesmo id para a Meta deduplicar.
      // Sem ?eid= (cadastro repetido em 24h) não há nova conversão a registrar.
      const draft = takeLinkedInDraft(key)
      const eid = params.get('eid')
      const sentKey = `${key}:${eid}`
      let alreadyTracked = false
      if (isFrameworks && eid) {
        try {
          alreadyTracked = sessionStorage.getItem(sentKey) === '1'
          if (!alreadyTracked) sessionStorage.setItem(sentKey, '1')
        } catch { /* O histórico também é limpo abaixo. */ }
      }
      if (eid && !alreadyTracked) {
        // A volta do OAuth publica a conversão na hidratação: espera o GTM carregar.
        whenTagsReady(() => pushConversion(material.conversion, {
          eventId: eid,
          attribution,
          form: material.form,
          method: 'linkedin',
          contentName: isFrameworks ? frameworksMaterial.conversionLabel : material.slug,
          ...(isFrameworks ? { extra: { lead_term: attribution.term, lead_content: attribution.content } } : {}),
        }))
        if (draft) void saveProfile(eid, draft).catch(() => {})
      }
      if (isFrameworks) {
        params.delete('li')
        params.delete('eid')
        const query = params.toString()
        window.history.replaceState(null, '', `${window.location.pathname}${query ? '?' + query : ''}${window.location.hash}`)
      }
      if (!isFrameworks || (eid && !alreadyTracked)) track('form_submit', { form: material.form, method: 'linkedin' })
      if (isFrameworks) trackFrameworks('material_download', { method: 'linkedin' })
      else track('material_download', { material: material.slug })
      triggerDownload(material)
    } else if (li === 'erro') {
      takeLinkedInDraft(key)
      setLiError(true)
    }
  }, [isFrameworks, key, linkedinEnabled, linkedinReceipt, material, previewOnly])

  const onSubmit = async (data: FormData) => {
    const attribution = getAttributionPayload()
    const eventId = isFrameworks ? (eventIdRef.current ??= newEventId()) : newEventId()
    setSubmitError(false)
    function convert() {
      pushConversion(material.conversion, {
        eventId,
        attribution,
        form: material.form,
        method: 'manual',
        contentName: isFrameworks ? frameworksMaterial.conversionLabel : material.slug,
        ...(isFrameworks ? { extra: { lead_term: attribution.term, lead_content: attribution.content } } : {}),
        userData: { email: data.email, phone_number: data.phone, ...splitName(data.name) },
      })
    }
    if (!isFrameworks) convert()
    try {
      const receipt = await fetch('/api/pipedrive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          company: data.company,
          phone: data.phone,
          // Dados do LinkedIn NÃO vão no body: a route lê e verifica o cookie
          // assinado ciclo_li server-side (enviado automaticamente, same-origin)
          message: material.message,
          source: `LP ${material.label}`,
          ...(isFrameworks ? { material: material.slug } : {}),
          pipeline: 'Playbook',
          respostas: profile,
          attribution,
          event_id: eventId,
          page_url: window.location.href,
        }),
      })
      if (receipt.status === 422) {
        const rejection = await receipt.json()
        if (rejection.field === 'profile') {
          setShowProfileErrors(true)
          return
        }
        setError('email', { type: 'server', message: rejection.error }, { shouldFocus: true })
        return
      }
      if (isFrameworks) {
        const acknowledgment = receipt.ok ? await receipt.json() : null
        if (acknowledgment?.success !== true || acknowledgment.event_id !== eventId) {
          setSubmitError(true)
          return
        }
        convert()
        void saveProfile(eventId, profile).catch(() => {})
      }
      // O download segue imediatamente. Somente um recibo de sucesso permite enriquecer o negócio.
      if (!isFrameworks && receipt.ok) void receipt.json().then(async acknowledgment => {
        if (acknowledgment.success !== true || acknowledgment.event_id !== eventId) return
        await saveProfile(eventId, profile)
      }).catch(() => {})
    } catch {
      if (isFrameworks) {
        setSubmitError(true)
        return
      }
      // Falha no CRM não pode bloquear a entrega do material
    }
    track('form_submit', { form: material.form, method: 'manual' })
    if (isFrameworks) trackFrameworks('material_download', { method: 'manual' })
    else track('material_download', { material: material.slug })
    setSent(true)
    // Dispara o download imediatamente — recompensa instantânea
    triggerDownload(material)
  }

  if (sent) {
    return (
      <div className="text-center py-6">
        {viaLinkedIn && (
          <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#2B6B9B] mb-3">
            <BadgeCheck className="w-4 h-4" /> Verificado via LinkedIn
          </p>
        )}
        <p className="font-serif-lp text-3xl text-[#1A1917] mb-3">{isFrameworks ? 'Seu material está pronto.' : 'Seu playbook está a caminho.'}</p>
        <p className="text-sm text-[#6E6A60] mb-6 leading-relaxed">
          O download começou automaticamente. Se não iniciou, use o botão abaixo.
        </p>
        <a
          href={material.download}
          download={material.fileName}
          onClick={() => { if (isFrameworks) trackFrameworks('material_download', { method: 'botao' }) }}
          className="inline-block w-full bg-[#1A1917] text-[#EDE7DB] rounded-xl px-6 py-4 text-sm font-semibold tracking-wide hover:bg-[#2B6B9B] transition-colors"
        >
          {isFrameworks ? 'Baixar o material (PDF)' : 'Baixar o playbook (PDF) ↓'}
        </a>
        {!isFrameworks && <p className="text-xs text-[#6E6A60] mt-5">
          Bom proveito — são 38 páginas direto ao ponto.
        </p>}
      </div>
    )
  }

  const linkedinVisible = linkedinEnabled && !liError && (isFrameworks || showLiButton)
  return (
    <form onChange={trackStart} onSubmit={event => {
      if (previewOnly || !checkProfile()) { event.preventDefault(); return }
      void handleSubmit(onSubmit)(event)
    }} className="flex flex-col gap-4" noValidate>
      {linkedinEnabled && liError && (
        <p className="text-xs text-[#6E6A60] text-center">
          Não foi possível entrar com o LinkedIn, preencha abaixo.
        </p>
      )}
      {linkedinVisible && (
        <>
          <div>
            <a href={previewOnly ? undefined : isFrameworks ? '/api/auth/linkedin?material=frameworks' : '/api/auth/linkedin'}
              aria-disabled={previewOnly || undefined}
              onClick={event => {
                if (previewOnly) { event.preventDefault(); return }
                trackStart()
                try {
                  if (missing) sessionStorage.removeItem(key)
                  else sessionStorage.setItem(key, JSON.stringify({ createdAt: Date.now(), answers: profile }))
                } catch { /* O acesso pelo LinkedIn funciona sem armazenamento da aba. */ }
              }}
              className="flex items-center justify-center gap-2 w-full bg-white border border-[#1A1917]/15 rounded-xl px-5 py-3.5 text-sm font-semibold text-[#1A1917] hover:border-[#2B6B9B] hover:text-[#2B6B9B] transition-colors aria-disabled:opacity-60"
            >
              <LinkedinIcon className="w-4 h-4" /> Continuar com LinkedIn
            </a>
            <p className="text-[11px] text-[#6E6A60] text-center mt-1.5">
              {previewOnly ? 'O acesso pelo LinkedIn será liberado junto com o download.' : 'Um clique e o download começa — só lemos seu nome e e-mail.'}
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#6E6A60]">
            <span className="flex-1 border-t border-[#1A1917]/10" />
            ou preencha manualmente
            <span className="flex-1 border-t border-[#1A1917]/10" />
          </div>
        </>
      )}

      <div>
        <input {...register('name')} placeholder="Seu nome" autoComplete="name" className={inputClass} />
        {errors.name && <p className={errorClass}>{errors.name.message}</p>}
      </div>

      <div>
        <input
          {...register('email')} type="email" placeholder="Seu e-mail corporativo" aria-label="E-mail corporativo"
          autoComplete="email" aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? 'playbook-email-error' : undefined} className={inputClass}
        />
        <div aria-live="polite">
          {emailError && (
            <p id="playbook-email-error" className={errorClass}>
              {emailError}
              {emailError === corporateEmailMessage && linkedinVisible && !previewOnly && ' Para usar seu e-mail pessoal, continue com o LinkedIn.'}
            </p>
          )}
        </div>
      </div>

      <div>
        <input {...register('company')} placeholder="Nome da sua empresa" autoComplete="organization" className={inputClass} />
        {errors.company && <p className={errorClass}>{errors.company.message}</p>}
      </div>

      <div className="lp-phone-light">
        <PhoneField name="phone" control={control} placeholder="WhatsApp" error={errors.phone?.message} />
      </div>

      <PlaybookProfileFields value={profile} onChange={setProfile} className={inputClass}
        invalidField={showProfileErrors ? missing : undefined} />

      <label className="flex items-start gap-2.5 cursor-pointer">
        <input type="checkbox" {...register('lgpd')} className="mt-0.5 w-4 h-4 flex-shrink-0 accent-[#1A1917]" />
        <span className="text-xs text-[#6E6A60] leading-relaxed">
          Aceito a{' '}
          <a href="/politica-de-privacidade" target="_blank" rel="noopener noreferrer" className="underline text-[#2B6B9B] hover:text-[#1A1917]">
            Política de Privacidade
          </a>{' '}
          e autorizo o contato da Ciclo e o registro da minha navegação no site para personalizar o atendimento.
        </span>
      </label>
      {errors.lgpd && <p className={errorClass}>{errors.lgpd.message as string}</p>}

      {submitError && <p role="alert" className={errorClass}>Não foi possível concluir o cadastro. Tente novamente.</p>}
      <button
        type="submit"
        disabled={previewOnly || isSubmitting}
        aria-describedby={previewOnly ? 'frameworks-form-status' : undefined}
        className="w-full bg-[#1A1917] text-[#EDE7DB] rounded-xl px-6 py-4 text-sm font-semibold tracking-wide hover:bg-[#2B6B9B] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isSubmitting ? 'Enviando…' : (isFrameworks ? 'Baixar o material gratuito' : 'Baixar o playbook gratuito →')}
      </button>

      {previewOnly && (
        <p id="frameworks-form-status" className="text-sm text-[#6E6A60] text-center">
          O download será liberado quando o PDF estiver disponível.
        </p>
      )}
      {!isFrameworks && <p className="text-[11px] text-[#6E6A60] text-center">
        Leva 30 segundos. Sem spam — só o playbook e conteúdo que vale seu tempo.
      </p>}
    </form>
  )
}
