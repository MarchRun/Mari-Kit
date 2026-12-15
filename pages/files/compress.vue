<template>
  <ToolPageLayout
    title="File Compressor"
    description="Shrink images or PDFs in your browser. Images keep their pixels; PDF pages are flattened, so text stops being selectable."
    category="Files"
  >
    <form class="space-y-8" @submit.prevent="handleCompress">
      <section aria-labelledby="compress-kind-heading">
        <h2 id="compress-kind-heading" class="mb-4 text-lg font-medium">
          What are you compressing?
        </h2>

        <label for="compress-kind" class="mb-2 block text-sm font-medium text-neutral-200">
          File type
        </label>

        <select
          id="compress-kind"
          :value="kind"
          class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white transition-colors hover:border-neutral-400 focus:border-white focus:outline-none"
          @change="setKind(($event.target as HTMLSelectElement).value as CompressKind)"
        >
          <option value="images">Images — JPG, PNG, WebP</option>
          <option value="pdf">PDF</option>
          <option value="zip" disabled>ZIP archive — not available</option>
          <option value="gzip" disabled>Gzip file — not available</option>
          <option value="video" disabled>Video — not available</option>
        </select>

        <p class="mt-2 text-sm text-neutral-400">
          ZIP, Gzip, and video compression are not available in this version.
        </p>
      </section>

      <section
        v-if="kind === 'images'"
        aria-labelledby="compress-image-settings-heading"
        class="space-y-6"
      >
        <h2 id="compress-image-settings-heading" class="text-lg font-medium">
          Image settings
        </h2>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-neutral-200">
            Mode
          </legend>

          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              :aria-pressed="mode === 'quality'"
              class="min-h-11 rounded-xl border px-5 py-3 text-sm font-medium transition"
              :class="mode === 'quality'
                ? 'border-white bg-white text-black'
                : 'border-neutral-600 bg-transparent text-white hover:border-white'"
              @click="setMode('quality')"
            >
              Quality
            </button>

            <button
              type="button"
              :aria-pressed="mode === 'target'"
              class="min-h-11 rounded-xl border px-5 py-3 text-sm font-medium transition"
              :class="mode === 'target'
                ? 'border-white bg-white text-black'
                : 'border-neutral-600 bg-transparent text-white hover:border-white'"
              @click="setMode('target')"
            >
              Target size
            </button>
          </div>
        </fieldset>

        <div class="grid gap-6 sm:grid-cols-2">
          <div>
            <label for="compress-output" class="mb-2 block text-sm font-medium text-neutral-200">
              Output format
            </label>

            <select
              id="compress-output"
              v-model="outputFormat"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white focus:border-white focus:outline-none"
            >
              <option value="auto">Auto — keep each format</option>
              <option value="jpeg">JPEG — smallest, no transparency</option>
              <option value="webp">WebP — small, keeps transparency</option>
              <option value="png">PNG — lossless, larger</option>
            </select>
          </div>

          <div v-if="mode === 'quality'">
            <label for="compress-quality" class="mb-2 flex items-center justify-between text-sm font-medium text-neutral-200">
              <span>Quality</span>
              <span>{{ quality }}%</span>
            </label>

            <input
              id="compress-quality"
              v-model.number="quality"
              type="range"
              min="10"
              max="100"
              step="5"
              :disabled="outputFormat === 'png'"
              class="min-h-11 w-full accent-white disabled:cursor-not-allowed disabled:opacity-50"
            >
          </div>

          <div v-else>
            <label for="compress-target" class="mb-2 block text-sm font-medium text-neutral-200">
              Target size per image (KB)
            </label>

            <input
              id="compress-target"
              v-model.number="targetKb"
              type="number"
              min="5"
              max="50000"
              step="5"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white focus:border-white focus:outline-none"
            >
          </div>
        </div>

        <p class="text-sm text-neutral-400">
          {{ imageModeHint }}
        </p>
      </section>

      <section
        v-else
        aria-labelledby="compress-pdf-settings-heading"
        class="space-y-6"
      >
        <h2 id="compress-pdf-settings-heading" class="text-lg font-medium">
          PDF settings
        </h2>

        <div class="grid gap-6 sm:grid-cols-2">
          <div>
            <label for="compress-pdf-quality" class="mb-2 flex items-center justify-between text-sm font-medium text-neutral-200">
              <span>Image quality</span>
              <span>{{ pdfQuality }}%</span>
            </label>

            <input
              id="compress-pdf-quality"
              v-model.number="pdfQuality"
              type="range"
              min="30"
              max="95"
              step="5"
              class="min-h-11 w-full accent-white"
            >
          </div>

          <div>
            <label for="compress-pdf-scale" class="mb-2 block text-sm font-medium text-neutral-200">
              Resolution
            </label>

            <select
              id="compress-pdf-scale"
              v-model.number="pdfScale"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white focus:border-white focus:outline-none"
            >
              <option :value="1">Standard (1x)</option>
              <option :value="1.5">High (1.5x)</option>
              <option :value="2">Maximum (2x)</option>
            </select>
          </div>
        </div>

        <div
          role="note"
          class="flex gap-3 rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-sm text-neutral-300"
        >
          <TriangleAlert aria-hidden="true" class="h-5 w-5 shrink-0" />

          <p>
            This rewrites every page as a JPEG. Text stops being selectable, and links, form fields, bookmarks, and the original metadata are lost. Higher resolution keeps text sharper but makes the file bigger.
          </p>
        </div>
      </section>

      <section aria-labelledby="compress-files-heading">
        <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="compress-files-heading" class="text-lg font-medium">
              {{ kind === 'images' ? 'Images' : 'PDF file' }}
            </h2>
            <p class="mt-1 text-sm text-neutral-300">
              {{ kind === 'images'
                ? 'Add one or more images. Multiple results download as a ZIP.'
                : 'One PDF is compressed at a time.' }}
            </p>
          </div>

          <p aria-live="polite" class="text-sm text-neutral-300">
            {{ files.length }} {{ files.length === 1 ? 'file' : 'files' }} selected
          </p>
        </div>

        <AppFileDropZone
          :label="kind === 'images' ? 'Choose images' : 'Choose a PDF file'"
          :hint="kind === 'images' ? 'Select or drop JPG, PNG, or WebP files' : 'Select or drop a PDF to compress'"
          :multiple="kind === 'images'"
          :current-total-bytes="files.reduce((total, file) => total + file.size, 0)"
          @files-selected="handleFiles"
        />

        <ul v-if="files.length" class="mt-4 space-y-3">
          <li
            v-for="(file, index) in files"
            :key="`${file.name}-${index}`"
            class="flex items-center gap-4 rounded-xl border border-neutral-700 bg-neutral-900 p-4"
          >
            <FileText aria-hidden="true" class="h-6 w-6 shrink-0 text-neutral-300" />

            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">
                {{ file.name }}
              </p>
              <p class="mt-1 text-sm text-neutral-300">
                {{ formatFileSize(file.size) }}
              </p>
            </div>

            <button
              type="button"
              class="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-800 hover:text-white"
              :aria-label="`Remove ${file.name}`"
              @click="removeFile(index)"
            >
              <Trash2 aria-hidden="true" class="h-5 w-5" />
            </button>
          </li>
        </ul>
      </section>

      <div class="flex flex-col gap-3 border-t border-neutral-700 pt-6 sm:flex-row">
        <AppButton
          type="submit"
          class="w-full sm:w-auto"
          :disabled="!files.length"
          :loading="isWorking"
        >
          <Minimize2 aria-hidden="true" class="h-4 w-4" />
          Compress
        </AppButton>

        <AppButton
          variant="secondary"
          class="w-full sm:w-auto"
          :disabled="!files.length && !resultUrl"
          @click="clearAll"
        >
          Clear
        </AppButton>

        <AppButton
          class="w-full sm:ml-auto sm:w-auto"
          :disabled="!resultUrl"
          @click="downloadResult"
        >
          <Download aria-hidden="true" class="h-4 w-4" />
          {{ resultIsZip ? 'Download ZIP' : 'Download' }}
        </AppButton>
      </div>

      <p
        v-if="statusMessage"
        :role="hasError ? 'alert' : 'status'"
        :aria-live="hasError ? 'assertive' : 'polite'"
        class="text-sm"
        :class="hasError ? 'text-red-300' : 'text-neutral-200'"
      >
        {{ statusMessage }}
      </p>

      <section v-if="results.length" aria-labelledby="compress-results-heading" class="space-y-3">
        <div class="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <h2 id="compress-results-heading" class="text-lg font-medium">
            Results
          </h2>

          <p class="text-sm text-neutral-300">
            {{ sizeSummary }}
          </p>
        </div>

        <ul class="space-y-2">
          <li
            v-for="row in results"
            :key="row.name"
            class="rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-sm"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="font-medium">{{ row.name }}</span>
              <span class="text-neutral-300">
                {{ formatFileSize(row.originalSize) }} → {{ formatFileSize(row.size) }}
                <span v-if="row.size >= row.originalSize" class="ml-2 text-amber-300">larger</span>
              </span>
            </div>

            <p v-if="row.width" class="mt-1 text-neutral-400">
              {{ row.width }} × {{ row.height }} px<span v-if="row.note"> · {{ row.note }}</span>
            </p>
          </li>
        </ul>

        <p v-if="anyResultLarger" class="text-sm text-neutral-400">
          Some results are larger than the originals. Try lower quality, a smaller target size, or a different output format.
        </p>
      </section>

      <p class="text-sm text-neutral-400">
        Up to {{ maxCompressPages }} PDF pages per run. Encrypted PDFs must be unlocked first. Images larger than 6000 px are scaled down before compression.
      </p>
    </form>
  </ToolPageLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Download, FileText, Minimize2, Trash2, TriangleAlert } from 'lucide-vue-next'
import {
  compressImage,
  imageExtensions,
  type ImageFormat
} from '~/utils/image/compress'
import { compressPdf, maxCompressPages } from '~/utils/pdf/compress'
import { isEncryptedPdfError } from '~/utils/pdf/isEncryptedPdfError'
import { toBlobPart } from '~/utils/pdf/blobPart'
import { createZip } from '~/utils/zip'
import { getCompressedFileName } from '~/utils/downloadFileName'

type CompressKind = 'images' | 'pdf'
type ImageMode = 'quality' | 'target'
type OutputFormat = 'auto' | ImageFormat

interface ResultRow {
  name: string
  originalSize: number
  size: number
  width?: number
  height?: number
  note?: string
  blob?: Blob
}

const maxImages = 20
const maxTargetKb = 50000

const kind = ref<CompressKind>('images')
const mode = ref<ImageMode>('quality')
const outputFormat = ref<OutputFormat>('auto')
const quality = ref(75)
const targetKb = ref(200)
const pdfQuality = ref(70)
const pdfScale = ref(1.5)
const files = ref<File[]>([])
const results = ref<ResultRow[]>([])
const isWorking = ref(false)
const statusMessage = ref('')
const hasError = ref(false)
const resultUrl = ref('')
const resultName = ref('')
let workVersion = 0

const resultIsZip = computed(() => kind.value === 'images' && results.value.length > 1)

const totalOriginal = computed(() => results.value.reduce((total, row) => total + row.originalSize, 0))
const totalCompressed = computed(() => results.value.reduce((total, row) => total + row.size, 0))
const anyResultLarger = computed(() => results.value.some(row => row.size >= row.originalSize))

const sizeSummary = computed(() => {
  if (!results.value.length) return ''
  const before = formatFileSize(totalOriginal.value)
  const after = formatFileSize(totalCompressed.value)
  const change = totalOriginal.value
    ? Math.round((1 - totalCompressed.value / totalOriginal.value) * 100)
    : 0
  const label = change >= 0 ? `${change}% smaller` : `${Math.abs(change)}% larger`
  return `${before} → ${after} (${label})`
})

const imageModeHint = computed(() => {
  if (mode.value === 'target') {
    return 'Quality and, if needed, dimensions are reduced until each image fits the target. The result is approximate. PNG can only shrink by using fewer pixels.'
  }
  if (outputFormat.value === 'png') {
    return 'PNG is lossless, so the quality slider does not apply. Use target size to resize it, or choose WebP or JPEG.'
  }
  if (outputFormat.value === 'jpeg') {
    return 'JPEG does not support transparency; transparent areas become white.'
  }
  return 'Encodes at the selected quality. Lower values mean smaller files.'
})

const extensionOf = (name: string): string => {
  const match = /\.([A-Za-z0-9]+)$/.exec(name)
  return match?.[1]?.toLowerCase() ?? ''
}

const imageFormatOf = (file: File): ImageFormat | null => {
  const extension = extensionOf(file.name)
  if (extension === 'jpg' || extension === 'jpeg') return 'jpeg'
  if (extension === 'png') return 'png'
  if (extension === 'webp') return 'webp'
  if (file.type === 'image/jpeg') return 'jpeg'
  if (file.type === 'image/png') return 'png'
  if (file.type === 'image/webp') return 'webp'
  return null
}

const isPdfFile = (file: File): boolean =>
  extensionOf(file.name) === 'pdf' || file.type === 'application/pdf'

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const clearResultUrl = () => {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = ''
  resultName.value = ''
}

const resetResults = () => {
  workVersion += 1
  // A run invalidated here may never reach its own finally block, so release
  // the busy state explicitly.
  isWorking.value = false
  clearResultUrl()
  results.value = []
  statusMessage.value = ''
  hasError.value = false
}

const clearAll = () => {
  files.value = []
  resetResults()
}

const setKind = (next: CompressKind) => {
  if (next === kind.value) return
  kind.value = next
  clearAll()
}

const setMode = (next: ImageMode) => {
  if (next === mode.value) return
  mode.value = next
  resetResults()
}

const removeFile = (index: number) => {
  files.value = files.value.filter((_, fileIndex) => fileIndex !== index)
  resetResults()
}

// Settings changes make an existing download stale, so drop the result but
// keep the selected files for another attempt.
watch([outputFormat, quality, targetKb, pdfQuality, pdfScale], resetResults)

const handleFiles = (selected: File[]) => {
  resetResults()
  const accepted = selected.filter(file =>
    kind.value === 'images' ? imageFormatOf(file) !== null : isPdfFile(file)
  )

  if (accepted.length !== selected.length) {
    hasError.value = true
    const skipped = selected.length - accepted.length
    statusMessage.value = kind.value === 'images'
      ? `${skipped} ${skipped === 1 ? 'file was' : 'files were'} skipped. Use JPG, PNG, or WebP images.`
      : `${skipped} ${skipped === 1 ? 'file was' : 'files were'} skipped. Only PDF files can be compressed here.`
  }

  if (!accepted.length) return

  if (kind.value === 'images') {
    const room = maxImages - files.value.length
    const roomed = accepted.slice(0, Math.max(0, room))

    if (roomed.length) {
      files.value = [...files.value, ...roomed]
    }

    if (accepted.length > roomed.length) {
      hasError.value = true
      statusMessage.value = `You can compress up to ${maxImages} images at once. ${accepted.length - roomed.length} were not added.`
    }
  } else {
    files.value = accepted.slice(0, 1)
  }
}

const uniqueName = (name: string, used: Set<string>): string => {
  if (!used.has(name)) {
    used.add(name)
    return name
  }

  const dot = name.lastIndexOf('.')
  const stem = dot === -1 ? name : name.slice(0, dot)
  const extension = dot === -1 ? '' : name.slice(dot)
  let index = 2

  while (used.has(`${stem}-${index}${extension}`)) index += 1

  const next = `${stem}-${index}${extension}`
  used.add(next)
  return next
}

const errorMessage = (error: unknown): string => {
  if (isEncryptedPdfError(error) || (error instanceof Error && error.name === 'PasswordException')) {
    return 'This PDF is password protected. Unlock it first, then compress it.'
  }
  if (error instanceof Error && error.message) return error.message
  return 'Unable to compress this file. It may be damaged or unsupported.'
}

const handleCompress = async () => {
  if (!files.value.length || isWorking.value) return

  const version = ++workVersion
  clearResultUrl()
  results.value = []
  hasError.value = false
  statusMessage.value = ''

  if (kind.value === 'images' && mode.value === 'target') {
    if (!Number.isFinite(targetKb.value) || targetKb.value < 5) {
      hasError.value = true
      statusMessage.value = 'Enter a target size of at least 5 KB per image.'
      return
    }

    if (targetKb.value > maxTargetKb) {
      hasError.value = true
      statusMessage.value = `The target size must be ${maxTargetKb} KB or less.`
      return
    }
  }

  isWorking.value = true

  try {
    if (kind.value === 'images') {
      const rows: ResultRow[] = []
      const used = new Set<string>()

      for (let index = 0; index < files.value.length; index += 1) {
        const file = files.value[index]!
        const format = outputFormat.value === 'auto'
          ? imageFormatOf(file) ?? 'jpeg'
          : outputFormat.value

        statusMessage.value = `Compressing image ${index + 1} of ${files.value.length}...`
        const compressed = await compressImage(file, {
          format,
          mode: mode.value,
          quality: quality.value,
          targetBytes: mode.value === 'target' ? targetKb.value * 1024 : undefined
        })
        if (version !== workVersion) return

        rows.push({
          name: uniqueName(getCompressedFileName(file.name, imageExtensions[format]), used),
          originalSize: file.size,
          size: compressed.blob.size,
          width: compressed.width,
          height: compressed.height,
          note: mode.value === 'target' && !compressed.reachedTarget
            ? 'target size could not be reached'
            : undefined,
          blob: compressed.blob
        })
      }

      results.value = rows

      if (rows.length === 1) {
        const row = rows[0]!
        resultUrl.value = URL.createObjectURL(row.blob!)
        resultName.value = row.name
      } else {
        const entries = await Promise.all(rows.map(async row => ({
          name: row.name,
          data: new Uint8Array(await row.blob!.arrayBuffer())
        })))
        if (version !== workVersion) return
        const zip = createZip(entries)
        resultUrl.value = URL.createObjectURL(zip)
        resultName.value = 'marikit-compressed-images.zip'
      }
    } else {
      const file = files.value[0]!
      statusMessage.value = 'Reading PDF...'
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (version !== workVersion) return

      statusMessage.value = 'Rendering PDF pages...'
      const output = await compressPdf(
        bytes,
        { quality: pdfQuality.value, scale: pdfScale.value },
        (page, total) => {
          if (version === workVersion) {
            statusMessage.value = `Compressing page ${page} of ${total}...`
          }
        }
      )
      if (version !== workVersion) return

      const blob = new Blob([toBlobPart(output)], { type: 'application/pdf' })
      resultUrl.value = URL.createObjectURL(blob)
      resultName.value = getCompressedFileName(file.name, 'pdf')
      results.value = [{
        name: resultName.value,
        originalSize: file.size,
        size: output.length
      }]
    }

    if (version !== workVersion) return
    statusMessage.value = `Compression ready. ${sizeSummary.value}.`
    hasError.value = false
  } catch (error) {
    if (version !== workVersion) return
    clearResultUrl()
    results.value = []
    hasError.value = true
    statusMessage.value = errorMessage(error)
  } finally {
    if (version === workVersion) isWorking.value = false
  }
}

const downloadResult = () => {
  if (!resultUrl.value) return
  const link = document.createElement('a')
  link.href = resultUrl.value
  link.download = resultName.value
  link.click()
}

onBeforeUnmount(() => {
  workVersion += 1
  clearResultUrl()
})
</script>
