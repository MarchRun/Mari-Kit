<template>
  <ToolPageLayout
    title="Word Count"
    description="Count words and characters as you type, estimate reading time, and track a word target."
    category="Text"
  >
    <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0 space-y-6">
        <div>
          <label for="word-count-text" class="mb-2 block text-sm font-medium text-neutral-200">Text</label>
          <textarea
            id="word-count-text"
            v-model="text"
            rows="12"
            placeholder="Type or paste your text here"
            aria-describedby="word-count-help"
            class="w-full resize-y rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white caret-white placeholder:text-neutral-400 transition-colors hover:border-neutral-400 focus:border-white focus:outline-none"
          />
          <p id="word-count-help" class="mt-2 text-sm text-neutral-300">Counts update automatically. Your text stays in this browser.</p>
        </div>
        <div class="flex flex-col gap-3 sm:flex-row">
          <AppButton :disabled="!text" class="w-full sm:w-auto" @click="copyText">
            <Copy aria-hidden="true" class="h-4 w-4" />
            Copy Text
          </AppButton>
          <AppButton variant="secondary" :disabled="!text" class="w-full sm:w-auto" @click="clearText">Clear Text</AppButton>
        </div>
        <p role="status" aria-live="polite" class="text-sm text-neutral-200">{{ status }}</p>
      </div>
      <section aria-labelledby="word-count-summary" class="min-w-0 border-t border-neutral-700 pt-8 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
        <h2 id="word-count-summary" class="mb-4 text-lg font-medium">Text summary</h2>
        <dl class="divide-y divide-neutral-700 tabular-nums">
          <div v-for="item in summary" :key="item.label" class="flex items-baseline justify-between gap-4 py-3">
            <dt class="text-sm text-neutral-300">{{ item.label }}</dt>
            <dd class="shrink-0 text-lg font-medium">{{ item.value }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-sm text-neutral-300">Reading time assumes 200 words per minute.</p>
        <div class="mt-8">
          <label for="word-target" class="mb-2 block text-sm font-medium text-neutral-200">Word target (optional)</label>
          <input
            id="word-target"
            v-model="target"
            type="number"
            min="1"
            max="1000000"
            step="1"
            placeholder="e.g. 500"
            aria-describedby="word-target-status"
            class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white placeholder:text-neutral-400 focus:border-white focus:outline-none"
          />
          <p id="word-target-status" class="mt-2 text-sm text-neutral-200">{{ targetMessage }}</p>
        </div>
        <p class="mt-8 text-sm text-neutral-300">Words are letter or number groups; hyphenated words and contractions count as one. Paragraphs are separated by blank lines. Sentence counts are approximate.</p>
      </section>
    </div>
  </ToolPageLayout>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Copy } from 'lucide-vue-next'
import { countText } from '~/utils/wordCount'

const text = ref('')
const target = ref<number | string>('')
const status = ref('')
const counts = computed(() => countText(text.value))
const readingTime = computed(() => {
  const seconds = counts.value.readingSeconds
  if (!seconds) return '0 min'
  return seconds < 60 ? '< 1 min' : `${Math.ceil(seconds / 60)} min`
})
const summary = computed(() => [
  { label: 'Words', value: counts.value.words.toLocaleString() },
  { label: 'Characters', value: counts.value.characters.toLocaleString() },
  { label: 'Without whitespace', value: counts.value.charactersWithoutSpaces.toLocaleString() },
  { label: 'Sentences', value: counts.value.sentences.toLocaleString() },
  { label: 'Paragraphs', value: counts.value.paragraphs.toLocaleString() },
  { label: 'Reading time', value: readingTime.value }
])
const targetMessage = computed(() => {
  if (target.value === '') return 'Set a target to track your progress.'
  const value = Number(target.value)
  if (!Number.isInteger(value) || value < 1 || value > 1000000) return 'Enter a whole number from 1 to 1,000,000.'
  const remaining = value - counts.value.words
  return remaining > 0
    ? `${counts.value.words.toLocaleString()} / ${value.toLocaleString()} words — ${remaining.toLocaleString()} to go.`
    : `${counts.value.words.toLocaleString()} / ${value.toLocaleString()} words — target reached.`
})
watch(text, () => { status.value = '' })
async function copyText() {
  if (!text.value) return
  try {
    await navigator.clipboard.writeText(text.value)
    status.value = 'Text copied to the clipboard.'
  } catch {
    status.value = 'Unable to copy. Select the text and copy it manually.'
  }
}
function clearText() {
  text.value = ''
  status.value = 'Text cleared.'
}
</script>
