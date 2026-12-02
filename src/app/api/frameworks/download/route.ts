import { NextRequest, NextResponse } from 'next/server'
import { downloadCookie, fetchFrameworksPdf, verifyFrameworksDownload } from '@/lib/frameworks-download'
import { frameworksMaterial } from '@/lib/lead-materials'

export async function GET(request: NextRequest) {
  if (!verifyFrameworksDownload(request.cookies.get(downloadCookie)?.value)) {
    return NextResponse.redirect(new URL(frameworksMaterial.path, request.url), 303)
  }
  const file = await fetchFrameworksPdf('GET')
  if (file?.status === 404) return new Response('Material indisponível.', { status: 404 })
  if (!file?.ok || !file.body) return new Response('Tente baixar o material novamente.', { status: 502 })
  return new Response(file.body, {
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${frameworksMaterial.fileName}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
