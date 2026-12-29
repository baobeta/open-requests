import { rm } from 'node:fs/promises'
import { TRIAL_IS_GONE, VERSION_OF_THE_TRIAL } from '@open-requests/core/trial'
import { runDocker } from './docker.ts'
import { runCommand } from './runCommand.ts'
import { composeTrial, FOLDER_OF_SECRETS } from './trialParts.ts'

const IMAGES = ['server', 'worker', 'invented-google'].map((name) => `open-requests-${name}:${VERSION_OF_THE_TRIAL}`)

const removeImages = async (): Promise<void> => {
  for (const image of IMAGES) await runDocker(['image', 'rm', image])
}

await runCommand({
  run: async () => {
    const removed = await composeTrial(['down', '--volumes', '--remove-orphans'], { shows: 'everything' })
    if (removed.exitCode !== 0) return removed.exitCode
    await removeImages()
    await rm(FOLDER_OF_SECRETS, { recursive: true, force: true })
    console.log(TRIAL_IS_GONE)
    return 0
  },
})
