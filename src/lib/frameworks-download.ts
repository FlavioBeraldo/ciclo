import { createHmac, timingSafeEqual } from 'node:crypto'
import type { NextResponse } from 'next/server'
import { frameworksMaterial } from './lead-materials'

export const downloadCookie = 'ciclo_frameworks_download'
export const linkedinReceiptCookie = 'ciclo_frameworks_li_receipt'
const lifetime = 24 * 60 * 60

export function frameworksPdfUrl() {
  try {
    const url = new URL(process.env.FRAMEWORKS_PDF_URL ?? '')
    return url.protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

function sign(data: string) {
  const secret = process.env.PIPEDRIVE_API_TOKEN
  return secret && createHmac('sha256', secret).update(`${downloadCookie}:${data}`).digest('base64url')
}

export function allowFrameworksDownload(response: NextResponse, linkedinEventId?: string | null) {
  const expires = String(Math.floor(Date.now() / 1000) + lifetime)
  const receipt = linkedinEventId === undefined ? 'manual' : (linkedinEventId ?? 'linkedin')
  const data = `${expires}.${receipt}`
  const signature = sign(data)
  if (!signature) return
  const cookie = {
    httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', maxAge: lifetime,
  }
  response.cookies.set(downloadCookie, `${data}.${signature}`, { ...cookie, path: frameworksMaterial.download })
  if (linkedinEventId !== undefined) {
    response.cookies.set(linkedinReceiptCookie, `${data}.${signature}`, { ...cookie, path: frameworksMaterial.path, maxAge: 300 })
  }
}

export function verifyFrameworksDownload(value?: string) {
  const [expires, receipt, signature] = value?.split('.') ?? []
  if (!expires || !receipt || !signature || !/^\d+$/.test(expires) || Number(expires) <= Date.now() / 1000) return null
  const expected = sign(`${expires}.${receipt}`)
  if (!expected || signature.length !== expected.length || !/^[\w-]+$/.test(signature)) return null
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? receipt : null
}
