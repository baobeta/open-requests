import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { onTimeRequest } from './domain/fixtures'
import { newStudy, serialiseStudy } from './domain/study'
import { STORAGE_KEY } from './storage'

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const store = (over = {}) => localStorage.setItem(STORAGE_KEY, serialiseStudy({ ...newStudy('2026-12-26'), ...over }))
const setDate = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

test('asks for causes only when something was late', async () => {
  store()
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Requests' }))
  await user.click(screen.getByRole('button', { name: 'Add request' }))
  setDate('Arrived', '2026-10-05')
  setDate('First reply', '2026-10-06')
  setDate('Needed or promised by', '2026-10-16')
  setDate('Full answer', '2026-10-15')
  expect(screen.queryByRole('group', { name: /Why was/ })).toBeNull()

  setDate('First reply', '2026-10-09')
  const why = screen.getByRole('group', { name: 'Why was the first reply late?' })
  expect(within(why).getAllByRole('radio')).toHaveLength(4)
  expect(within(why).queryByRole('radio', { name: /Input missing/ })).toBeNull()

  setDate('Full answer', '2026-10-20')
  expect(within(screen.getByRole('group', { name: 'Why was the full answer late?' })).getAllByRole('radio')).toHaveLength(7)
})

test('keeps the work after the page is closed', async () => {
  store()
  const user = userEvent.setup()
  const { unmount } = render(<App />)
  await user.click(screen.getByRole('button', { name: 'Requests' }))
  await user.click(screen.getByRole('button', { name: 'Add request' }))
  await user.type(screen.getByLabelText('Request, without names'), 'Grid cost')
  unmount()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Requests' }))
  expect(screen.getByRole('button', { name: /Grid cost/ })).toBeTruthy()
})

test('shows counts on the results page', async () => {
  store({ settings: { ...newStudy('2026-12-26').settings, stopShare: 0.1 }, requests: [onTimeRequest({ fullAnswer: '2026-11-18', fullAnswerCause: 'E', proof: 'x', consequence: 'Complaint' })] })
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Results' }))
  expect(screen.getByRole('row', { name: /^Late full answers 1 of 1/ })).toBeTruthy()
  expect(screen.getAllByText('Too few cases: 1 of 20').length).toBeGreaterThan(0)
  expect(within(screen.getByRole('row', { name: /^No time/ })).getAllByRole('cell').slice(0, 4).map((c) => c.textContent)).toEqual(['1', '0', '1', '0'])
  expect(within(screen.getByRole('row', { name: /^Partly answered/ })).getAllByRole('cell').slice(0, 4).map((c) => c.textContent)).toEqual(['0', 'n/a', '0', 'n/a'])
})

test('hides every number until the stop limit is agreed', async () => {
  store({ requests: [onTimeRequest()] })
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Results' }))
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByText(/Mailbox check: counts only/)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Go to Set up' }))
  await user.type(screen.getByLabelText(/^Stop if fewer than/), '5')
  await user.click(screen.getByRole('button', { name: 'Results' }))
  expect(screen.getAllByRole('table').length).toBeGreaterThan(0)
})

test('keeps a copy of saved work it cannot read', () => {
  localStorage.setItem(STORAGE_KEY, 'damaged')
  render(<App />)
  expect(screen.getByRole('alert').textContent).toContain('could not be read')
  expect(localStorage.getItem(`${STORAGE_KEY}:unreadable`)).toBe('damaged')
})

test('says so when the browser cannot save', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  render(<App />)
  expect(screen.getByRole('alert').textContent).toContain('not being saved')
})

test('takes over changes made in another tab', () => {
  store()
  render(<App />)
  const other = serialiseStudy({ ...newStudy('2026-12-26'), requests: [onTimeRequest({ title: 'From the other tab' })] })
  localStorage.setItem(STORAGE_KEY, other)
  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY, newValue: other }))
  fireEvent.click(screen.getByRole('button', { name: 'Requests' }))
  expect(screen.getByRole('button', { name: /From the other tab/ })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEY)).toBe(other)
})

test('does not write an older change from another tab back over a newer one', () => {
  store()
  render(<App />)
  const saved = (title: string) => serialiseStudy({ ...newStudy('2026-12-26'), requests: [onTimeRequest({ title })] })
  localStorage.setItem(STORAGE_KEY, saved('newer'))
  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY, newValue: saved('older') }))
  expect(localStorage.getItem(STORAGE_KEY)).toBe(saved('newer'))
})

test('warns before closing only when work is not being saved', () => {
  store()
  const close = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
  const { unmount } = render(<App />)
  expect(close()).toBe(false)
  unmount()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  render(<App />)
  expect(close()).toBe(true)
})

test('asks before a file replaces settings, even without requests', async () => {
  store({ settings: { ...newStudy('2026-12-26').settings, holidays: ['2026-10-26'] } })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const { container } = render(<App />)
  const file = new File([serialiseStudy(newStudy('2026-12-01'))], 'a.json')
  await userEvent.setup().upload(container.querySelector<HTMLInputElement>('input[type=file]')!, file)
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce())
  expect(confirm.mock.calls[0]![0]).toContain('settings')
  expect(screen.getByText('26 Oct 2026')).toBeTruthy()
})

test('says that changing a limit judges existing requests again', async () => {
  store({ requests: [onTimeRequest()] })
  render(<App />)
  await userEvent.setup().click(screen.getByRole('button', { name: 'Set up' }))
  expect(screen.getAllByText(/judges your 1 request again/)).toHaveLength(2)
})
