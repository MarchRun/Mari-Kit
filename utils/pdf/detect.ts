export type SourceKind = 'image' | 'pdf' | 'text' | 'csv' | 'markdown' | 'unsupported'

const imageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'avif', 'bmp']
const unsupportedPhotos = ['heic', 'heif', 'tif', 'tiff', 'psd', 'raw']

export const getExtension = (fileName: string): string => {
  const match = /\.([A-Za-z0-9]+)$/.exec(fileName)
  return match?.[1]?.toLowerCase() ?? ''
}

export const detectFileKind = (file: File): SourceKind => {
  const extension = getExtension(file.name)
  if (extension === 'pdf' || file.type === 'application/pdf') return 'pdf'
  // These formats often report an image/* MIME type but browsers cannot decode
  // them reliably, so flag them as unsupported before the generic image check.
  if (unsupportedPhotos.includes(extension)) return 'unsupported'
  if (imageExtensions.includes(extension) || file.type.startsWith('image/')) return 'image'
  if (extension === 'txt' || file.type === 'text/plain') return 'text'
  if (extension === 'csv' || file.type === 'text/csv') return 'csv'
  if (extension === 'md' || extension === 'markdown') return 'markdown'
  return 'unsupported'
}

export const describeUnsupported = (file: File): string => {
  const extension = getExtension(file.name)
  if (unsupportedPhotos.includes(extension)) {
    return `${file.name} uses a format browsers cannot decode. Convert it to JPG or PNG first.`
  }
  const office = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']
  if (office.includes(extension)) {
    return `${file.name} is an Office document. This tool cannot convert it; use "Save as PDF" in the app that created it.`
  }
  return `${file.name} is not a supported format. Use JPG, PNG, WebP, SVG, TXT, CSV, Markdown, or PDF.`
}
