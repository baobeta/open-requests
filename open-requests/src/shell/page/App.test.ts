import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import App from './App.vue'

test('says what the page is for', () => {
  expect(mount(App).get('main h1').text()).toBe('Open requests')
})
