import { getSchema, type JSONContent } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'

export const extensions = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    link: false,
    strike: false,
    heading: { levels: [1, 2, 3] },
    trailingNode: false,
  }),
]
const schema = getSchema(extensions)
export const empty = { type: 'doc', content: [{ type: 'paragraph' }] }
export const untitled = 'Untitled document'
export type Draft = { title: string; content: JSONContent }

export function validateContent(content: JSONContent): JSONContent {
  function inspect(node: JSONContent, depth: number) {
    if (depth > 16) throw Error('Too many nested lists. Reduce indentation to save.')
    if (node.type === 'heading' && ![1, 2, 3].includes(node.attrs?.level)) throw Error()
    if (node.type === 'orderedList') {
      const { start, type } = node.attrs ?? {}
      if (
        !Number.isInteger(start) ||
        start < 0 ||
        start > 999999999 ||
        ![undefined, null, 'a', 'A', 'i', 'I', '1'].includes(type)
      )
        throw Error()
    }
    node.content?.forEach((child) => inspect(child, depth + 1))
  }
  try {
    if (content.type !== 'doc') throw Error()
    inspect(content, 0)
    const doc = schema.nodeFromJSON(content)
    doc.check()
    const clean = doc.toJSON()
    // PostgreSQL jsonb adds a space after commas and colons outside strings.
    const bytes = new TextEncoder().encode(JSON.stringify(clean)).length
    if (bytes > 524288) throw Error('Document too large. Shorten it to save (512 KiB).')
    return clean
  } catch (error) {
    if (error instanceof Error && /^(Too many|Document too)/.test(error.message)) throw error
    throw Error('Unsupported document structure. Check the formatting.')
  }
}

export function validated(draft: Draft) {
  const title = draft.title.trim() || untitled
  if (title.length > 120 || /[\x00-\x1f\x7f]/.test(title))
    throw Error('Use a title of up to 120 characters.')
  return { title, content: validateContent(draft.content) }
}
