import type { CollectionConfig } from '../../../../packages/mzinga/src/collections/config/types'

export const chainingHooksSlug = 'chaining-hooks'

const AppendTextHook = ({ doc }) => ({
  ...doc,
  text: `${doc.text}!`,
})

// Returns nothing: the document stays as the previous hooks left it.
const ReturnNothingHook = () => undefined

const ChainingHooks: CollectionConfig = {
  slug: chainingHooksSlug,
  hooks: {
    afterRead: [AppendTextHook, AppendTextHook, ReturnNothingHook],
  },
  fields: [
    {
      type: 'text',
      name: 'text',
    },
  ],
}

export default ChainingHooks
