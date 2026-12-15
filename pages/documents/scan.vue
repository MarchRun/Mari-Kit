<template>
  <ToolPageLayout
    title="Document Scanner"
    description="Turn photos of paper into clean, straight pages and export them as one PDF. Drag the four corners to match the paper, then correct the perspective in your browser."
    category="Documents"
  >
    <div class="space-y-8">
      <section aria-labelledby="scan-add-heading">
        <div class="mb-4">
          <h2 id="scan-add-heading" class="text-lg font-medium">
            Add pages
          </h2>
          <p class="mt-1 text-sm text-neutral-300">
            Use one photo per page, or import a PDF. Imported pages start with the full image selected, so adjust the corners to crop the paper.
          </p>
        </div>

        <AppFileDropZone
          label="Choose photos or a PDF"
          hint="JPG, PNG, WebP, or PDF. PDF pages are added as images."
          multiple
          :current-total-bytes="0"
          @files-selected="handleFiles"
        />

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <AppButton
            v-if="!cameraActive"
            variant="secondary"
            :disabled="isAdding || isStartingCamera || pages.length >= maxScanPages"
            :loading="isStartingCamera"
            @click="startCamera"
          >
            <Camera aria-hidden="true" class="h-4 w-4" />
            Use camera
          </AppButton>

          <p v-if="isStartingCamera" role="status" class="text-sm text-neutral-400">
            Waiting for camera permission…
          </p>

          <p class="text-sm text-neutral-400">
            {{ pages.length }} of {{ maxScanPages }} pages used
          </p>
        </div>

        <div
          v-if="cameraActive"
          class="mt-4 rounded-xl border border-neutral-700 bg-neutral-900 p-4"
        >
          <video
            ref="videoElement"
            autoplay
            playsinline
            muted
            class="mx-auto max-h-80 w-full rounded-lg bg-black object-contain"
          />

          <p class="mt-3 text-sm text-neutral-300">
            Fill the frame with one page, keep the camera steady, and avoid shadows across the paper.
          </p>

          <div class="mt-3 flex flex-wrap gap-3">
            <AppButton :disabled="!cameraReady" @click="capturePhoto">
              <Camera aria-hidden="true" class="h-4 w-4" />
              Take photo
            </AppButton>

            <AppButton variant="secondary" @click="stopCamera">
              Close camera
            </AppButton>
          </div>
        </div>

        <p
          v-if="cameraError"
          role="alert"
          class="mt-3 text-sm text-red-300"
        >
          {{ cameraError }}
        </p>

        <p
          v-if="statusMessage"
          :role="hasError ? 'alert' : 'status'"
          :aria-live="hasError ? 'assertive' : 'polite'"
          class="mt-4 text-sm"
          :class="hasError ? 'text-red-300' : 'text-neutral-200'"
        >
          {{ statusMessage }}
        </p>
      </section>

      <section
        v-if="selectedPage"
        aria-labelledby="scan-edit-heading"
        class="border-t border-neutral-700 pt-8"
      >
        <div class="mb-4">
          <h2 id="scan-edit-heading" class="text-lg font-medium">
            Adjust page {{ selectedIndex + 1 }}
          </h2>
          <p class="mt-1 text-sm text-neutral-300">
            Drag each corner to the paper edge, or focus a corner and use the arrow keys. Shift moves it faster.
          </p>
        </div>

        <div class="grid gap-6 lg:grid-cols-2">
          <div>
            <div
              ref="editorWrapper"
              class="relative mx-auto w-full"
            >
              <img
                :src="selectedPage.sourceUrl"
                alt="Original page with adjustable corners"
                draggable="false"
                class="block w-full select-none rounded-xl bg-neutral-800"
                @dragstart.prevent
              >

              <svg
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <polygon
                  :points="polygonPoints"
                  fill="rgba(0, 0, 0, 0.18)"
                  stroke="black"
                  stroke-width="3"
                  vector-effect="non-scaling-stroke"
                />
                <polygon
                  :points="polygonPoints"
                  fill="none"
                  stroke="white"
                  stroke-width="1.5"
                  vector-effect="non-scaling-stroke"
                />
              </svg>

              <button
                v-for="(corner, index) in draftCorners"
                :key="index"
                type="button"
                class="absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:cursor-grabbing"
                :style="{ left: `${corner.x * 100}%`, top: `${corner.y * 100}%` }"
                :aria-label="`${cornerLabels[index]} corner. Drag or use the arrow keys to adjust.`"
                @pointerdown="startCornerDrag(index, $event)"
                @pointermove="moveCorner(index, $event)"
                @pointerup="endCornerDrag"
                @pointercancel="endCornerDrag"
                @keydown="nudgeCorner(index, $event)"
              >
                <span class="block h-5 w-5 rounded-full border-2 border-black bg-white shadow-lg" />
              </button>
            </div>

            <p class="mt-3 text-sm text-neutral-400">
              The highlighted shape is what will be kept. Everything outside it is discarded.
            </p>
          </div>

          <div>
            <div class="mb-2 flex items-center justify-between gap-2">
              <h3 class="text-sm font-medium text-neutral-200">
                Preview
              </h3>
              <span v-if="isPreviewing" class="text-sm text-neutral-400">Updating…</span>
            </div>

            <div class="relative flex min-h-40 items-center justify-center overflow-hidden rounded-xl border border-neutral-700 bg-neutral-800 p-3">
              <img
                v-if="previewUrl"
                :src="previewUrl"
                alt="Corrected page preview"
                class="max-h-80 w-auto object-contain"
              >

              <p v-else class="text-sm text-neutral-400">
                The corrected page appears here.
              </p>

              <div
                v-if="isPreviewing"
                class="absolute inset-0 flex items-center justify-center bg-black/40"
              >
                <span class="text-sm text-white">Updating preview…</span>
              </div>
            </div>

            <p v-if="previewError" role="alert" class="mt-2 text-sm text-red-300">
              {{ previewError }}
            </p>

            <fieldset class="mt-5">
              <legend class="mb-2 text-sm font-medium text-neutral-200">
                Filter
              </legend>

              <div class="flex flex-wrap gap-2">
                <button
                  v-for="option in filterOptions"
                  :key="option.value"
                  type="button"
                  :aria-pressed="draftFilter === option.value"
                  class="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium transition"
                  :class="draftFilter === option.value
                    ? 'border-white bg-white text-black'
                    : 'border-neutral-600 bg-transparent text-white hover:border-white'"
                  @click="draftFilter = option.value"
                >
                  {{ option.label }}
                </button>
              </div>

              <p class="mt-2 text-sm text-neutral-400">
                {{ filterHint }}
              </p>
            </fieldset>

            <div class="mt-5 flex flex-wrap gap-3">
              <AppButton :loading="isApplying" @click="applyChanges">
                <Crop aria-hidden="true" class="h-4 w-4" />
                Update page
              </AppButton>

              <AppButton variant="secondary" @click="resetCorners">
                <RotateCcw aria-hidden="true" class="h-4 w-4" />
                Reset corners
              </AppButton>
            </div>
          </div>
        </div>
      </section>

      <section
        v-if="pages.length"
        aria-labelledby="scan-pages-heading"
        class="border-t border-neutral-700 pt-8"
      >
        <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="scan-pages-heading" class="text-lg font-medium">
              Pages
            </h2>
            <p class="mt-1 text-sm text-neutral-300">
              Reorder or remove pages before exporting.
            </p>
          </div>

          <p aria-live="polite" class="text-sm text-neutral-300">
            {{ pages.length }} {{ pages.length === 1 ? 'page' : 'pages' }}
          </p>
        </div>

        <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li
            v-for="(page, index) in pages"
            :key="page.id"
            class="rounded-xl border p-3 transition-colors"
            :class="selectedPageId === page.id
              ? 'border-white bg-neutral-800'
              : 'border-neutral-700 bg-neutral-900'"
          >
            <button
              type="button"
              class="block w-full overflow-hidden rounded-lg bg-neutral-800"
              :aria-label="`Edit page ${index + 1}`"
              :aria-pressed="selectedPageId === page.id"
              @click="selectPage(page.id)"
            >
              <img
                :src="page.resultUrl"
                :alt="`Page ${index + 1} preview`"
                class="h-32 w-full object-contain"
              >
            </button>

            <div class="mt-2 flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-medium">
                  Page {{ index + 1 }}
                </p>
                <p class="text-xs text-neutral-400">
                  {{ scanFilterLabels[page.filter] }} · {{ page.width }} × {{ page.height }} px
                </p>
                <p class="truncate text-xs text-neutral-400" :title="page.label">
                  {{ page.label }}
                </p>
              </div>

              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white disabled:cursor-not-allowed disabled:text-neutral-600"
                  :disabled="index === 0"
                  :aria-label="`Move page ${index + 1} up`"
                  @click="movePage(index, -1)"
                >
                  <ArrowUp aria-hidden="true" class="h-4 w-4" />
                </button>

                <button
                  type="button"
                  class="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white disabled:cursor-not-allowed disabled:text-neutral-600"
                  :disabled="index === pages.length - 1"
                  :aria-label="`Move page ${index + 1} down`"
                  @click="movePage(index, 1)"
                >
                  <ArrowDown aria-hidden="true" class="h-4 w-4" />
                </button>

                <button
                  type="button"
                  class="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white"
                  :aria-label="`Edit page ${index + 1}`"
                  @click="selectPage(page.id)"
                >
                  <Crop aria-hidden="true" class="h-4 w-4" />
                </button>

                <button
                  type="button"
                  class="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white"
                  :aria-label="`Remove page ${index + 1}`"
                  @click="removePage(page.id)"
                >
                  <Trash2 aria-hidden="true" class="h-4 w-4" />
                </button>
              </div>
            </div>
          </li>
        </ul>
      </section>

      <section
        v-else-if="!isAdding"
        aria-label="Empty document"
        class="rounded-2xl border border-dashed border-neutral-700 p-8 text-center"
      >
        <FileImage aria-hidden="true" class="mx-auto mb-3 h-10 w-10 text-neutral-500" />
        <p class="font-medium">
          No pages yet
        </p>
        <p class="mx-auto mt-1 max-w-md text-sm text-neutral-400">
          Add photos or a PDF above, or take a photo with your camera. Camera access needs permission and a secure page (HTTPS or localhost).
        </p>
      </section>

      <section
        v-if="pages.length"
        aria-labelledby="scan-export-heading"
        class="space-y-4 border-t border-neutral-700 pt-8"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="scan-export-heading" class="text-lg font-medium">
              Export
            </h2>
            <p class="mt-1 text-sm text-neutral-300">
              {{ pages.length }} {{ pages.length === 1 ? 'page becomes one A4 page' : 'pages become A4 pages' }}, fitted without cropping.
            </p>
          </div>

          <div class="flex flex-wrap gap-3">
            <AppButton :loading="isExporting" :disabled="isExporting || isApplying || isAdding" @click="exportPdf">
              <Download aria-hidden="true" class="h-4 w-4" />
              Download PDF
            </AppButton>

            <AppButton
              variant="secondary"
              :disabled="isAdding || isApplying || isExporting"
              @click="clearDocument"
            >
              Clear document
            </AppButton>
          </div>
        </div>

        <p class="text-sm text-neutral-400">
          File name: {{ exportName }}
        </p>
      </section>

      <p class="text-sm text-neutral-400">
        Up to {{ maxScanPages }} pages per document. Corrections run at up to 2400 px. Exported pages are images, so text is not selectable. Black & white removes shadows but can erase faint pencil, photos, and colored stamps.
      </p>
    </div>
  </ToolPageLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Crop,
  Download,
  FileImage,
  RotateCcw,
  Trash2
} from 'lucide-vue-next'
import { detectFileKind, getExtension } from '~/utils/pdf/detect'
import { isEncryptedPdfError } from '~/utils/pdf/isEncryptedPdfError'
import { toBlobPart } from '~/utils/pdf/blobPart'
import { getPdfFileName } from '~/utils/downloadFileName'
import { fullQuad, type Quad } from '~/utils/scan/geometry'
import {
  canvasToJpeg,
  loadBlobCanvas,
  loadImageFile,
  maxPreviewEdge,
  processScan,
  scanFilterLabels,
  type ScanFilter
} from '~/utils/scan/process'
import { maxScanPages, renderPdfPages, scansToPdf } from '~/utils/scan/pdf'

interface ScanPage {
  id: string
  label: string
  sourceName: string
  sourceBlob: Blob
  sourceUrl: string
  corners: Quad
  filter: ScanFilter
  resultBlob: Blob
  resultUrl: string
  width: number
  height: number
}

const cornerLabels = ['Top left', 'Top right', 'Bottom right', 'Bottom left']
const filterOptions = (Object.keys(scanFilterLabels) as ScanFilter[]).map(value => ({
  value,
  label: scanFilterLabels[value]
}))

const pages = shallowRef<ScanPage[]>([])
const selectedPageId = ref('')
const draftCorners = ref<Quad>(fullQuad())
const draftFilter = ref<ScanFilter>('color')
const previewUrl = ref('')
const isPreviewing = ref(false)
const previewError = ref('')
const isAdding = ref(false)
const isApplying = ref(false)
const isExporting = ref(false)
const statusMessage = ref('')
const hasError = ref(false)
const editorWrapper = ref<HTMLElement | null>(null)
const videoElement = ref<HTMLVideoElement | null>(null)
const cameraActive = ref(false)
const cameraReady = ref(false)
const cameraError = ref('')
const isStartingCamera = ref(false)
const draggingCorner = ref<number | null>(null)

let editorCanvas: HTMLCanvasElement | null = null
let editorVersion = 0
let previewVersion = 0
let previewTimer: ReturnType<typeof setTimeout> | null = null
let previewOwned = false
let cameraStream: MediaStream | null = null
let cameraRequestVersion = 0
let pageCounter = 0
let cameraCounter = 0

const selectedPage = computed(() =>
  pages.value.find(page => page.id === selectedPageId.value) ?? null
)

const selectedIndex = computed(() =>
  pages.value.findIndex(page => page.id === selectedPageId.value)
)

const polygonPoints = computed(() =>
  draftCorners.value.map(corner => `${corner.x * 100},${corner.y * 100}`).join(' ')
)

const filterHint = computed(() => {
  if (draftFilter.value === 'gray') {
    return 'Removes color and evens out uneven lighting. Good for typed or handwritten pages.'
  }
  if (draftFilter.value === 'bw') {
    return 'High-contrast black and white with local shadow removal. Photos, colored stamps, and faint pencil can disappear.'
  }
  return 'Keeps the corrected page in its original colors.'
})

const exportName = computed(() =>
  getPdfFileName(pages.value[0]?.sourceName || 'scan', 'scanned')
)

const showStatus = (message: string, error = false) => {
  statusMessage.value = message
  hasError.value = error
}

const errorMessage = (error: unknown): string => {
  if (isEncryptedPdfError(error) || (error instanceof Error && error.name === 'PasswordException')) {
    return 'This PDF is password protected. Unlock it first, then add its pages.'
  }
  if (error instanceof Error && error.message) return error.message
  return 'Unable to prepare this page. It may be damaged or unsupported.'
}

const unsupportedMessage = (file: File): string => {
  const extension = getExtension(file.name)
  const photos = ['heic', 'heif', 'tif', 'tiff', 'psd', 'raw']
  const office = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']

  if (photos.includes(extension)) {
    return `${file.name} uses a format browsers cannot decode. Convert it to JPG or PNG first.`
  }
  if (office.includes(extension)) {
    return `${file.name} is an Office document. Export it as PDF first, then add the PDF.`
  }
  return `${file.name} is not an image or PDF. Use JPG, PNG, WebP, or PDF.`
}

const clearStatus = () => {
  statusMessage.value = ''
  hasError.value = false
}

const setPreviewUrl = (url: string, owned: boolean) => {
  if (previewOwned && previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
  }
  previewUrl.value = url
  previewOwned = owned
}

const clearEditor = () => {
  editorVersion += 1
  previewVersion += 1
  if (previewTimer) {
    clearTimeout(previewTimer)
    previewTimer = null
  }
  editorCanvas = null
  selectedPageId.value = ''
  draggingCorner.value = null
  draftCorners.value = fullQuad()
  draftFilter.value = 'color'
  previewError.value = ''
  isPreviewing.value = false
  setPreviewUrl('', false)
}

const prepareEditor = async (page: ScanPage) => {
  const version = ++editorVersion
  editorCanvas = null

  try {
    const canvas = await loadBlobCanvas(page.sourceBlob)

    if (version !== editorVersion || selectedPageId.value !== page.id) return

    editorCanvas = canvas
    schedulePreview(0)
  } catch {
    if (version === editorVersion) {
      previewError.value = 'This page could not be reopened for editing.'
    }
  }
}

const selectPage = (id: string) => {
  const page = pages.value.find(candidate => candidate.id === id)
  if (!page) return
  if (selectedPageId.value === id && editorCanvas) return

  selectedPageId.value = id
  draftCorners.value = page.corners.map(corner => ({ ...corner })) as Quad
  draftFilter.value = page.filter
  previewError.value = ''
  previewVersion += 1
  if (previewTimer) {
    clearTimeout(previewTimer)
    previewTimer = null
  }
  isPreviewing.value = false
  setPreviewUrl(page.resultUrl, false)
  void prepareEditor(page)
}

const schedulePreview = (delay = 180) => {
  if (!editorCanvas) return
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = setTimeout(() => {
    previewTimer = null
    void renderPreview()
  }, delay)
}

const renderPreview = async () => {
  const page = selectedPage.value
  const canvas = editorCanvas
  if (!page || !canvas) return

  const version = ++previewVersion
  isPreviewing.value = true
  previewError.value = ''

  try {
    const result = await processScan(canvas, {
      corners: draftCorners.value.map(corner => ({ ...corner })) as Quad,
      filter: draftFilter.value,
      maxEdge: maxPreviewEdge
    })

    if (version !== previewVersion) return
    setPreviewUrl(URL.createObjectURL(result.blob), true)
  } catch (error) {
    if (version !== previewVersion) return
    previewError.value = errorMessage(error)
  } finally {
    if (version === previewVersion) isPreviewing.value = false
  }
}

watch([draftFilter, draftCorners], () => schedulePreview(), { deep: true })

const clamp = (value: number) => Math.min(1, Math.max(0, value))

const startCornerDrag = (index: number, event: PointerEvent) => {
  const target = event.currentTarget as HTMLElement | null
  draggingCorner.value = index

  try {
    target?.setPointerCapture?.(event.pointerId)
  } catch {
    // Pointer capture is unavailable for synthetic events; dragging still works.
  }

  event.preventDefault()
}

const moveCorner = (index: number, event: PointerEvent) => {
  const wrapper = editorWrapper.value
  if (!wrapper || draggingCorner.value !== index) return

  if (event.buttons === 0) {
    draggingCorner.value = null
    return
  }

  const bounds = wrapper.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return

  const corner = draftCorners.value[index]!
  corner.x = clamp((event.clientX - bounds.left) / bounds.width)
  corner.y = clamp((event.clientY - bounds.top) / bounds.height)
}

const endCornerDrag = (event: PointerEvent) => {
  const target = event.currentTarget as HTMLElement | null
  draggingCorner.value = null

  try {
    target?.releasePointerCapture?.(event.pointerId)
  } catch {
    // The pointer may already be released, for example on pointercancel.
  }
}

const nudgeCorner = (index: number, event: KeyboardEvent) => {
  const step = event.shiftKey ? 0.02 : 0.005
  let dx = 0
  let dy = 0

  if (event.key === 'ArrowLeft') dx = -step
  else if (event.key === 'ArrowRight') dx = step
  else if (event.key === 'ArrowUp') dy = -step
  else if (event.key === 'ArrowDown') dy = step
  else return

  event.preventDefault()
  const corner = draftCorners.value[index]!
  corner.x = clamp(corner.x + dx)
  corner.y = clamp(corner.y + dy)
}

const resetCorners = () => {
  draftCorners.value = fullQuad()
}

const appendSource = async (
  canvas: HTMLCanvasElement,
  label: string,
  sourceName: string
): Promise<ScanPage> => {
  const processed = await processScan(canvas, { corners: fullQuad(), filter: 'color' })
  const sourceBlob = await canvasToJpeg(canvas, 0.92)
  pageCounter += 1

  const page: ScanPage = {
    id: `scan-${Date.now()}-${pageCounter}`,
    label,
    sourceName,
    sourceBlob,
    sourceUrl: URL.createObjectURL(sourceBlob),
    corners: fullQuad(),
    filter: 'color',
    resultBlob: processed.blob,
    resultUrl: URL.createObjectURL(processed.blob),
    width: processed.width,
    height: processed.height
  }

  pages.value = [...pages.value, page]
  return page
}

const handleFiles = async (files: File[]) => {
  if (isAdding.value || !files.length) return

  if (pages.value.length >= maxScanPages) {
    showStatus(`This document already has ${maxScanPages} pages. Remove a page before adding more.`, true)
    return
  }

  stopCamera()
  clearStatus()
  isAdding.value = true
  const newIds: string[] = []
  const skippedReasons: string[] = []
  let skippedFiles = 0
  let skippedPages = 0
  let hitPageLimit = false

  try {
    for (const file of files) {
      if (pages.value.length >= maxScanPages) {
        skippedFiles += 1
        hitPageLimit = true
        continue
      }

      try {
        const kind = detectFileKind(file)

        if (kind === 'pdf') {
          statusMessage.value = `Reading ${file.name}…`
          const bytes = new Uint8Array(await file.arrayBuffer())
          const result = await renderPdfPages(
            bytes,
            {
              limit: maxScanPages - pages.value.length,
              onProgress: (page, total) => {
                statusMessage.value = `Rendering ${file.name}: page ${page} of ${total}…`
              }
            },
            async source => {
              statusMessage.value = `Preparing ${file.name}: page ${source.pageNumber} of ${source.totalPages}…`
              const page = await appendSource(
                source.canvas,
                `${file.name} — page ${source.pageNumber}`,
                file.name
              )
              newIds.push(page.id)
            }
          )

          if (result.totalPages > result.renderedPages) {
            skippedPages += result.totalPages - result.renderedPages
            hitPageLimit = true
          }
        } else if (kind === 'image') {
          statusMessage.value = `Preparing ${file.name}…`
          const canvas = await loadImageFile(file)
          const page = await appendSource(canvas, file.name, file.name)
          newIds.push(page.id)
        } else {
          skippedFiles += 1
          skippedReasons.push(unsupportedMessage(file))
        }
      } catch (error) {
        skippedFiles += 1
        skippedReasons.push(errorMessage(error))
      }
    }

    if (newIds.length) {
      selectPage(newIds[0]!)
      const count = newIds.length
      showStatus(`Added ${count} ${count === 1 ? 'page' : 'pages'}. Adjust the corners if the paper does not fill the photo.`)
    }

    if (skippedFiles || skippedPages) {
      const parts: string[] = []

      if (skippedFiles) {
        parts.push(`${skippedFiles} ${skippedFiles === 1 ? 'file was' : 'files were'} skipped.`)
      }
      if (skippedPages) {
        parts.push(`${skippedPages} PDF ${skippedPages === 1 ? 'page was' : 'pages were'} not added.`)
      }

      const reasons = [...new Set(skippedReasons)]

      if (hitPageLimit) {
        reasons.push(`The ${maxScanPages}-page limit was reached.`)
      }

      const note = `${parts.join(' ')}${reasons.length ? ` ${reasons.join(' ')}` : ''}`
      showStatus(newIds.length ? `${newIds.length} added. ${note}` : note, true)
    }
  } catch (error) {
    if (newIds.length) selectPage(newIds[0]!)
    showStatus(errorMessage(error), true)
  } finally {
    isAdding.value = false
  }
}

const applyChanges = async () => {
  const page = selectedPage.value
  const canvas = editorCanvas
  if (!page || !canvas || isApplying.value) return

  const pageId = page.id
  const corners = draftCorners.value.map(corner => ({ ...corner })) as Quad
  const filter = draftFilter.value
  const stillSelected = () => selectedPageId.value === pageId
  isApplying.value = true
  showStatus('Updating this page…')

  try {
    const result = await processScan(canvas, { corners, filter })

    if (!pages.value.some(candidate => candidate.id === pageId)) return

    const updated: ScanPage = {
      ...page,
      corners,
      filter,
      resultBlob: result.blob,
      resultUrl: URL.createObjectURL(result.blob),
      width: result.width,
      height: result.height
    }

    URL.revokeObjectURL(page.resultUrl)
    pages.value = pages.value.map(candidate => candidate.id === pageId ? updated : candidate)
    // The user may have selected another page while this page was processing.
    if (stillSelected()) setPreviewUrl(updated.resultUrl, false)
    showStatus('Page updated.')
  } catch (error) {
    showStatus(errorMessage(error), true)
  } finally {
    isApplying.value = false
  }
}

const removePage = (id: string) => {
  if (isApplying.value) return

  const index = pages.value.findIndex(page => page.id === id)
  if (index === -1) return

  const page = pages.value[index]!
  URL.revokeObjectURL(page.sourceUrl)
  URL.revokeObjectURL(page.resultUrl)
  pages.value = pages.value.filter(candidate => candidate.id !== id)

  if (selectedPageId.value === id) {
    clearEditor()
    const next = pages.value[Math.min(index, pages.value.length - 1)]
    if (next) selectPage(next.id)
  }

  showStatus('Page removed.')
}

const movePage = (index: number, direction: -1 | 1) => {
  const target = index + direction
  if (target < 0 || target >= pages.value.length) return

  const next = [...pages.value]
  const current = next[index]!
  next[index] = next[target]!
  next[target] = current
  pages.value = next
}

const clearDocument = () => {
  stopCamera()
  for (const page of pages.value) {
    URL.revokeObjectURL(page.sourceUrl)
    URL.revokeObjectURL(page.resultUrl)
  }
  pages.value = []
  clearEditor()
  clearStatus()
  cameraError.value = ''
}

const exportPdf = async () => {
  if (!pages.value.length || isExporting.value) return

  isExporting.value = true
  showStatus('Building the PDF…')

  try {
    const bytes = await scansToPdf(pages.value.map(page => ({
      blob: page.resultBlob,
      width: page.width,
      height: page.height
    })))
    const blob = new Blob([toBlobPart(bytes)], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportName.value
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showStatus(`PDF ready. ${pages.value.length} ${pages.value.length === 1 ? 'page' : 'pages'} exported as ${exportName.value}.`)
  } catch (error) {
    showStatus(errorMessage(error), true)
  } finally {
    isExporting.value = false
  }
}

const stopCamera = () => {
  cameraRequestVersion += 1
  cameraStream?.getTracks().forEach(track => track.stop())
  cameraStream = null
  cameraActive.value = false
  cameraReady.value = false
  isStartingCamera.value = false
  if (videoElement.value) videoElement.value.srcObject = null
}

const startCamera = async () => {
  if (isAdding.value || isStartingCamera.value) return

  cameraError.value = ''
  stopCamera()

  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError.value = 'This browser does not support camera access. Add a photo instead.'
    return
  }

  const version = ++cameraRequestVersion
  isStartingCamera.value = true

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    })

    if (version !== cameraRequestVersion) {
      stream.getTracks().forEach(track => track.stop())
      return
    }

    cameraStream = stream
    cameraActive.value = true
    cameraReady.value = false
    await nextTick()

    const video = videoElement.value
    if (!video) {
      stopCamera()
      return
    }

    video.srcObject = stream
    await video.play()
    cameraReady.value = true
  } catch (error) {
    if (version !== cameraRequestVersion) return
    stopCamera()
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      cameraError.value = 'Camera permission was denied. Allow access in your browser, or add a photo instead.'
    } else {
      cameraError.value = 'Unable to start the camera. Check that it is connected and not used by another app.'
    }
  } finally {
    if (version === cameraRequestVersion) isStartingCamera.value = false
  }
}

const capturePhoto = async () => {
  const video = videoElement.value
  if (!video || !cameraReady.value || !video.videoWidth) {
    cameraError.value = 'The camera is not ready yet. Wait a moment and try again.'
    return
  }

  if (pages.value.length >= maxScanPages) {
    showStatus(`This document already has ${maxScanPages} pages. Remove a page before adding more.`, true)
    stopCamera()
    return
  }

  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const context = canvas.getContext('2d')

  if (!context) {
    cameraError.value = 'Unable to capture this frame. Add a photo instead.'
    return
  }

  context.drawImage(video, 0, 0, canvas.width, canvas.height)
  stopCamera()
  isAdding.value = true
  cameraCounter += 1
  showStatus('Preparing camera photo…')

  try {
    const page = await appendSource(canvas, `Camera scan ${cameraCounter}`, `camera scan ${cameraCounter}`)
    selectPage(page.id)
    showStatus('Page added from the camera. Adjust the corners if the paper does not fill the frame.')
  } catch (error) {
    showStatus(errorMessage(error), true)
  } finally {
    isAdding.value = false
  }
}

onBeforeUnmount(() => {
  stopCamera()
  clearEditor()
  for (const page of pages.value) {
    URL.revokeObjectURL(page.sourceUrl)
    URL.revokeObjectURL(page.resultUrl)
  }
})
</script>
