import type { BaseEditor, Editor } from 'slate'
import type { HistoryEditor } from 'slate-history'
import type { ReactEditor } from 'slate-react'

import { createEditor } from 'slate'
import { withHistory } from 'slate-history'
import { withReact } from 'slate-react'

import type { ElementNode, RichTextElement, RichTextLeaf, TextNode } from '../types'

import enablePlugins from './enablePlugins'
import withEnterBreakOut from './plugins/withEnterBreakOut'
import withHTML from './plugins/withHTML'

declare module 'slate' {
  interface CustomTypes {
    Editor: BaseEditor & ReactEditor & HistoryEditor
    Element: ElementNode
    Text: TextNode
  }
}

export type RichTextEditor = Editor & {
  shouldBreakOutOnEnter: (element: ElementNode) => boolean
}

/**
 * Creates the Slate editor used by the rich text field, with the plugins of the
 * enabled elements and leaves applied.
 */
export const createRichTextEditor = (
  elements: RichTextElement[],
  leaves: RichTextLeaf[],
): RichTextEditor => {
  let editor = withEnterBreakOut(withHistory(withReact(createEditor())))

  editor = withHTML(editor)
  editor = enablePlugins(editor, elements)
  editor = enablePlugins(editor, leaves)

  return editor as RichTextEditor
}
