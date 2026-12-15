export type ImageFormat = 'jpeg' | 'png' | 'webp'
export type ImageCompressMode = 'quality' | 'target'

export const imageMimeTypes: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
}

export const imageExtensions: Record<ImageFormat, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp'
}

export interface ImageCompressOptions {
  format: ImageFormat
  mode: ImageCompressMode
  quality: number
  targetBytes?: number
  maxDimension?: number
}

export interface CompressedImageResult {
  blob: Blob
  width: number
  height: number
  quality: number
  reachedTarget: boolean
  downscaled: boolean
}

const defaultMaxDimension = 6000

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Unable to read this image. It may be damaged or use a format the browser cannot decode.'))
    }
    image.src = url
  })

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Unable to encode this image.'))),
      type,
      quality
    )
  })

const draw = (
  image: HTMLImageElement,
  scale: number,
  format: ImageFormat
): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas is not available in this browser.')
  }

  // JPEG has no alpha channel, so transparent pixels would otherwise turn black.
  if (format === 'jpeg') {
    context.fillStyle = '#FFFFFF'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

const smaller = (
  current: CompressedImageResult | null,
  candidate: CompressedImageResult
): CompressedImageResult =>
  !current || candidate.blob.size < current.blob.size ? candidate : current

const searchQuality = async (
  canvas: HTMLCanvasElement,
  type: string,
  targetBytes: number,
  width: number,
  height: number,
  downscaled: boolean
): Promise<CompressedImageResult> => {
  let low = 0.05
  let high = 1
  let best = await encode(canvas, type, low)
  let bestQuality = low

  if (best.size > targetBytes) {
    return {
      blob: best,
      width,
      height,
      quality: low,
      reachedTarget: false,
      downscaled
    }
  }

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const mid = (low + high) / 2
    const blob = await encode(canvas, type, mid)

    if (blob.size <= targetBytes) {
      best = blob
      bestQuality = mid
      low = mid
    } else {
      high = mid
    }
  }

  return {
    blob: best,
    width,
    height,
    quality: bestQuality,
    reachedTarget: true,
    downscaled
  }
}

export const compressImage = async (
  file: File,
  options: ImageCompressOptions
): Promise<CompressedImageResult> => {
  const image = await loadImage(file)
  const maxDimension = options.maxDimension ?? defaultMaxDimension
  const baseScale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight))
  const type = imageMimeTypes[options.format]

  if (options.mode === 'quality') {
    const canvas = draw(image, baseScale, options.format)
    const quality = options.format === 'png' ? 1 : clamp(options.quality / 100, 0.05, 1)
    const blob = await encode(canvas, type, quality)
    return {
      blob,
      width: canvas.width,
      height: canvas.height,
      quality,
      reachedTarget: true,
      downscaled: baseScale < 1
    }
  }

  const targetBytes = options.targetBytes ?? 0
  if (targetBytes <= 0) {
    throw new Error('Enter a target size larger than zero.')
  }

  let scale = baseScale

  // PNG ignores quality, so the only way to shrink it is to reduce dimensions.
  if (options.format === 'png') {
    let best: CompressedImageResult | null = null
    let canvas = draw(image, scale, options.format)
    let blob = await encode(canvas, type)

    for (let attempt = 0; attempt < 8; attempt += 1) {
      best = smaller(best, {
        blob,
        width: canvas.width,
        height: canvas.height,
        quality: 1,
        reachedTarget: blob.size <= targetBytes,
        downscaled: scale < 1
      })

      if (blob.size <= targetBytes) {
        return best
      }

      // Jump closer to the target instead of shrinking by a fixed step every time.
      const estimate = Math.sqrt(targetBytes / blob.size) * 0.95
      scale *= Math.min(0.9, Math.max(0.4, estimate))

      if (Math.min(image.naturalWidth, image.naturalHeight) * scale < 32) {
        break
      }

      canvas = draw(image, scale, options.format)
      blob = await encode(canvas, type)
    }

    return best!
  }

  let result = await searchQuality(
    draw(image, scale, options.format),
    type,
    targetBytes,
    Math.round(image.naturalWidth * scale),
    Math.round(image.naturalHeight * scale),
    scale < 1
  )

  if (result.reachedTarget) {
    return result
  }

  let best = result

  // If quality alone cannot reach the target, trade resolution for size.
  for (let round = 0; round < 4; round += 1) {
    scale *= 0.8

    if (Math.min(image.naturalWidth, image.naturalHeight) * scale < 32) {
      break
    }

    result = await searchQuality(
      draw(image, scale, options.format),
      type,
      targetBytes,
      Math.round(image.naturalWidth * scale),
      Math.round(image.naturalHeight * scale),
      true
    )

    if (result.reachedTarget) {
      return result
    }

    best = smaller(best, result)
  }

  return best
}
