import { NextRequest, NextResponse } from 'next/server'
import { downloadCookie, readFrameworksPdf, verifyFrameworksDownload } from '@/lib/frameworks-download'
import { frameworksMaterial } from '@/lib/lead-materials'

export async function GET(request: NextRequest) {
  if (!verifyFrameworksDownload(request.cookies.get(downloadCookie)?.value)) {
    return NextResponse.redirect(new URL(frameworksMaterial.path, request.url), 303)
  }
  const file = await readFrameworksPdf().catch(() => null)
  if (!file) return new Response('Material indisponível.', { status: 503 })
  return new Response(new Uint8Array(file), {
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${frameworksMaterial.fileName}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
