import { countText, tokenizeWords } from './wordCount'

export function analyzeText(text: string) {
  const counts = countText(text)
  const words = tokenizeWords(text.normalize('NFC'))
  const frequency = new Map<string, number>()
  let letters = 0

  for (const word of words) {
    const key = word.toLowerCase().replace(/’/g, "'").normalize('NFC')
    frequency.set(key, (frequency.get(key) ?? 0) + 1)
    letters += (word.match(/[\p{L}\p{N}]/gu) ?? []).length
  }

  return {
    ...counts,
    wordsPerSentence: counts.sentences ? counts.words / counts.sentences : 0,
    lettersPerWord: words.length ? letters / words.length : 0,
    frequency: [...frequency].sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([word, count]) => ({ word, count, percentage: count / words.length * 100 }))
  }
}

export function textBudget(value: number | string, count: number, kind: 'target' | 'maximum') {
  if (value === '') return { invalid: false, message: kind === 'target'
    ? 'Set a target to track your progress.' : 'Set a maximum to track remaining characters.' }

  const limit = Number(value)
  if (!Number.isInteger(limit) || limit < 1 || limit > 1_000_000) {
    return { invalid: true, message: 'Enter a whole number from 1 to 1,000,000.' }
  }

  const remaining = limit - count
  const progress = `${count.toLocaleString()} / ${limit.toLocaleString()}`
  if (kind === 'target') {
    return { invalid: false, message: remaining > 0
      ? `${progress} words: ${remaining.toLocaleString()} to go.`
      : `${progress} words: target reached.` }
  }

  return { invalid: false, message: remaining > 0
    ? `${progress} characters: ${remaining.toLocaleString()} remaining.`
    : remaining === 0
      ? `${progress} characters: limit reached.`
      : `${progress} characters: ${Math.abs(remaining).toLocaleString()} over the limit.` }
}
