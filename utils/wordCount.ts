export const tokenizeWords = (text: string): string[] =>
  text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? []

export function countText(text: string) {
  const words = tokenizeWords(text)
  return {
    words: words.length,
    characters: Array.from(text).length,
    charactersWithoutSpaces: Array.from(text.replace(/\s/gu, '')).length,
    sentences: text.split(/[.!?。！？]+/u).filter(part => /[\p{L}\p{N}]/u.test(part)).length,
    paragraphs: text.split(/\n\s*\n/u).filter(part => part.trim()).length,
    readingSeconds: Math.ceil(words.length / 200 * 60)
  }
}
