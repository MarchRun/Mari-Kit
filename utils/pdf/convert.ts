import { PDFDocument } from 'pdf-lib'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { getExtension, type SourceKind } from './detect'
import { blocksToPdf, parseCsv, tableToPdf, type TextBlock } from './textLayout'

export type { SourceKind } from './detect'
export { describeUnsupported, detectFileKind, getExtension } from './detect'

export const maxConvertedPages = 200

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to read this image.'))
    image.src = url
  })

const canvasToBytes = async (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Uint8Array> => {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => (result ? resolve(result) : reject(new Error('Unable to export the image.'))), type, quality)
  })
  return new Uint8Array(await blob.arrayBuffer())
}

const rasterizeToPng = async (file: File): Promise<Uint8Array> => {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth || image.width || 1000
    canvas.height = image.naturalHeight || image.height || 1000
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to draw this image.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await canvasToBytes(canvas, 'image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const imagesToPdf = async (
  files: File[],
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> => {
  const pdf = await PDFDocument.create()

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!
    const bytes = new Uint8Array(await file.arrayBuffer())
    const extension = getExtension(file.name)

    const image = extension === 'jpg' || extension === 'jpeg'
      ? await pdf.embedJpg(bytes)
      : extension === 'png'
        ? await pdf.embedPng(bytes)
        : await pdf.embedPng(await rasterizeToPng(file))

    const page = pdf.addPage([image.width, image.height])
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height })
    onProgress?.(index + 1, files.length)
  }

  return pdf.save()
}

export const textToPdf = async (text: string): Promise<Uint8Array> => {
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n{2,}/)
  const blocks: TextBlock[] = paragraphs.map(paragraph => ({
    text: paragraph.trim(),
    size: 11,
    font: 'regular',
    spaceAfter: 10
  }))

  return blocksToPdf(blocks.length ? blocks : [{ text: '', size: 11, font: 'regular' }])
}

export const csvToPdf = async (text: string): Promise<Uint8Array> => tableToPdf(parseCsv(text))

const stripInlineMarkdown = (value: string): string =>
  value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1 ($2)')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')

export const markdownToPdf = async (markdown: string): Promise<Uint8Array> => {
  const blocks: TextBlock[] = []
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  let paragraph: string[] = []
  let code: string[] | null = null

  const flushParagraph = () => {
    if (!paragraph.length) return
    blocks.push({ text: stripInlineMarkdown(paragraph.join(' ')), size: 11, font: 'regular', spaceAfter: 9 })
    paragraph = []
  }

  const headingSizes = [22, 18, 15, 13, 12, 11]

  for (const line of lines) {
    if (code) {
      if (line.trim().startsWith('```')) {
        blocks.push({ text: code.join('\n'), size: 9, font: 'mono', indent: 10, spaceBefore: 4, spaceAfter: 8 })
        code = null
      } else {
        code.push(line)
      }
      continue
    }

    if (line.trim().startsWith('```')) {
      flushParagraph()
      code = []
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      flushParagraph()
      const level = heading[1]!.length
      blocks.push({
        text: stripInlineMarkdown(heading[2]!.trim()),
        size: headingSizes[level - 1]!,
        font: 'bold',
        spaceBefore: 14,
        spaceAfter: 6
      })
      continue
    }

    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line)
    if (bullet) {
      flushParagraph()
      blocks.push({ text: `\u00B7 ${stripInlineMarkdown(bullet[1]!)}`, size: 11, font: 'regular', indent: 14 })
      continue
    }

    const numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line)
    if (numbered) {
      flushParagraph()
      blocks.push({ text: `${numbered[1]}. ${stripInlineMarkdown(numbered[2]!)}`, size: 11, font: 'regular', indent: 14 })
      continue
    }

    if (line.trim() === '') {
      flushParagraph()
      continue
    }

    paragraph.push(line.trim())
  }

  if (code && code.length) {
    blocks.push({ text: code.join('\n'), size: 9, font: 'mono', indent: 10, spaceBefore: 4, spaceAfter: 8 })
  }
  flushParagraph()

  return blocksToPdf(blocks.length ? blocks : [{ text: '', size: 11, font: 'regular' }])
}

const getPdfjs = async () => {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  return pdfjs
}

export interface ConvertedImage {
  page: number
  data: Uint8Array
}

export const pdfToImages = async (
  bytes: Uint8Array,
  options: { format: 'png' | 'jpeg'; scale: number }
): Promise<ConvertedImage[]> => {
  const pdfjs = await getPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const document = await task.promise

  try {
    if (document.numPages > maxConvertedPages) {
      throw new Error(`This PDF has ${document.numPages} pages. Convert at most ${maxConvertedPages} pages at a time.`)
    }

    const results: ConvertedImage[] = []
    const type = options.format === 'jpeg' ? 'image/jpeg' : 'image/png'

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      try {
        const viewport = page.getViewport({ scale: options.scale })
        const canvas = window.document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport }).promise
        results.push({ page: pageNumber, data: await canvasToBytes(canvas, type, 0.92) })
      } finally {
        page.cleanup()
      }
    }

    return results
  } finally {
    await task.destroy()
  }
}

export const pdfToText = async (bytes: Uint8Array): Promise<string> => {
  const pdfjs = await getPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const document = await task.promise

  try {
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const text = content.items
        .map(item => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
      pages.push(text)
      page.cleanup()
    }
    return pages.join('\n\n')
  } finally {
    await task.destroy()
  }
}
