import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'

export interface TextBlock {
  text: string
  size: number
  font: 'regular' | 'bold' | 'mono' | 'italic'
  indent?: number
  spaceBefore?: number
  spaceAfter?: number
}

const pageWidth = 595.28
const pageHeight = 841.89
const margin = 56
const contentWidth = pageWidth - margin * 2

const punctuationMap: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201A': ',',
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '-',
  '\u2026': '...',
  '\u2022': '\u00B7'
}

const isWinAnsi = (character: string): boolean => {
  const code = character.codePointAt(0) ?? 0
  return code === 10
    || (code >= 0x20 && code <= 0x7E)
    || (code >= 0xA0 && code <= 0xFF)
}

// pdf-lib's standard fonts only encode WinAnsi, so anything outside it becomes
// "?" rather than throwing during drawing.
export const toWinAnsi = (value: string): string => {
  let result = ''
  for (const character of value) {
    const mapped = punctuationMap[character] ?? character
    for (const piece of mapped) {
      result += isWinAnsi(piece) ? piece : '?'
    }
  }
  return result
}

const wrapLine = (text: string, font: PDFFont, size: number, maxWidth: number): string[] => {
  const words = text.split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate
      continue
    }
    if (current) lines.push(current)
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word
      continue
    }
    let rest = word
    while (font.widthOfTextAtSize(rest, size) > maxWidth && rest.length > 1) {
      let cut = rest.length - 1
      while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut -= 1
      lines.push(rest.slice(0, cut))
      rest = rest.slice(cut)
    }
    current = rest
  }

  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

export const blocksToPdf = async (blocks: TextBlock[]): Promise<Uint8Array> => {
  const pdf = await PDFDocument.create()
  const fonts: Record<TextBlock['font'], PDFFont> = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    mono: await pdf.embedFont(StandardFonts.Courier),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique)
  }

  let page = pdf.addPage([pageWidth, pageHeight])
  let y = pageHeight - margin

  const addPageIfNeeded = (needed: number) => {
    if (y - needed < margin) {
      page = pdf.addPage([pageWidth, pageHeight])
      y = pageHeight - margin
    }
  }

  for (const block of blocks) {
    const font = fonts[block.font]
    const indent = block.indent ?? 0
    const lineHeight = block.size * 1.45
    const maxWidth = contentWidth - indent

    if (block.spaceBefore) y -= block.spaceBefore

    for (const rawLine of toWinAnsi(block.text).split('\n')) {
      for (const line of wrapLine(rawLine, font, block.size, maxWidth)) {
        addPageIfNeeded(lineHeight)
        if (line) {
          page.drawText(line, {
            x: margin + indent,
            y: y - block.size,
            size: block.size,
            font,
            color: rgb(0.12, 0.12, 0.12)
          })
        }
        y -= lineHeight
      }
    }

    if (block.spaceAfter) y -= block.spaceAfter
  }

  return pdf.save()
}

export const parseCsv = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!

    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += character
      }
      continue
    }

    if (character === '"') {
      quoted = true
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter(entries => entries.some(entry => entry.trim()))
}

export const tableToPdf = async (rows: string[][]): Promise<Uint8Array> => {
  if (!rows.length) throw new Error('The CSV file has no rows to convert.')

  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const size = 9
  const lineHeight = size * 1.35
  const cellPadding = 4
  const columns = Math.max(...rows.map(row => row.length))
  const columnWidth = contentWidth / columns

  let page = pdf.addPage([pageWidth, pageHeight])
  let y = pageHeight - margin

  const drawRow = (row: string[], isHeader: boolean) => {
    const font = isHeader ? bold : regular
    const wrapped = Array.from({ length: columns }, (_, column) => {
      const cell = toWinAnsi(row[column] ?? '')
      return wrapLine(cell || ' ', font, size, columnWidth - cellPadding * 2)
    })
    const lineCount = Math.max(...wrapped.map(lines => lines.length))
    const rowHeight = lineCount * lineHeight + cellPadding * 2

    if (y - rowHeight < margin) {
      page = pdf.addPage([pageWidth, pageHeight])
      y = pageHeight - margin
    }

    wrapped.forEach((lines, column) => {
      const x = margin + column * columnWidth + cellPadding
      lines.forEach((line, lineIndex) => {
        if (!line) return
        page.drawText(line, {
          x,
          y: y - cellPadding - size - lineIndex * lineHeight,
          size,
          font,
          color: rgb(0.12, 0.12, 0.12)
        })
      })
    })

    y -= rowHeight
    page.drawLine({
      start: { x: margin, y },
      end: { x: margin + contentWidth, y },
      thickness: 0.5,
      color: rgb(0.75, 0.75, 0.75)
    })
  }

  drawRow(rows[0]!, true)
  for (const row of rows.slice(1)) drawRow(row, false)

  return pdf.save()
}
