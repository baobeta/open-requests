import type { Project } from '@open-requests/core/list'

export const demoToday = new Date('2026-11-20T09:00:00Z')

export const demoProjects: Project[] = [
  { name: 'Biogas G', otherNames: ['Biogasanlage G'] },
  { name: 'Heat Pump H', otherNames: ['Warmtepomp H'] },
  { name: 'Hydrogen F', otherNames: ['Hidrógeno F'] },
  { name: 'Solar A', otherNames: [] },
  { name: 'Solar D', otherNames: ['Solarpark D'] },
  { name: 'Storage C', otherNames: [] },
  { name: 'Wind B', otherNames: [] },
  { name: 'Wind E', otherNames: ['Parc éolien E', 'Farma wiatrowa E'] },
]
