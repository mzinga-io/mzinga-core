import type { CollectionConfig } from '../../../packages/mzinga/src/collections/config/types'

import { slateEditor } from '../../../packages/richtext-slate/src'
import DemoUIFieldCell from '../components/DemoUIField/Cell'
import DemoUIFieldField from '../components/DemoUIField/Field'
import { FieldDescriptionComponent, FieldDescriptionFunction } from '../components/FieldDescription'
import { notDeletableTitle, slugPluralLabel, slugSingularLabel } from '../shared'
import { postsCollectionSlug } from '../slugs'

export const Posts: CollectionConfig = {
  slug: postsCollectionSlug,
  labels: {
    singular: slugSingularLabel,
    plural: slugPluralLabel,
  },
  admin: {
    description: 'Description',
    listSearchableFields: ['id', 'title', 'description', 'number'],
    group: 'One',
    useAsTitle: 'title',
    defaultColumns: ['id', 'number', 'title', 'description', 'demoUIField'],
    preview: () => 'https://payloadcms.com',
  },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const doc = await req.payload.findByID({ id, collection: postsCollectionSlug, req })
        if (doc?.title === notDeletableTitle) {
          throw new Error('This post is in use')
        }
      },
    ],
  },
  versions: {
    drafts: true,
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Tab 1',
          fields: [
            {
              name: 'title',
              type: 'text',
            },
            {
              name: 'description',
              type: 'text',
            },
            {
              name: 'number',
              type: 'number',
            },
            {
              name: 'richText',
              type: 'richText',
              editor: slateEditor({
                admin: {
                  elements: ['relationship'],
                },
              }),
            },
            {
              type: 'ui',
              name: 'demoUIField',
              label: 'Demo UI Field',
              admin: {
                components: {
                  Field: DemoUIFieldField,
                  Cell: DemoUIFieldCell,
                },
              },
            },
          ],
        },
      ],
    },
    {
      name: 'group',
      type: 'group',
      fields: [
        {
          name: 'title',
          type: 'text',
        },
      ],
    },
    {
      name: 'relationship',
      type: 'relationship',
      relationTo: 'posts',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'sidebarField',
      type: 'text',
      admin: {
        position: 'sidebar',
        description:
          'This is a very long description that takes many characters to complete and hopefully will wrap instead of push the sidebar open, lorem ipsum dolor sit amet consectetur adipisicing elit. Quisquam, voluptatum voluptates. Quisquam, voluptatum voluptates.',
      },
      access: {
        update: () => false,
      },
    },
    {
      name: 'descriptionAsString',
      type: 'text',
      admin: {
        description: 'Static field description.',
      },
    },
    {
      name: 'descriptionAsFunction',
      type: 'text',
      admin: {
        description: FieldDescriptionFunction,
      },
    },
    {
      name: 'descriptionAsComponent',
      type: 'text',
      admin: {
        description: FieldDescriptionComponent,
      },
    },
  ],
}
