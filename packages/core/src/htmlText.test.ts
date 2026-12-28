import { expect, test } from 'vite-plus/test'
import { readHtml } from './htmlText.ts'

test('keeps the lines of paragraphs, breaks and lists', () => {
  const html =
    '<html><body><p>Hello Mia,</p><p>When is\r\n the <b>visit</b>?<br>Thanks</p><ul><li>One</li><li>Two</li></ul></body></html>'
  expect(readHtml(html)).toBe('Hello Mia,\n\nWhen is the visit?\nThanks\n\nOne\n\nTwo')
})

test('leaves out styles, scripts, comments, the title and quoted emails', () => {
  const html =
    '<head><title>Mail</title><style>p > a { color: red }</style></head><!--[if mso]><p>Old</p><![endif]--><script>if (a<b) go()</script><p>Text</p><blockquote>Earlier <blockquote>First</blockquote> email</blockquote><p>End</p>'
  expect(readHtml(html)).toBe('Text\n\nEnd')
})

test('writes special characters as people read them', () => {
  expect(
    readHtml(
      'Fish &amp; chips&nbsp;&lt;b&gt; &euro;5 &#8364;6 &#x20AC;7 &uuml;ber &quot;A&#39;s&quot; &unknown; &amp;lt;',
    ),
  ).toBe('Fish & chips <b> €5 €6 €7 über "A\'s" &unknown; &lt;')
})

test('a number that is no character stays as it is', () => {
  expect(readHtml('a &#99999999; b')).toBe('a &#99999999; b')
})

test('separates the cells of a table', () => {
  expect(readHtml('<table><tr><td>Price</td><td>5</td></tr></table>')).toBe('Price 5')
})

test.each(['<', '<!--', '<div>', '<blockquote>', '&', '&#', ' ', '<p> '])(
  'reads a very long email made of %s without delay',
  (piece) => {
    const start = performance.now()
    readHtml(piece.repeat(100_000))
    expect(performance.now() - start).toBeLessThan(1000)
  },
)
