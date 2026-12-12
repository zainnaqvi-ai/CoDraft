import { expect, it } from 'vitest'
import { filename, markdown } from '../src/export'
import { importFile } from '../src/importFile'
import MarkdownIt from 'markdown-it'

it('exports the title, headings, nested lists, marks and hard breaks', async () => {
  const draft = await importFile(
    new File(['## Notes\n\n***Both***\nNext line\n\n3. Parent\n   - Child\n4. More'], 'Team.md'),
  )
  const md = markdown(draft)
  expect(md).toContain('# Team\n\n## Notes')
  expect(md).toContain('***Both***  \nNext line')
  expect(md).toContain('3. Parent\n   - Child\n4. More')
})

it('keeps user HTML and Markdown syntax inert even for HTML-enabled readers', () => {
  const md = markdown({
    title: '<img src=x>',
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', marks: [{ type: 'underline' }], text: '</u><script>alert(1)</script>' },
            { type: 'text', marks: [{ type: 'bold' }], text: '[link](https://example.org)' },
          ],
        },
      ],
    },
  })
  const html = new MarkdownIt({ html: true }).render(md)
  expect(html).not.toMatch(/<(?:img|script|a)\b/)
  expect(html).toContain('<u>&lt;/u&gt;')
  expect(html).toContain('<strong>[link]')
})

it('produces safe filenames without path traversal, reserved names or control characters', () => {
  expect(filename(' ../Test:\\A?B*\u202e ')).toBe('Test A B')
  expect(filename('CON')).toBe('_CON')
  expect(filename('...')).toBe('Untitled document')
  expect(filename('Résumé / Notes')).toBe('Résumé Notes')
  expect(filename('a'.repeat(120))).toHaveLength(60)
})
