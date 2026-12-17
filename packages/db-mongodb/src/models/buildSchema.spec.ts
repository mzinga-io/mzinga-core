import type { Field } from 'mzinga/types'

import mongoose from 'mongoose'

import type { MongooseAdapter } from '../index'

import buildSchema from './buildSchema'

const adapter = {
  payload: { config: { localization: false } },
} as unknown as MongooseAdapter

const toObject = (fields: Field[], data: Record<string, unknown>) => {
  const schema = buildSchema(adapter, fields, { options: { timestamps: false } })
  const Model = mongoose.model(`BuildSchemaSpec${Math.random().toString(36).slice(2)}`, schema)
  return new Model(data).toObject() as Record<string, any>
}

describe('buildSchema', () => {
  it('keeps a field named id inside a group', () => {
    const doc = toObject(
      [
        {
          name: 'actor',
          type: 'group',
          fields: [
            { name: 'type', type: 'text' },
            { name: 'id', type: 'text' },
          ],
        },
      ],
      { actor: { id: 'user-1', type: 'user' } },
    )
    expect(doc.actor).toEqual({ id: 'user-1', type: 'user' })
  })

  it('keeps a field named id inside a named tab', () => {
    const doc = toObject(
      [
        {
          type: 'tabs',
          tabs: [{ name: 'source', fields: [{ name: 'id', type: 'text' }] }],
        },
      ],
      { source: { id: 'ext-42' } },
    )
    expect(doc.source).toEqual({ id: 'ext-42' })
  })

  it('still uses a top-level id field as the document id', () => {
    const doc = toObject([{ name: 'id', type: 'text' }], { _id: 'custom-id' })
    expect(doc._id).toBe('custom-id')
  })
})
