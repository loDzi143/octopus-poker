export type AssistantAnswer = {
  section: string
  text: string
}

const SECTION_RE = /^\d+\.\s+(.+?)\s*$/
const ANSWER_RE = /^\d+\)\s+(.+?)\s*$/

/** Splits answers.txt into sections and the reply lines inside each one. */
export function parseAnswers(raw: string): AssistantAnswer[] {
  const answers: AssistantAnswer[] = []
  let section = ''
  for (const line of raw.split(/\r?\n/)) {
    const sectionMatch = line.match(SECTION_RE)
    if (sectionMatch) {
      section = sectionMatch[1]
      continue
    }
    const answerMatch = line.match(ANSWER_RE)
    if (answerMatch && section) answers.push({ section, text: answerMatch[1] })
  }
  return answers
}

function randomIndex(length: number, random: () => number) {
  return Math.floor(random() * length)
}

/**
 * Picks a section at random, then a reply from that section.
 * Assistant lines already stored in the chat are skipped until every reply
 * has been used once; after that the full pool is available again.
 */
export function pickAnswer(history: string[], pool: AssistantAnswer[], random: () => number = Math.random): string {
  if (pool.length === 0) return 'Пока не готов комментировать, но подготовлюсь после сброса лимитов.'

  const known = new Set(pool.map((answer) => answer.text))
  let used = new Set<string>()
  for (const text of history) {
    if (!known.has(text) || used.has(text)) continue
    used.add(text)
    if (used.size === known.size) used = new Set()
  }

  const available = pool.filter((answer) => !used.has(answer.text))
  const source = available.length > 0 ? available : pool
  const sections = [...new Set(source.map((answer) => answer.section))]
  const section = sections[randomIndex(sections.length, random)]
  const inSection = source.filter((answer) => answer.section === section)
  return inSection[randomIndex(inSection.length, random)].text
}
