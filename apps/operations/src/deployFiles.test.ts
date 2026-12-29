import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vite-plus/test'
import { REPOSITORY } from './folders.ts'

const START_OF_A_SERVICE = /^ {2}(?=[\w-]+:$)/m
const PROGRAMS_OF_THE_TOOL = ['server', 'worker']

const readDeployed = (name: string): string => readFileSync(join(REPOSITORY, 'deploy', name), 'utf8')

const compose = readDeployed('compose.yaml')
const partOf = (name: string): string => new RegExp(`^${name}:\\n((?: .*\\n|\\n)*)`, 'm').exec(compose)?.[1] ?? ''
const services = Object.fromEntries(
  partOf('services')
    .split(START_OF_A_SERVICE)
    .filter((text) => text !== '')
    .map((text) => [text.slice(0, text.indexOf(':')), text]),
)
const readSetting = (service: string, name: string): string | undefined =>
  new RegExp(`^\\s+${name}: (.+)$`, 'm').exec(services[service] ?? '')?.[1]

const listServicesWith = (words: string): string[] =>
  Object.entries(services).flatMap(([name, text]) => (text.includes(words) ? [name] : []))

test('the page believes only Caddy about the address of a visitor, and Caddy always has that address', () => {
  const trusted = readSetting('server', 'TRUSTED_PROXY')
  expect(trusted).toMatch(/^\$\{FRONT_NETWORK:-\d+\.\d+\.\d+\}\.\d+$/)
  expect(services.proxy).toContain(`front: { ipv4_address: '${trusted}' }`)
})

test('no other container can get the address of Caddy', () => {
  const [, network, lastNumber] = /^(.*)\.(\d+)$/.exec(readSetting('server', 'TRUSTED_PROXY') ?? '') ?? []
  expect(partOf('networks')).toContain(`subnet: '${network}.0/24', ip_range: '${network}.128/25'`)
  expect(Number(lastNumber)).toBeLessThan(128)
})

test('Caddy writes neither the code of a sign-in nor a cookie nor the address of a visitor into its log', () => {
  const log = readDeployed('Caddyfile')
  for (const field of ['uri', 'headers', 'remote_ip', 'remote_port', 'client_ip'])
    expect(log).toMatch(new RegExp(`^\\s+request>${field} delete$`, 'm'))
})

test('only Caddy can be reached from outside, and the database has no way out', () => {
  expect(Object.keys(services)).toEqual(
    expect.arrayContaining(['certificate', 'database', 'migrate', 'rights', ...PROGRAMS_OF_THE_TOOL, 'proxy']),
  )
  expect(listServicesWith('ports:')).toEqual(['proxy'])
  expect(listServicesWith('network_mode: host')).toEqual([])
  expect(services.database).toContain('networks: [data]')
  expect(partOf('networks')).toMatch(/^ {2}data:\n {4}internal: true$/m)
})

test('the database takes only encrypted connections from other containers, and always asks for the password', () => {
  expect(services.database).toContain('hba_file=/etc/postgresql/pg_hba.conf')
  expect(services.database).toContain('./pg_hba.conf:/etc/postgresql/pg_hba.conf:ro')
  const rules = readDeployed('pg_hba.conf').trim().split('\n')
  expect(rules).toEqual(['local all all trust', 'hostssl all all all scram-sha-256'])
})

test('the page and the worker do not know the password of the user who may do everything', () => {
  for (const program of PROGRAMS_OF_THE_TOOL)
    expect(services[program]).toContain('secrets: [program-database-url, google-client-secret, token-key]')
  expect(compose).toContain('  DATABASE_URL_FILE: /run/secrets/program-database-url')
})

test('the page and the worker connect as a user who cannot make users or tables', () => {
  const rights = readDeployed('giveRights.sh')
  expect(rights).toContain('NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS')
  expect(rights.match(/^GRANT .*$/gm)).toEqual([
    'GRANT USAGE ON SCHEMA public, drizzle TO open_requests_program;',
    'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO open_requests_program;',
    'GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO open_requests_program;',
  ])
  for (const program of PROGRAMS_OF_THE_TOOL)
    expect(services[program]).toContain('rights: { condition: service_completed_successfully }')
})
