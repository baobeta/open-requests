import type { PersonRole, Role } from '@open-requests/core/roles'

const giveRole = (role: Role, ...addresses: string[]): PersonRole[] => addresses.map((address) => ({ address, role }))

export const projectRoles: PersonRole[] = [
  ...giveRole(
    'client',
    'anna@client-a.example',
    'paul@client-b.example',
    'lena@client-d.example',
    'luc@client-e.example',
    'carmen@client-f.example',
    'sanne@client-h.example',
  ),
  ...giveRole('bank', 'nora@bank.example'),
  ...giveRole('authority', 'permits@authority.example', 'roads@town-hall.example', 'piotr@town-hall.example'),
  ...giveRole('grid company', 'connections@grid.example'),
  ...giveRole('notary', 'clara@notary.example'),
  ...giveRole('supplier', 'viktor@supplier.example', 'service@filter-works.example', 'dates@crane-company.example'),
  ...giveRole(
    'outside partner',
    'joris@pipe-planning.example',
    'bram@drilling.example',
    'diego@plant-layout.example',
    'ivo@yield-study.example',
    'ines@power-planning.example',
    'olaf@acoustics.example',
    'eva@structure.example',
  ),
  ...giveRole('neighbour', 'greta@farm.example'),
]
