import type { JSONContent } from '@tiptap/core'
import { untitled, type Draft } from './content'

export function filename(title: string) {
  const clean = title
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .trim()
  const base =
    Array.from(clean)
      .slice(0, 60)
      .join('')
      .replace(/[. ]+$/, '') || untitled
  return /^(con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(base) ? '_' + base : base
}

// Only static formatting tags can reach the output. User text is always escaped.
function literal(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]#~|!]/g, '\\$&')
    .replace(/^(\d+)([.)])/, '$1\\$2')
    .replace(/^([-+=])/, '\\$1')
}

function inline(nodes: JSONContent[], heading = false) {
  return nodes
    .map((node, index) => {
      if (node.type === 'hardBreak') return heading ? '<br>' : '  \n'
      const text = literal(node.text ?? '')
      const marks = node.marks?.map((mark) => mark.type) ?? []
      if (!marks.length) return text
      // Adjacent emphasis runs can merge into ambiguous Markdown delimiters.
      const adjacent = nodes[index - 1]?.marks?.length || nodes[index + 1]?.marks?.length
      const useTags = adjacent || /^\s|\s$/.test(text) || marks.includes('underline')
      let result = text
      if (marks.includes('italic')) result = useTags ? '<em>' + result + '</em>' : '*' + result + '*'
      if (marks.includes('bold'))
        result = useTags ? '<strong>' + result + '</strong>' : '**' + result + '**'
      if (marks.includes('underline')) result = '<u>' + result + '</u>'
      return result
    })
    .join('')
}

function block(node: JSONContent): string {
  const children = node.content ?? []
  switch (node.type) {
    case 'heading':
      return '#'.repeat(node.attrs!.level) + ' ' + inline(children, true)
    case 'paragraph':
      return inline(children)
    case 'bulletList':
    case 'orderedList':
      return children
        .map((item, i) => {
          const prefix = node.type === 'orderedList' ? (node.attrs?.start ?? 1) + i + '. ' : '- '
          const lines = (item.content ?? [])
            .map((part, index) => (index && part.type === 'paragraph' ? '\n' : '') + block(part))
            .join('\n')
          return prefix + lines.replace(/\n/g, '\n' + ' '.repeat(prefix.length))
        })
        .join('\n')
    default:
      return children.map(block).join('\n\n')
  }
}

export function markdown({ title, content }: Draft) {
  return '# ' + literal(title.trim() || untitled) + '\n\n' + block(content) + '\n'
}

export function downloadMarkdown(draft: Draft) {
  const link = document.createElement('a')
  link.download = filename(draft.title) + '.md'
  link.href = URL.createObjectURL(new Blob([markdown(draft)], { type: 'text/markdown;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function printDocument(title: string) {
  const previous = document.title
  document.title = filename(title)
  try {
    window.print()
  } finally {
    document.title = previous
  }
}
