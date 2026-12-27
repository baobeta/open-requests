import type { SavedChoices } from '../../core/pageState.ts'

const MARKS_KEY = 'open-requests.marks'
const PROJECT_KEY = 'open-requests.project'

export const loadChoices = (): SavedChoices => {
  try {
    return { marks: localStorage.getItem(MARKS_KEY), project: localStorage.getItem(PROJECT_KEY) }
  } catch {
    return { marks: null, project: null }
  }
}

export const saveChoices = (marks: string, project: string | null): boolean => {
  try {
    localStorage.setItem(MARKS_KEY, marks)
    if (project === null) localStorage.removeItem(PROJECT_KEY)
    else localStorage.setItem(PROJECT_KEY, project)
    return true
  } catch {
    return false
  }
}

export const watchMarksInOtherTabs = (onChange: (marks: string | null) => void): (() => void) => {
  const listen = ({ key, newValue }: StorageEvent) => {
    if (key === MARKS_KEY || key === null) onChange(newValue)
  }
  window.addEventListener('storage', listen)
  return () => window.removeEventListener('storage', listen)
}
