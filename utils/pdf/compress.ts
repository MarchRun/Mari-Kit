import { PDFDocument } from 'pdf-lib'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export const maxCompressPages = 200
const maxRenderEdge = 5000

export interface PdfCompressOptions {
  quality: number
  scale: number
}

const canvasToJpeg = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Unable to encode a PDF page.'))),
      'image/jpeg',
      quality
    )
  })

// Flattens each page into a JPEG and rebuilds the PDF. Text selection, links,
// form fields, and bookmarks do not survive; the caller must warn about that.
export const compressPdf = async (
  bytes: Uint8Array,
  options: PdfCompressOptions,
  onProgress?: (page: number, total: number) => void
): Promise<Uint8Array> => {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const source = await task.promise

  try {
    if (source.numPages > maxCompressPages) {
      throw new Error(`This PDF has ${source.numPages} pages. Compress at most ${maxCompressPages} pages at a time.`)
    }

    const output = await PDFDocument.create()
    const quality = Math.min(0.95, Math.max(0.3, options.quality / 100))

    for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
      const page = await source.getPage(pageNumber)

      try {
        const base = page.getViewport({ scale: 1 })
        const cap = maxRenderEdge / Math.max(base.width, base.height, 1)
        const renderScale = Math.min(options.scale, Math.max(cap, 1))
        const viewport = page.getViewport({ scale: renderScale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport }).promise

        const blob = await canvasToJpeg(canvas, quality)
        const image = await output.embedJpg(new Uint8Array(await blob.arrayBuffer()))
        const outputPage = output.addPage([base.width, base.height])
        outputPage.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height })
      } finally {
        page.cleanup()
      }

      onProgress?.(pageNumber, source.numPages)
    }

    return output.save()
  } finally {
    await task.destroy()
  }
}
