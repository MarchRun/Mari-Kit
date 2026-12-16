<template>
  <ToolPageLayout
    title="Text Analyzer"
    description="Check your word count, explore repeated words and sentence length, and keep your draft within a character limit."
    category="Text"
  >
    <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div class="min-w-0 space-y-6">
        <div>
          <label for="word-count-text" class="mb-2 block text-sm font-medium text-neutral-200">Text</label>
          <textarea
            id="word-count-text"
            v-model="text"
            rows="16"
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
        <p role="status" aria-live="polite" class="min-h-6 text-sm text-neutral-200">{{ status }}</p>
      </div>
      <div class="min-w-0 space-y-10 border-t border-neutral-700 pt-8 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
        <section aria-labelledby="word-count-summary">
        <h2 id="word-count-summary" class="mb-4 text-lg font-medium">Summary</h2>
        <dl class="divide-y divide-neutral-700 tabular-nums">
          <div v-for="item in summary" :key="item.label" class="flex items-baseline justify-between gap-4 py-3">
            <dt class="text-sm text-neutral-300">{{ item.label }}</dt>
            <dd class="shrink-0 text-lg font-medium">{{ item.value }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-sm text-neutral-300">Reading time assumes 200 words per minute.</p>
        </section>

        <section aria-labelledby="readability-heading">
          <h2 id="readability-heading" class="mb-4 text-lg font-medium">Readability</h2>
          <dl class="divide-y divide-neutral-700 tabular-nums">
            <div class="flex items-baseline justify-between gap-4 py-3">
              <dt class="text-sm text-neutral-300">Words per sentence</dt>
              <dd class="text-lg font-medium">{{ counts.wordsPerSentence.toFixed(1) }}</dd>
            </div>
            <div class="flex items-baseline justify-between gap-4 py-3">
              <dt class="text-sm text-neutral-300">Letters / numbers per word</dt>
              <dd class="text-lg font-medium">{{ counts.lettersPerWord.toFixed(1) }}</dd>
            </div>
          </dl>
          <p class="mt-3 text-sm text-neutral-300">These are approximate descriptive statistics, not reading grades. Languages without spaces are not reliably segmented.</p>
        </section>

        <section aria-labelledby="frequency-heading">
          <h2 id="frequency-heading" class="mb-2 text-lg font-medium">Frequency</h2>
          <p id="frequency-help" class="mb-4 text-sm text-neutral-300">Top 10 words, ignoring case. Common words and numbers are included. Percentages use all matched words.</p>
          <table v-if="counts.frequency.length" class="w-full table-fixed text-left text-sm tabular-nums" aria-describedby="frequency-help">
            <caption class="sr-only">Most frequent words</caption>
            <thead class="border-b border-neutral-700 text-neutral-300">
              <tr>
                <th scope="col" class="w-1/2 py-3 pr-3 font-medium">Word</th>
                <th scope="col" class="py-3 text-right font-medium">Count</th>
                <th scope="col" class="py-3 pl-3 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-neutral-700">
              <tr v-for="entry in counts.frequency" :key="entry.word">
                <th scope="row" class="break-words py-3 pr-3 font-normal">{{ entry.word }}</th>
                <td class="py-3 text-right">{{ entry.count.toLocaleString() }}</td>
                <td class="py-3 pl-3 text-right">{{ entry.percentage.toFixed(1) }}%</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="text-sm text-neutral-300">Type or paste text to see which words appear most often.</p>
        </section>

        <section aria-labelledby="limits-heading" class="space-y-6">
          <h2 id="limits-heading" class="text-lg font-medium">Limits</h2>
        <div>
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
            :aria-invalid="targetState.invalid"
            class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white placeholder:text-neutral-400 focus:border-white focus:outline-none"
          />
          <p id="word-target-status" class="mt-2 text-sm" :class="targetState.invalid ? 'text-red-300' : 'text-neutral-200'">{{ targetState.message }}</p>
        </div>
          <div>
            <label for="character-maximum" class="mb-2 block text-sm font-medium text-neutral-200">Character maximum (optional)</label>
            <input
              id="character-maximum"
              v-model="characterMaximum"
              type="number"
              min="1"
              max="1000000"
              step="1"
              placeholder="e.g. 3,000"
              aria-describedby="character-maximum-status character-count-help"
              :aria-invalid="maximumState.invalid"
              class="min-h-12 w-full rounded-xl border border-neutral-600 bg-neutral-950 px-4 py-3 text-white placeholder:text-neutral-400 focus:border-white focus:outline-none"
            >
            <p id="character-maximum-status" class="mt-2 text-sm" :class="maximumState.invalid ? 'text-red-300' : 'text-neutral-200'">{{ maximumState.message }}</p>
            <p id="character-count-help" class="mt-2 text-sm text-neutral-300">Includes whitespace. Characters are Unicode code points; combined emoji may count as more than one. Platform-specific limits may differ.</p>
          </div>
        </section>
        <p class="text-sm text-neutral-300">Words are letter or number groups; hyphenated words and contractions count as one. Paragraphs are separated by blank lines. Sentence counts are approximate.</p>
      </div>
    </div>
  </ToolPageLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Copy } from 'lucide-vue-next'
import { analyzeText, textBudget } from '~/utils/textAnalyzer'

definePageMeta({ alias: ['/text/word-count'] })

const text = ref('')
const target = ref<number | string>('')
const characterMaximum = ref<number | string>('')
const status = ref('')
const counts = computed(() => analyzeText(text.value))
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
const targetState = computed(() => textBudget(target.value, counts.value.words, 'target'))
const maximumState = computed(() => textBudget(characterMaximum.value, counts.value.characters, 'maximum'))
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
async function clearText() {
  text.value = ''
  await nextTick()
  status.value = 'Text cleared.'
}
</script>
