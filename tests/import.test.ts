import { expect, it } from 'vitest'
import { importFile } from '../src/importFile'
import { validateContent, validated, empty } from '../src/content'

it('converts Markdown into a stable, editable TipTap document', async () => {
  const draft = await importFile(
    new File(
      ['# Plans\n\n**Bold** and *italic*\n\n- Alpha\n- Beta\n\n3. Three\n4. Four'],
      'team_notes.md',
    ),
  )
  expect(draft.title).toBe('team notes')
  const nodes = draft.content.content!
  expect(nodes.map((n) => n.type)).toEqual(['heading', 'paragraph', 'bulletList', 'orderedList'])
  expect(nodes[3].attrs?.start).toBe(3)
  expect(nodes[1].content![0].marks).toEqual([{ type: 'bold' }])
  expect(nodes[1].content![2].marks).toEqual([{ type: 'italic' }])
  expect(validated(JSON.parse(JSON.stringify(draft)))).toEqual(draft)
})
it('keeps HTML inert, including in Markdown', async () => {
  for (const name of ['post.txt', 'post.md']) {
    const text = '<img src=x onerror=alert(1)>'
    const draft = await importFile(new File([text], name))
    expect(draft.content.content![0].content![0]).toEqual({ type: 'text', text })
  }
})
it('rejects invalid files and unsafe stored nodes', async () => {
  for (const file of [
    new File([' '], 'a.md'),
    new File(['ab'], 'a.exe'),
    new File(['\0'], 'a.txt'),
    new File([new Uint8Array([255])], 'a.txt'),
    new File(['x'.repeat(102401)], 'a.txt'),
    new File(['x'], 'a.md', { type: 'image/png' }),
  ])
    await expect(importFile(file)).rejects.toThrow()
  expect(() => validateContent({ type: 'doc', content: [{ type: 'script' }] })).toThrow()
  expect(() => validated({ title: 'x'.repeat(121), content: empty })).toThrow()
})
