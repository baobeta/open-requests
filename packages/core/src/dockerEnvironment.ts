import type { Environment } from './secretFiles.ts'

const NEEDED_BY_DOCKER =
  /^(?:PATH|HOME|USER|TMPDIR|SSH_AUTH_SOCK|XDG_\w+|HTTPS?_PROXY|NO_PROXY|DOCKER_\w+|BUILDX_\w+)$/i

export const chooseEnvironmentOfDocker = (
  environment: Environment,
  added: Record<string, string> = {},
): Record<string, string> => ({
  ...Object.fromEntries(
    Object.entries(environment).flatMap(([name, value]) =>
      value !== undefined && NEEDED_BY_DOCKER.test(name) ? [[name, value]] : [],
    ),
  ),
  ...added,
})
