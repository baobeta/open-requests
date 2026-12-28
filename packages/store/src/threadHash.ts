import { createHash } from 'node:crypto'
import type { Thread } from '@open-requests/core/mail'
import { listHashedText } from '@open-requests/core/threadChecks'

export const hashThread = (thread: Thread): string => createHash('sha256').update(listHashedText(thread)).digest('hex')
