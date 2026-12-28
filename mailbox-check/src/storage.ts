import { today } from './domain/dates'
import { newStudy, parseAndValidateStudy, serialiseStudy } from './domain/study'
import type { Study } from './domain/types'

export const STORAGE_KEY = 'mailbox-check'

export interface Loaded {
  study: Study
  problem: string | null
}

export function loadStudy(): Loaded {
  const fresh = newStudy(today())
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === null) return { study: fresh, problem: null }
    try {
      return { study: parseAndValidateStudy(saved), problem: null }
    } catch {
      localStorage.setItem(`${STORAGE_KEY}:unreadable`, saved)
      return { study: fresh, problem: 'Your saved work could not be read, so this is an empty check. A copy of the old data is still in this browser. Open your last saved file to go on.' }
    }
  } catch {
    return { study: fresh, problem: null }
  }
}

function readableStudyOrNull(content: string): Study | null {
  try {
    return parseAndValidateStudy(content)
  } catch {
    return null
  }
}

export function listenForOtherTabSaves(callback: (study: Study) => void): () => void {
  const listen = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || event.newValue === null) return
    const studyFromOtherTab = readableStudyOrNull(event.newValue)
    if (studyFromOtherTab !== null) callback(studyFromOtherTab)
  }
  window.addEventListener('storage', listen)
  return () => window.removeEventListener('storage', listen)
}

export const isUntouched = (study: Study): boolean => serialiseStudy(study) === serialiseStudy(newStudy(study.settings.checkDate))

export function saveStudy(study: Study): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, serialiseStudy(study))
    return true
  } catch {
    return false
  }
}

export function downloadStudy(study: Study): void {
  const url = URL.createObjectURL(new Blob([serialiseStudy(study)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${today()}.mailbox-check.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
