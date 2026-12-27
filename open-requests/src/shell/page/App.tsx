import { useCallback, useEffect, useState } from 'react'
import type { PageList } from '../../core/pageList.ts'
import { loadList } from './loadList.ts'
import { OpenQuestions } from './OpenQuestions.tsx'

type Loading = { step: 'loading' } | { step: 'failed' } | { step: 'ready'; list: PageList }

export const App = () => {
  const [loading, setLoading] = useState<Loading>({ step: 'loading' })

  const load = useCallback(async () => {
    setLoading({ step: 'loading' })
    const list = await loadList()
    setLoading(list ? { step: 'ready', list } : { step: 'failed' })
  }, [])

  useEffect(() => void load(), [load])

  if (loading.step === 'ready') return <OpenQuestions list={loading.list} />
  return (
    <main className="message">
      {loading.step === 'loading' ? (
        <h1 role="status">Checking the emails</h1>
      ) : (
        <div role="alert">
          <h1>The list did not load</h1>
          <p>
            Make sure that <kbd>npm start</kbd> is still running in the terminal, then try again.
          </p>
          <button type="button" className="main-action" onClick={load}>
            Try again
          </button>
        </div>
      )}
    </main>
  )
}
