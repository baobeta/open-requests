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

const saveText = (key: string, text: string | null): boolean => {
  try {
    if (text === null) localStorage.removeItem(key)
    else localStorage.setItem(key, text)
    return true
  } catch {
    return false
  }
}

export const saveMarks = (marks: string): boolean => saveText(MARKS_KEY, marks)

export const saveProject = (project: string | null): boolean => saveText(PROJECT_KEY, project)

export const watchMarksInOtherTabs = (onChange: (marks: string | null) => void): (() => void) => {
  const listen = ({ key, newValue }: StorageEvent) => {
    if (key === MARKS_KEY || key === null) onChange(newValue)
  }
  window.addEventListener('storage', listen)
  return () => window.removeEventListener('storage', listen)
}
