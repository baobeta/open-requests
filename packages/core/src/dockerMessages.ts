export type FailedDocker = { options: string[]; exitCode: number; complaints: string }

export const describeFailedDocker = ({ options, exitCode, complaints }: FailedDocker): string =>
  `docker ${options[0]} ended with ${exitCode}\n${complaints}`.trim()

export const describeStayingContainer = (container: string): string =>
  `The container could not be removed. If it exists, remove it with: docker rm --force ${container}`
