import {
  fullQuad,
  quadArea,
  quadPixelSize,
  solveQuadHomography,
  type Quad
} from './geometry'

export type ScanFilter = 'color' | 'gray' | 'bw'

export const scanFilterLabels: Record<ScanFilter, string> = {
  color: 'Color',
  gray: 'Grayscale',
  bw: 'Black & white'
}

export const maxSourceEdge = 2400
export const maxPreviewEdge = 900

export interface ProcessedScan {
  blob: Blob
  width: number
  height: number
}

export interface ProcessScanOptions {
  corners: Quad
  filter: ScanFilter
  maxEdge?: number
}

const loadImageElement = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to read this image. It may be damaged or use a format the browser cannot decode.'))
    image.src = url
  })

const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

const getContext = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available in this browser.')
  return context
}

export const canvasToJpeg = (canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Unable to encode this page.'))),
      'image/jpeg',
      quality
    )
  })

export const drawSource = (image: CanvasImageSource, width: number, height: number): HTMLCanvasElement => {
  const scale = Math.min(1, maxSourceEdge / Math.max(width, height, 1))
  const canvas = createCanvas(width * scale, height * scale)
  const context = getContext(canvas)
  // Flatten transparency to white so a later JPEG encode does not turn it black.
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

export const loadImageFile = async (file: File): Promise<HTMLCanvasElement> => {
  const url = URL.createObjectURL(file)

  try {
    const image = await loadImageElement(url)
    return drawSource(image, image.naturalWidth || image.width, image.naturalHeight || image.height)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const loadBlobCanvas = async (blob: Blob): Promise<HTMLCanvasElement> => {
  const url = URL.createObjectURL(blob)

  try {
    const image = await loadImageElement(url)
    return drawSource(image, image.naturalWidth || image.width, image.naturalHeight || image.height)
  } finally {
    URL.revokeObjectURL(url)
  }
}

const autoLevel = (gray: Uint8ClampedArray): void => {
  const histogram = new Uint32Array(256)

  for (let index = 0; index < gray.length; index += 1) {
    histogram[gray[index]!]! += 1
  }

  const tail = gray.length * 0.02
  let low = 0
  let high = 255
  let count = 0

  for (let value = 0; value < 256; value += 1) {
    count += histogram[value]!
    if (count >= tail) {
      low = value
      break
    }
  }

  count = 0

  for (let value = 255; value >= 0; value -= 1) {
    count += histogram[value]!
    if (count >= tail) {
      high = value
      break
    }
  }

  if (high - low < 8) {
    return
  }

  const span = high - low
  const lookup = new Uint8ClampedArray(256)

  for (let value = 0; value < 256; value += 1) {
    lookup[value] = Math.min(255, Math.max(0, ((value - low) / span) * 255))
  }

  for (let index = 0; index < gray.length; index += 1) {
    gray[index] = lookup[gray[index]!]!
  }
}

// Local-mean threshold (Bradley) keeps text readable even when one side of the
// page is in shadow, which a single global threshold cannot do.
const thresholdAdaptive = (gray: Uint8ClampedArray, width: number, height: number): void => {
  const stride = width + 1
  const integral = new Uint32Array(stride * (height + 1))

  for (let y = 0; y < height; y += 1) {
    let rowSum = 0

    for (let x = 0; x < width; x += 1) {
      rowSum += gray[y * width + x]!
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1]! + rowSum
    }
  }

  const radius = Math.max(8, Math.round(Math.min(width, height) / 40))

  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - radius)
    const bottom = Math.min(height - 1, y + radius)

    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - radius)
      const right = Math.min(width - 1, x + radius)
      const sum =
        integral[(bottom + 1) * stride + right + 1]!
        - integral[top * stride + right + 1]!
        - integral[(bottom + 1) * stride + left]!
        + integral[top * stride + left]!
      const mean = sum / ((right - left + 1) * (bottom - top + 1))
      const index = y * width + x
      gray[index] = gray[index]! < mean * 0.9 ? 0 : 255
    }
  }
}

const applyFilter = (data: Uint8ClampedArray, width: number, height: number, filter: ScanFilter): void => {
  if (filter === 'color') return

  const gray = new Uint8ClampedArray(width * height)

  for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
    gray[pixel] = 0.299 * data[index]! + 0.587 * data[index + 1]! + 0.114 * data[index + 2]!
  }

  autoLevel(gray)

  if (filter === 'bw') {
    thresholdAdaptive(gray, width, height)
  }

  for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
    const value = gray[pixel]!
    data[index] = value
    data[index + 1] = value
    data[index + 2] = value
    data[index + 3] = 255
  }
}

const sample = (
  source: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  target: Uint8ClampedArray,
  targetIndex: number
): void => {
  const clampedX = x < 0 ? 0 : x > width - 1 ? width - 1 : x
  const clampedY = y < 0 ? 0 : y > height - 1 ? height - 1 : y
  const left = Math.floor(clampedX)
  const top = Math.floor(clampedY)
  const right = Math.min(width - 1, left + 1)
  const bottom = Math.min(height - 1, top + 1)
  const fractionX = clampedX - left
  const fractionY = clampedY - top
  const topLeft = (top * width + left) * 4
  const topRight = (top * width + right) * 4
  const bottomLeft = (bottom * width + left) * 4
  const bottomRight = (bottom * width + right) * 4

  for (let channel = 0; channel < 3; channel += 1) {
    const topValue = source[topLeft + channel]! * (1 - fractionX) + source[topRight + channel]! * fractionX
    const bottomValue = source[bottomLeft + channel]! * (1 - fractionX) + source[bottomRight + channel]! * fractionX
    target[targetIndex + channel] = topValue * (1 - fractionY) + bottomValue * fractionY
  }

  target[targetIndex + 3] = 255
}

export const processScan = async (
  source: HTMLCanvasElement,
  options: ProcessScanOptions
): Promise<ProcessedScan> => {
  if (quadArea(options.corners) < 0.005) {
    throw new Error('The four corners overlap. Spread them out to cover the page, then try again.')
  }

  const homography = solveQuadHomography(options.corners)

  if (!homography) {
    throw new Error('These corners cannot be corrected. Move them so they form a four-sided page.')
  }

  const sourceWidth = source.width
  const sourceHeight = source.height
  const baseSize = quadPixelSize(options.corners, sourceWidth, sourceHeight)
  const maxEdge = options.maxEdge ?? maxSourceEdge
  const scale = Math.min(1, maxEdge / Math.max(baseSize.width, baseSize.height, 1))
  const width = Math.max(1, Math.round(baseSize.width * scale))
  const height = Math.max(1, Math.round(baseSize.height * scale))
  const sourceContext = source.getContext('2d', { willReadFrequently: true })

  if (!sourceContext) {
    throw new Error('Canvas is not available in this browser.')
  }

  const sourceData = sourceContext.getImageData(0, 0, sourceWidth, sourceHeight).data
  const canvas = createCanvas(width, height)
  const context = getContext(canvas)
  const output = context.createImageData(width, height)
  const data = output.data

  const { a, b, c, d, e, f, g, h } = homography

  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height

    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width
      const denominator = g * u + h * v + 1
      const sourceX = ((a * u + b * v + c) / denominator) * sourceWidth - 0.5
      const sourceY = ((d * u + e * v + f) / denominator) * sourceHeight - 0.5
      sample(sourceData, sourceWidth, sourceHeight, sourceX, sourceY, data, (y * width + x) * 4)
    }
  }

  applyFilter(data, width, height, options.filter)

  context.putImageData(output, 0, 0)
  // Black-and-white output gets a higher quality so thin text does not smear.
  const blob = await canvasToJpeg(canvas, options.filter === 'bw' ? 0.9 : 0.85)

  return { blob, width, height }
}

export { fullQuad }
