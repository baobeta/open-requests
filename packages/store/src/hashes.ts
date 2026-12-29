import { createHash, timingSafeEqual } from 'node:crypto'
import type { Thread } from '@open-requests/core/mail'
import { listHashedText } from '@open-requests/core/threadChecks'

const hashText = (text: string): string => createHash('sha256').update(text).digest('hex')

export const hashThread = (thread: Thread): string => hashText(listHashedText(thread))

export const hashQuestion = (questionId: string): string => hashText(questionId)

export const hashSecret = (secret: string): string => hashText(secret)

export const isSameSecret = (first: string, second: string): boolean =>
  first !== '' && timingSafeEqual(Buffer.from(hashText(first)), Buffer.from(hashText(second)))
