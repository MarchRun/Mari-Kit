import { PDFDocument } from 'pdf-lib'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export const maxScanPages = 20
export const scanPageSize: [number, number] = [595.28, 841.89]
const maxPdfRenderEdge = 2400

export interface PdfSourcePage {
  canvas: HTMLCanvasElement
  pageNumber: number
  totalPages: number
}

// Renders one PDF page at a time and hands it to the caller. Keeping only one
// page canvas alive avoids holding tens of megapixels when a PDF is imported.
export const renderPdfPages = async (
  bytes: Uint8Array,
  options: { limit: number; onProgress?: (page: number, total: number) => void },
  onPage: (page: PdfSourcePage) => Promise<void>
): Promise<{ totalPages: number; renderedPages: number }> => {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const pdfDocument = await task.promise

  try {
    const renderedPages = Math.min(pdfDocument.numPages, Math.max(0, options.limit))

    for (let pageNumber = 1; pageNumber <= renderedPages; pageNumber += 1) {
      const page = await pdfDocument.getPage(pageNumber)

      try {
        const base = page.getViewport({ scale: 1 })
        const scale = Math.min(2.5, maxPdfRenderEdge / Math.max(base.width, base.height, 1))
        const viewport = page.getViewport({ scale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport }).promise
        await onPage({ canvas, pageNumber, totalPages: pdfDocument.numPages })
        options.onProgress?.(pageNumber, renderedPages)
      } finally {
        page.cleanup()
      }
    }

    return { totalPages: pdfDocument.numPages, renderedPages }
  } finally {
    await task.destroy()
  }
}

// Each scan becomes one A4 page, switched to landscape when the scan is wider
// than it is tall. A phone photo is fitted inside the margins without cropping.
export const scansToPdf = async (
  pages: Array<{ blob: Blob; width: number; height: number }>
): Promise<Uint8Array> => {
  const output = await PDFDocument.create()
  const margin = 18

  for (const item of pages) {
    const landscape = item.width > item.height
    const pageWidth = landscape ? scanPageSize[1] : scanPageSize[0]
    const pageHeight = landscape ? scanPageSize[0] : scanPageSize[1]
    const availableWidth = pageWidth - margin * 2
    const availableHeight = pageHeight - margin * 2
    const image = await output.embedJpg(new Uint8Array(await item.blob.arrayBuffer()))
    const scale = Math.min(availableWidth / item.width, availableHeight / item.height)
    const width = item.width * scale
    const height = item.height * scale
    const page = output.addPage([pageWidth, pageHeight])
    page.drawImage(image, {
      x: (pageWidth - width) / 2,
      y: (pageHeight - height) / 2,
      width,
      height
    })
  }

  return output.save()
}
