import { useMemo, useState } from 'react'
import { describeVerdict, GROUPS, lowerBound, resultsAsText, summarise, WORTH_IT_TEXT } from './domain/results'
import type { Study } from './domain/types'

const percent = (part: number, whole: number) => (whole === 0 ? '' : `${Math.round((part / whole) * 100)}%`)

export function ResultsView({ study, onSetUp }: { study: Study; onSetUp: () => void }) {
  const results = useMemo(() => summarise(study), [study])
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const { overview: o, measures, worthIt } = results
  const text = resultsAsText(results)

  const rows: [string, string, string, string][] = [
    ['Late first replies', `${o.lateFirst} of ${o.judgedFirst}`, percent(o.lateFirst, o.judgedFirst), 'Of the first replies that could be judged'],
    ['Late full answers', `${o.lateFull} of ${o.judgedFull}`, percent(o.lateFull, o.judgedFull), `${o.noDate} more had no date to judge`],
    ['Late and caused harm', `${o.lateHarmful} of ${o.total}`, percent(o.lateHarmful, o.total), `A missed deadline, extra cost or complaint. ${o.lateNotKnown} more are not known`],
    ['Asked to fix something already sent', `${o.incompleteFiles} of ${o.total}`, percent(o.incompleteFiles, o.total), `${o.incompleteHarmful} caused harm. This is a different problem from slow replies`],
  ]

  // Seeing the numbers first would make it easy to pick a limit that suits them.
  if (worthIt === 'no-limit') {
    return (
      <section className="empty">
        <h2>Agree the stop limit first</h2>
        <p>Results stay hidden until Set up says how few harmful late answers would mean “stop”. Choosing it now keeps the numbers from influencing it.</p>
        <button type="button" className="primary" onClick={onSetUp}>Go to Set up</button>
      </section>
    )
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <div className="results">
      <section>
        <h2>Is it worth working on?</h2>
        <p className={`answer ${worthIt}`}>{WORTH_IT_TEXT[worthIt]}</p>
        {o.unfinished > 0 && <p>{o.unfinished} of {o.total} requests still need something. Requests shows what.</p>}
        {(o.noDate > 0 || o.lateNotKnown > 0) && (
          <p>Harm may be undercounted: {o.noDate} full answers had no date to judge, and the effect of {o.lateNotKnown} late requests is not known.</p>
        )}
      </section>

      <section className="panel">
        <h2>What was late</h2>
        <table>
          <tbody>
            {rows.map(([label, number, share, note]) => (
              <tr key={label}><th scope="row">{label}</th><td className="number">{number}</td><td className="number">{share}</td><td>{note}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Why it was late</h2>
        <p>Read the first two columns first, because they count the cases that did damage.</p>
        <div className="scroll">
          <table className="matrix">
            <thead>
              <tr><th scope="col">Cause</th>{measures.map((m) => <th key={m.label} scope="col">{m.label}</th>)}<th scope="col">If this is the main cause</th></tr>
            </thead>
            <tbody>
              {GROUPS.map((group) => (
                <tr key={group.id}>
                  <th scope="row">{group.label}</th>
                  {measures.map((m) => <td key={m.label} className="number">{m.possible.includes(group.id) ? m.counts[group.id] : 'n/a'}</td>)}
                  <td>{group.decision}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">Result</th>{measures.map((m) => <td key={m.label} className={`verdict ${m.verdict.kind}`}>{describeVerdict(m.verdict)}</td>)}<td /></tr>
              <tr>
                <th scope="row">Lowest likely share of the largest cause</th>
                {measures.map((m) => <td key={m.label} className="number">{m.cases === 0 ? '' : `${Math.round(lowerBound(Math.max(...Object.values(m.counts)), m.cases) * 100)}%`}</td>)}
                <td>Must be above 50%, for example 15 of 20 cases or 38 of 60</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p>These numbers describe one person. Interviews must show whether other firms are the same.</p>
      </section>

      <section className="panel">
        <h2>Counts to share</h2>
        <p>This text holds counts only: no request titles, projects or proof.</p>
        <pre tabIndex={0}>{text}</pre>
        <button type="button" className="primary" onClick={copy}>Copy counts</button>
        <span role="status" className="copied">{copied === 'yes' ? 'Counts copied' : copied === 'failed' ? 'The browser blocked copying. Select the text above instead.' : ''}</span>
      </section>
    </div>
  )
}
