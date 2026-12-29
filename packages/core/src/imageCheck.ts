export const NAMES_OF_IMAGES = ['server', 'worker'] as const

export type NameOfImage = (typeof NAMES_OF_IMAGES)[number]

export type RefusalOfProgram = { program: string; exitCode: number; text: string }

export type LookAtImage = {
  name: NameOfImage
  userId: string
  changedItsOwnFiles: boolean
  files: string[]
  foundSecrets: string[]
  foundKnownText: boolean
  refusals: RefusalOfProgram[]
}

const USER_WITH_EVERY_RIGHT = '0'
const MOST_NAMED_FILES = 5
const FILE_OF_THE_PAGE = 'app/apps/web/dist/index.html'
const REASON_TO_REFUSE = 'DATABASE_URL'
const EXIT_CODE_OF_A_REFUSAL = 1

const FILES_THAT_MUST_STAY_OUT = [
  /(?:^|\/)\.env(?:\.|$)/,
  /^app\/(?:\.git|data|drafts|docs)\//,
  /^app\/(?:apps|packages)\/(?!.*node_modules).*(?:\/(?:fake|signInTrial|trial|test[A-Z])[^/]*|\.test\.ts)$/,
  /\/node_modules\/(?:vite-plus|typescript|vitest)\/package\.json$/,
]

const isUnwanted = (file: string): boolean => FILES_THAT_MUST_STAY_OUT.some((pattern) => pattern.test(file))

const describeUnwantedFiles = (files: string[]): string | null => {
  const unwanted = files.filter(isUnwanted)
  return unwanted.length === 0
    ? null
    : `${unwanted.length} files must not be in it, for example ${unwanted.slice(0, MOST_NAMED_FILES).join(', ')}`
}

const describePage = ({ name, files }: LookAtImage): string | null => {
  const hasPage = files.includes(FILE_OF_THE_PAGE)
  if (name === 'server' && !hasPage) return 'the built page is missing'
  return name === 'worker' && hasPage ? 'it holds the built page, which the worker does not need' : null
}

const describeAcceptance = ({ program, exitCode, text }: RefusalOfProgram): string | null =>
  exitCode === EXIT_CODE_OF_A_REFUSAL && text.includes(REASON_TO_REFUSE)
    ? null
    : `the program ${program} did not refuse to start without ${REASON_TO_REFUSE} (it ended with ${exitCode})`

export const findProblemsOfImage = (look: LookAtImage): string[] => {
  const { name, userId, changedItsOwnFiles, files, foundSecrets, foundKnownText, refusals } = look
  const problems = [
    userId === '' || userId === USER_WITH_EVERY_RIGHT ? 'it runs as a user with every right' : null,
    changedItsOwnFiles ? 'the program can change its own files' : null,
    describeUnwantedFiles(files),
    foundSecrets.length === 0 ? null : `its layers hold the secrets of ${foundSecrets.join(', ')}`,
    foundKnownText ? null : 'the search did not find a text that is certainly there, so it proves nothing',
    describePage(look),
    ...refusals.map(describeAcceptance),
  ]
  return problems.flatMap((problem) => (problem === null ? [] : [`Image ${name}: ${problem}`]))
}

export const searchMarks = (text: string, marks: string[]): { found: string[]; rest: string } => {
  const lengthOfLongest = Math.max(...marks.map((mark) => mark.length))
  return { found: marks.filter((mark) => text.includes(mark)), rest: text.slice(-lengthOfLongest) }
}
