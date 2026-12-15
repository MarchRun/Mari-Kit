export interface Point {
  x: number
  y: number
}

export type Quad = [Point, Point, Point, Point]

export interface Homography {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
  g: number
  h: number
}

export const fullQuad = (): Quad => [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 }
]

const distance = (first: Point, second: Point): number =>
  Math.hypot(second.x - first.x, second.y - first.y)

// Output size comes from the average length of the opposite edges, so a
// trapezoid keeps a sensible aspect ratio instead of stretching.
export const quadPixelSize = (
  quad: Quad,
  sourceWidth: number,
  sourceHeight: number
): { width: number; height: number } => {
  const [topLeft, topRight, bottomRight, bottomLeft] = quad.map(point => ({
    x: point.x * sourceWidth,
    y: point.y * sourceHeight
  })) as Quad

  const top = distance(topLeft, topRight)
  const bottom = distance(bottomLeft, bottomRight)
  const left = distance(topLeft, bottomLeft)
  const right = distance(topRight, bottomRight)

  return {
    width: Math.max(1, Math.round((top + bottom) / 2)),
    height: Math.max(1, Math.round((left + right) / 2))
  }
}

export const quadArea = (quad: Quad): number => {
  let area = 0

  for (let index = 0; index < quad.length; index += 1) {
    const current = quad[index]!
    const next = quad[(index + 1) % quad.length]!
    area += current.x * next.y - next.x * current.y
  }

  return Math.abs(area) / 2
}

// Maps the unit square (0,0)-(1,1) onto the four corners. The caller samples
// destination pixels through this matrix to undo perspective distortion.
export const solveQuadHomography = (quad: Quad): Homography | null => {
  const [topLeft, topRight, bottomRight, bottomLeft] = quad

  const dx1 = topRight.x - bottomRight.x
  const dx2 = bottomLeft.x - bottomRight.x
  const dx3 = topLeft.x - topRight.x + bottomRight.x - bottomLeft.x
  const dy1 = topRight.y - bottomRight.y
  const dy2 = bottomLeft.y - bottomRight.y
  const dy3 = topLeft.y - topRight.y + bottomRight.y - bottomLeft.y

  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    return {
      a: topRight.x - topLeft.x,
      b: bottomLeft.x - topLeft.x,
      c: topLeft.x,
      d: topRight.y - topLeft.y,
      e: bottomLeft.y - topLeft.y,
      f: topLeft.y,
      g: 0,
      h: 0
    }
  }

  const denominator = dx1 * dy2 - dx2 * dy1

  if (Math.abs(denominator) < 1e-9) {
    return null
  }

  const g = (dx3 * dy2 - dx2 * dy3) / denominator
  const h = (dx1 * dy3 - dx3 * dy1) / denominator

  return {
    a: topRight.x - topLeft.x + g * topRight.x,
    b: bottomLeft.x - topLeft.x + h * bottomLeft.x,
    c: topLeft.x,
    d: topRight.y - topLeft.y + g * topRight.y,
    e: bottomLeft.y - topLeft.y + h * bottomLeft.y,
    f: topLeft.y,
    g,
    h
  }
}
