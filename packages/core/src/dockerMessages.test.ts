import { expect, test } from 'vite-plus/test'
import { describeFailedDocker, describeStayingContainer } from './dockerMessages.ts'

test('a problem of Docker names the command without its settings, which can hold a secret', () => {
  const failed = { options: ['run', '--env', 'some-secret'], exitCode: 125, complaints: 'No space left on device' }
  expect(describeFailedDocker(failed)).toBe('docker run ended with 125\nNo space left on device')
  expect(describeFailedDocker({ ...failed, complaints: '' })).toBe('docker run ended with 125')
})

test('a container that stays is named together with the command that removes it', () => {
  expect(describeStayingContainer('some-container')).toContain('docker rm --force some-container')
})
