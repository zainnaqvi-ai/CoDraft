import MarkdownIt from 'markdown-it'
import type { JSONContent } from '@tiptap/core'
import { validated, untitled } from './content'

const parser = new MarkdownIt('zero', { html: false, maxNesting: 16 }).enable([
  'heading',
  'lheading',
  'list',
  'emphasis',
  'newline',
  'backticks',
  'escape',
  'fence',
  'code',
])

function paragraph(line: string): JSONContent {
  return { type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }
}

// Consume tokens directly. Links, images and HTML remain literal text.
function markdown(source: string): JSONContent {
  const root: JSONContent = { type: 'doc', content: [] }
  const stack = [root]
  const blocks: Record<string, string> = {
    paragraph: 'paragraph',
    heading: 'heading',
    list_item: 'listItem',
    bullet_list: 'bulletList',
    ordered_list: 'orderedList',
  }
  for (const token of parser.parse(source, {})) {
    const parent = stack.at(-1)!.content!
    if (token.nesting === 1) {
      const type = blocks[token.type.replace('_open', '')]
      const node: JSONContent = { type, content: [] }
      if (type === 'heading') node.attrs = { level: Math.min(Number(token.tag[1]), 3) }
      if (type === 'orderedList') node.attrs = { start: Number(token.attrGet('start') ?? 1) }
      parent.push(node)
      stack.push(node)
    } else if (token.nesting === -1) {
      const node = stack.pop()!
      if (node.type === 'listItem' && node.content?.[0]?.type !== 'paragraph') {
        node.content!.unshift(paragraph(''))
      }
    } else if (token.type === 'inline') {
      const marks: string[] = []
      for (const part of token.children ?? []) {
        if (part.nesting === 1) marks.push(part.tag === 'strong' ? 'bold' : 'italic')
        else if (part.nesting === -1) marks.pop()
        else if (part.type === 'softbreak' || part.type === 'hardbreak')
          parent.push({ type: 'hardBreak' })
        else if (part.content)
          parent.push({
            type: 'text',
            text: part.content,
            marks: ['bold', 'italic'].filter((type) => marks.includes(type)).map((type) => ({ type })),
          })
      }
    } else parent.push(...token.content.split('\n').map(paragraph))
  }
  return root
}

export async function importFile(file: Pick<File, 'name' | 'size' | 'type' | 'arrayBuffer'>) {
  if (
    !/\.(txt|md|markdown)$/i.test(file.name) ||
    !['', 'text/plain', 'text/markdown', 'text/x-markdown', 'application/octet-stream'].includes(
      file.type,
    )
  ) {
    throw Error('Choose a TXT or Markdown file (.txt, .md, .markdown).')
  }
  if (file.size > 102400) throw Error('File too large. Choose a file up to 100 KiB.')
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true })
      .decode(await file.arrayBuffer())
      .replace(/\r\n?/g, '\n')
  } catch {
    throw Error('Cannot read this file. Save it as UTF-8 text and try again.')
  }
  if (!source.trim()) throw Error('This file is empty.')
  if (/[\x00-\x08\x0b-\x1f\x7f]/.test(source)) throw Error('Binary content is not supported.')
  if (source.split('\n').length > 4000) throw Error('Choose a file with at most 4,000 lines.')
  const title =
    file.name
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 120) || untitled
  return validated({
    title,
    content: /\.txt$/i.test(file.name)
      ? { type: 'doc', content: source.split('\n').map(paragraph) }
      : markdown(source),
  })
}
