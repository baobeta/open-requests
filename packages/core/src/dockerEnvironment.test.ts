import { expect, test } from 'vite-plus/test'
import { chooseEnvironmentOfDocker } from './dockerEnvironment.ts'

test('Docker gets only what it needs, and never a secret of the person who starts it', () => {
  const environment = {
    PATH: '/bin',
    HOME: '/home/mia',
    DOCKER_HOST: 'unix:///docker.sock',
    ANTHROPIC_API_KEY: 'some-secret',
    TOKEN_KEY: 'some-secret',
    DATABASE_URL: 'some-secret',
    COMPOSE_FILE: '/other/compose.yaml',
    TMPDIR: undefined,
  }
  expect(chooseEnvironmentOfDocker(environment, { HTTPS_PORT: '8443' })).toEqual({
    PATH: '/bin',
    HOME: '/home/mia',
    DOCKER_HOST: 'unix:///docker.sock',
    HTTPS_PORT: '8443',
  })
})
