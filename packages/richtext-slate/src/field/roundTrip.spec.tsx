import { act, render } from '@testing-library/react'
import React from 'react'
import { Editor, Transforms } from 'slate'
import { HistoryEditor } from 'slate-history'
import { Editable, Slate } from 'slate-react'

import type { RichTextElement, RichTextLeaf } from '../types'

import { createRichTextEditor } from './createRichTextEditor'
import { wrapLink } from './elements/link/utilities'
import toggleElement from './elements/toggle'
import toggleList from './elements/toggleList'
import toggleLeaf from './leaves/toggle'

const elements: RichTextElement[] = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'ul',
  'ol',
  'indent',
  'link',
  'relationship',
  'upload',
  'textAlign',
]
const leaves: RichTextLeaf[] = ['bold', 'italic', 'underline', 'strikethrough', 'code']

// A value in the format stored by the rich text field (Mzinga 1.x), with every element
// and leaf the plugin ships: the editor must load and save it unchanged.
const storedValue = [
  { children: [{ text: 'Heading one' }], textAlign: 'center', type: 'h1' },
  { children: [{ text: 'Heading two' }], type: 'h2' },
  { children: [{ text: 'Heading three' }], type: 'h3' },
  { children: [{ text: 'Heading four' }], type: 'h4' },
  { children: [{ text: 'Heading five' }], type: 'h5' },
  { children: [{ text: 'Heading six' }], textAlign: 'right', type: 'h6' },
  {
    children: [
      { text: 'Plain, ' },
      { bold: true, text: 'bold' },
      { text: ', ' },
      { italic: true, text: 'italic' },
      { text: ', ' },
      { text: 'underline', underline: true },
      { text: ', ' },
      { strikethrough: true, text: 'strikethrough' },
      { text: ', ' },
      { code: true, text: 'code' },
      { text: ' and ' },
      { bold: true, italic: true, text: 'combined', underline: true },
      { text: ' marks.' },
    ],
  },
  {
    children: [
      { text: 'A ' },
      {
        children: [{ text: 'custom link' }],
        newTab: true,
        type: 'link',
        url: 'https://example.com',
      },
      { text: ', an ' },
      {
        children: [{ bold: true, text: 'internal link' }],
        doc: { relationTo: 'posts', value: '64f0c0ffee0000000000000a' },
        fields: { rel: ['nofollow'] },
        linkType: 'internal',
        newTab: false,
        type: 'link',
      },
      { text: ' and the end.' },
    ],
  },
  { children: [{ text: 'A quote' }], type: 'blockquote' },
  {
    children: [
      { children: [{ text: 'First bullet' }], type: 'li' },
      {
        children: [
          { children: [{ text: 'Bullet with a nested list' }] },
          {
            children: [{ children: [{ text: 'Nested numbered item' }], type: 'li' }],
            type: 'ol',
          },
        ],
        type: 'li',
      },
      { children: [{ text: 'Aligned bullet' }], textAlign: 'center', type: 'li' },
    ],
    type: 'ul',
  },
  {
    children: [{ children: [{ text: 'Numbered item' }], type: 'li' }],
    type: 'ol',
  },
  {
    children: [
      { children: [{ text: 'Indented paragraph' }] },
      { children: [{ children: [{ text: 'Indented twice' }] }], type: 'indent' },
    ],
    type: 'indent',
  },
  {
    children: [{ text: '' }],
    relationTo: 'posts',
    type: 'relationship',
    value: { id: '64f0c0ffee0000000000000b' },
  },
  { children: [{ text: '' }] },
  {
    children: [{ text: '' }],
    fields: { caption: [{ children: [{ text: 'An upload caption' }] }] },
    relationTo: 'uploads',
    textAlign: 'center',
    type: 'upload',
    value: { id: '64f0c0ffee0000000000000c' },
  },
  { children: [{ text: 'Last paragraph' }] },
]

// What the database returns: a fresh copy of the stored JSON.
const load = (value: unknown) => JSON.parse(JSON.stringify(value))

const Element = ({ attributes, children, element }) => {
  const Tag = element.type === 'link' ? 'a' : 'div'
  return (
    <Tag {...attributes} data-type={element.type}>
      {children}
    </Tag>
  )
}

const Leaf = ({ attributes, children }) => <span {...attributes}>{children}</span>

const renderEditor = (value: unknown) => {
  const editor = createRichTextEditor(elements, leaves)
  const onChange = jest.fn()

  render(
    <Slate editor={editor} initialValue={load(value)} onChange={onChange}>
      <Editable renderElement={Element} renderLeaf={Leaf} />
    </Slate>,
  )

  return { editor, onChange }
}

// Selects the whole text of the top-level block at `index`.
const selectBlock = (editor: Editor, index: number) => {
  Transforms.select(editor, Editor.range(editor, [index]))
}

describe('Slate rich text: stored JSON format', () => {
  it('loads a stored value without changing it', async () => {
    const { editor, onChange } = renderEditor(storedValue)

    expect(JSON.stringify(editor.children)).toBe(JSON.stringify(storedValue))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not normalise a stored value', async () => {
    const { editor, onChange } = renderEditor(storedValue)

    await act(async () => {
      Editor.normalize(editor, { force: true })
    })

    expect(JSON.stringify(editor.children)).toBe(JSON.stringify(storedValue))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('saves the edited value in the same format, and undo restores the stored value', async () => {
    const { editor, onChange } = renderEditor(storedValue)
    const lastBlock = storedValue.length - 1

    await act(async () => {
      Transforms.insertText(editor, ' edited', { at: Editor.end(editor, [lastBlock]) })
    })

    expect(onChange).toHaveBeenCalled()
    const saved = load(onChange.mock.calls.at(-1)[0])
    const expected = load(storedValue)
    expected[lastBlock].children[0].text = 'Last paragraph edited'
    expect(JSON.stringify(saved)).toBe(JSON.stringify(expected))

    // Reloading the saved value gives the same document back.
    const reloaded = renderEditor(saved)
    expect(JSON.stringify(reloaded.editor.children)).toBe(JSON.stringify(saved))

    await act(async () => {
      HistoryEditor.undo(editor)
    })
    expect(JSON.stringify(editor.children)).toBe(JSON.stringify(storedValue))
  })

  it('creates marks, headings, lists and links in the stored format', async () => {
    const { editor, onChange } = renderEditor([
      { children: [{ text: 'mark' }] },
      { children: [{ text: 'heading' }] },
      { children: [{ text: 'bullet' }] },
      { children: [{ text: 'link' }] },
      { children: [{ text: 'quote' }] },
    ])

    await act(async () => {
      selectBlock(editor, 0)
      toggleLeaf(editor, 'bold')
      toggleLeaf(editor, 'italic')
    })
    await act(async () => {
      selectBlock(editor, 1)
      toggleElement(editor, 'h2')
    })
    await act(async () => {
      selectBlock(editor, 2)
      toggleList(editor, 'ul')
    })
    await act(async () => {
      selectBlock(editor, 3)
      wrapLink(editor)
    })
    await act(async () => {
      selectBlock(editor, 4)
      toggleElement(editor, 'blockquote')
    })

    expect(load(onChange.mock.calls.at(-1)[0])).toStrictEqual([
      { children: [{ bold: true, italic: true, text: 'mark' }] },
      { children: [{ text: 'heading' }], type: 'h2' },
      { children: [{ children: [{ text: 'bullet' }], type: 'li' }], type: 'ul' },
      {
        children: [
          { text: '' },
          { children: [{ text: 'link' }], newTab: false, type: 'link' },
          { text: '' },
        ],
      },
      { children: [{ text: 'quote' }], type: 'blockquote' },
    ])
  })
})
