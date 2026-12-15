<template>
  <ToolPageLayout
    title="PDF Converter"
    description="Convert images, text, CSV, and Markdown into PDF, or turn a PDF back into images or plain text. Everything runs in your browser."
    category="Documents"
  >
    <form class="space-y-8" @submit.prevent="handleConvert">
      <section aria-labelledby="convert-direction-heading">
        <h2 id="convert-direction-heading" class="mb-4 text-lg font-medium">
          Direction
        </h2>

        <div class="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
          <div>
            <label for="convert-source" class="mb-2 block text-sm font-medium text-neutral-200">
              From
            </label>

            <select
              id="convert-source"
              :value="source"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white transition-colors hover:border-neutral-400 focus:border-white focus:outline-none"
              @change="setSource(($event.target as HTMLSelectElement).value as Source)"
            >
              <option value="auto">Auto-detect</option>
              <option value="images">Images — JPG, PNG, WebP, SVG</option>
              <option value="text">Plain text — TXT</option>
              <option value="csv">CSV table</option>
              <option value="markdown">Markdown — MD</option>
              <option value="pdf">PDF</option>
            </select>

            <p class="mt-2 text-sm text-neutral-400">
              {{ detectedLabel }}
            </p>
          </div>

          <button
            type="button"
            :disabled="!canSwap"
            :title="swapHint"
            aria-label="Swap conversion direction"
            class="flex h-12 w-12 items-center justify-center rounded-xl border border-neutral-600 text-white transition hover:border-white disabled:cursor-not-allowed disabled:border-neutral-800 disabled:text-neutral-500 md:mb-8"
            @click="swapDirection"
          >
            <ArrowLeftRight aria-hidden="true" class="h-5 w-5" />
          </button>

          <div>
            <label for="convert-target" class="mb-2 block text-sm font-medium text-neutral-200">
              To
            </label>

            <select
              id="convert-target"
              :value="target"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white transition-colors hover:border-neutral-400 focus:border-white focus:outline-none"
              @change="setTarget(($event.target as HTMLSelectElement).value as Target)"
            >
              <option
                v-for="option in targetOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>

            <p class="mt-2 text-sm text-neutral-400">
              {{ targetHint }}
            </p>
          </div>
        </div>

        <div v-if="source === 'pdf' && target === 'images'" class="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label for="convert-image-format" class="mb-2 block text-sm font-medium text-neutral-200">Image format</label>
            <select
              id="convert-image-format"
              v-model="outputFormat"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white focus:border-white focus:outline-none"
            >
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
            </select>
          </div>

          <div>
            <label for="convert-scale" class="mb-2 block text-sm font-medium text-neutral-200">Quality</label>
            <select
              id="convert-scale"
              v-model.number="scale"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white focus:border-white focus:outline-none"
            >
              <option :value="1">Standard (1x)</option>
              <option :value="2">High (2x)</option>
              <option :value="3">Maximum (3x)</option>
            </select>
          </div>
        </div>
      </section>

      <section aria-labelledby="convert-files-heading">
        <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="convert-files-heading" class="text-lg font-medium">
              {{ filesHeading }}
            </h2>
            <p class="mt-1 text-sm text-neutral-300">
              {{ filesHint }}
            </p>
          </div>
          <p aria-live="polite" class="text-sm text-neutral-300">
            {{ files.length }} {{ files.length === 1 ? 'file' : 'files' }} selected
          </p>
        </div>

        <AppFileDropZone
          :label="dropLabel"
          :hint="dropHint"
          :multiple="acceptsMultiple"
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
          <FileOutput aria-hidden="true" class="h-4 w-4" />
          Convert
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
          Download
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

      <p v-if="target === 'pdf' && source !== 'pdf'" class="text-sm text-neutral-400">
        PDF text uses a Latin-script font. Characters outside Latin-1, such as Chinese, Japanese, Arabic, or emoji, are replaced with "?".
      </p>

      <p class="text-sm text-neutral-400">
        PDF to images renders up to {{ maxConvertedPages }} pages at a time. Encrypted PDFs must be unlocked before conversion.
      </p>
    </form>
  </ToolPageLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { ArrowLeftRight, Download, FileOutput, FileText, Trash2 } from 'lucide-vue-next'
import { getPdfFileName } from '~/utils/downloadFileName'
import { isEncryptedPdfError } from '~/utils/pdf/isEncryptedPdfError'
import {
  csvToPdf,
  describeUnsupported,
  detectFileKind,
  imagesToPdf,
  markdownToPdf,
  maxConvertedPages,
  pdfToImages,
  pdfToText,
  textToPdf,
  type SourceKind
} from '~/utils/pdf/convert'
import { createZip } from '~/utils/zip'
import { toBlobPart } from '~/utils/pdf/blobPart'

type Source = 'auto' | 'images' | 'text' | 'csv' | 'markdown' | 'pdf'
type Target = 'pdf' | 'images' | 'text'

const source = ref<Source>('auto')
const target = ref<Target>('pdf')
const outputFormat = ref<'png' | 'jpeg'>('png')
const scale = ref(2)
const files = ref<File[]>([])
const isWorking = ref(false)
const statusMessage = ref('')
const hasError = ref(false)
const resultUrl = ref('')
const resultName = ref('')
let workVersion = 0

const targetOptions = computed<{ value: Target; label: string }[]>(() => {
  if (source.value === 'pdf') {
    return [
      { value: 'images', label: 'Images — PNG or JPEG' },
      { value: 'text', label: 'Plain text — TXT' }
    ]
  }

  if (source.value === 'auto') {
    return [{ value: 'pdf', label: 'PDF' }]
  }

  return [{ value: 'pdf', label: 'PDF' }]
})

const effectiveKind = computed<SourceKind | null>(() => {
  if (source.value === 'pdf') return 'pdf'
  if (source.value === 'auto') return null
  if (source.value === 'images') return 'image'
  return source.value
})

const acceptsMultiple = computed(() => source.value === 'auto' || source.value === 'images')

const canSwap = computed(() =>
  source.value === 'pdf'
    ? target.value === 'images' || target.value === 'text'
    : (source.value === 'images' || source.value === 'text') && target.value === 'pdf'
)

const swapHint = computed(() => {
  if (canSwap.value) return 'Swap conversion direction'
  if (source.value === 'auto') return 'Choose a format or add a file before swapping'
  if (source.value === 'csv' || source.value === 'markdown') {
    return 'PDF to CSV or Markdown is not reliable, so this direction is one-way'
  }
  return 'This direction cannot be swapped'
})

const detectedKind = computed<SourceKind | null>(() =>
  files.value.length ? detectFileKind(files.value[0]!) : null
)

const detectedLabel = computed(() => {
  if (!files.value.length) {
    return source.value === 'auto'
      ? 'Choose a file and the format is detected automatically.'
      : ''
  }
  if (!detectedKind.value || detectedKind.value === 'unsupported') return ''
  return `Detected: ${kindLabel(detectedKind.value)}`
})

const targetHint = computed(() => {
  if (source.value === 'pdf' && target.value === 'text') {
    return 'Text extraction drops layout, columns, and images. Scanned PDFs need OCR, which this tool does not do.'
  }
  if (source.value === 'pdf' && target.value === 'images') {
    return 'Each page becomes a separate image. Multi-page results are bundled as a ZIP.'
  }
  if (target.value === 'pdf') {
    return 'The result is a new PDF built in your browser.'
  }
  return ''
})

const filesHeading = computed(() => {
  if (source.value === 'pdf') return 'PDF file'
  if (source.value === 'images') return 'Images'
  if (source.value === 'text') return 'Text file'
  if (source.value === 'csv') return 'CSV file'
  if (source.value === 'markdown') return 'Markdown file'
  return 'File'
})

const filesHint = computed(() => {
  if (source.value === 'pdf') return 'One PDF is converted at a time.'
  if (source.value === 'images') return 'Images convert into PDF pages in the order shown.'
  if (source.value === 'auto') return 'Drop a file and we pick the right conversion for it.'
  return 'One file is converted at a time.'
})

const dropLabel = computed(() => source.value === 'pdf' ? 'Choose a PDF file' : 'Choose a file')
const dropHint = computed(() => {
  if (source.value === 'pdf') return 'Select or drop a PDF to convert'
  if (source.value === 'images') return 'Select or drop one or more images'
  if (source.value === 'text') return 'Select or drop a .txt file'
  if (source.value === 'csv') return 'Select or drop a .csv file'
  if (source.value === 'markdown') return 'Select or drop a .md or .markdown file'
  return 'Select or drop an image, TXT, CSV, Markdown, or PDF file'
})

const kindLabel = (kind: SourceKind): string => {
  if (kind === 'pdf') return 'PDF'
  if (kind === 'image') return 'image'
  if (kind === 'csv') return 'CSV'
  if (kind === 'markdown') return 'Markdown'
  if (kind === 'text') return 'text'
  return 'unsupported'
}

const rejectionMessage = (file: File): string => {
  const kind = detectFileKind(file)
  if (kind === 'unsupported') return describeUnsupported(file)
  return `${file.name} is a ${kindLabel(kind)} file, but this mode expects ${kindLabel(effectiveKind.value ?? kind)}.`
}

const clearResult = () => {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = ''
  resultName.value = ''
}

const resetStatus = () => {
  workVersion += 1
  clearResult()
  statusMessage.value = ''
  hasError.value = false
}

const clearAll = () => {
  files.value = []
  resetStatus()
}

const defaultTargetFor = (next: Source): Target => next === 'pdf' ? 'images' : 'pdf'

const setSource = (next: Source) => {
  if (next === source.value) return
  source.value = next
  target.value = defaultTargetFor(next)
  clearAll()
}

const setTarget = (next: Target) => {
  if (next === target.value) return
  target.value = next
  clearAll()
}

const swapDirection = () => {
  if (!canSwap.value) return

  if (source.value === 'pdf') {
    const nextSource = target.value === 'images' ? 'images' : 'text'
    source.value = nextSource
    target.value = 'pdf'
  } else {
    const nextTarget = source.value === 'images' ? 'images' : 'text'
    source.value = 'pdf'
    target.value = nextTarget
  }

  clearAll()
}

const detectSource = (kind: SourceKind): Source | null => {
  if (kind === 'image') return 'images'
  if (kind === 'pdf') return 'pdf'
  if (kind === 'text') return 'text'
  if (kind === 'csv') return 'csv'
  if (kind === 'markdown') return 'markdown'
  return null
}

const handleFiles = (selected: File[]) => {
  resetStatus()
  const accepted: File[] = []
  const rejected: File[] = []
  const expected = effectiveKind.value

  for (const file of selected) {
    const kind = detectFileKind(file)
    if (kind === 'unsupported' || (expected && kind !== expected)) {
      rejected.push(file)
    } else {
      accepted.push(file)
    }
  }

  if (accepted.length && source.value === 'auto') {
    const detected = detectSource(detectFileKind(accepted[0]!))
    if (detected) {
      source.value = detected
      target.value = defaultTargetFor(detected)
    }
  }

  if (accepted.length) {
    const kind = effectiveKind.value
    const matching = kind ? accepted.filter(file => detectFileKind(file) === kind) : []
    const mismatched = accepted.filter(file => !matching.includes(file))

    if (mismatched.length) {
      rejected.push(...mismatched)
    }

    if (matching.length) {
      const multiple = source.value === 'images'
      files.value = multiple ? [...files.value, ...matching] : matching.slice(0, 1)
    }
  }

  if (rejected.length) {
    hasError.value = true
    statusMessage.value = rejected.length === 1
      ? rejectionMessage(rejected[0]!)
      : `${rejected.length} files were skipped. ${rejectionMessage(rejected[0]!)}`
  }
}

const removeFile = (index: number) => {
  files.value = files.value.filter((_, fileIndex) => fileIndex !== index)
  resetStatus()
}

const stem = (name: string): string =>
  name
    .replace(/\.[^./\\]+$/, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .trim()
    .slice(0, 100) || 'marikit'

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const errorMessage = (error: unknown): string => {
  if (isEncryptedPdfError(error) || (error instanceof Error && error.name === 'PasswordException')) {
    return 'This PDF is password protected. Unlock it first, then convert it.'
  }
  if (error instanceof Error && error.message) return error.message
  return 'Unable to convert this file. It may be damaged or unsupported.'
}

const handleConvert = async () => {
  if (!files.value.length || isWorking.value) return

  const version = ++workVersion
  clearResult()
  isWorking.value = true
  hasError.value = false

  try {
    let blob: Blob
    let name: string

    if (source.value === 'pdf') {
      const file = files.value[0]!
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (version !== workVersion) return

      if (target.value === 'images') {
        statusMessage.value = 'Rendering PDF pages...'
        const images = await pdfToImages(bytes, { format: outputFormat.value, scale: scale.value })
        if (version !== workVersion) return
        const extension = outputFormat.value === 'jpeg' ? 'jpg' : 'png'
        const mime = outputFormat.value === 'jpeg' ? 'image/jpeg' : 'image/png'
        const base = stem(file.name)

        if (images.length === 1) {
          blob = new Blob([toBlobPart(images[0]!.data)], { type: mime })
          name = `${base}-page-1.${extension}`
        } else {
          blob = createZip(images.map(image => ({
            name: `${base}-page-${image.page}.${extension}`,
            data: image.data
          })))
          name = `${base}-images.zip`
        }
      } else {
        statusMessage.value = 'Extracting text from PDF...'
        const text = await pdfToText(bytes)
        if (version !== workVersion) return
        if (!text.trim()) {
          throw new Error('No selectable text was found. This PDF is probably a scan and needs OCR, which this tool does not do.')
        }
        blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
        name = `${stem(file.name)}.txt`
      }
    } else {
      const first = files.value[0]!

      if (source.value === 'images') {
        statusMessage.value = 'Converting images to PDF...'
        const bytes = await imagesToPdf(files.value, (done, total) => {
          if (version === workVersion) statusMessage.value = `Converting image ${done} of ${total}...`
        })
        if (version !== workVersion) return
        blob = new Blob([toBlobPart(bytes)], { type: 'application/pdf' })
      } else {
        statusMessage.value = 'Reading file...'
        const text = await first.text()
        if (version !== workVersion) return
        statusMessage.value = 'Building PDF...'
        const bytes = source.value === 'text'
          ? await textToPdf(text)
          : source.value === 'csv'
            ? await csvToPdf(text)
            : await markdownToPdf(text)
        if (version !== workVersion) return
        blob = new Blob([toBlobPart(bytes)], { type: 'application/pdf' })
      }

      name = getPdfFileName(first.name, 'converted')
    }

    if (version !== workVersion) return
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = name
    statusMessage.value = `Conversion ready. Result size: ${formatFileSize(blob.size)}.`
    hasError.value = false
  } catch (error) {
    if (version !== workVersion) return
    clearResult()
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
  clearResult()
})
</script>
