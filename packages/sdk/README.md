# @mzinga/sdk

A typed client for the REST API of a [Mzinga](https://mzinga.io) instance, for Node.js 22.12 or later and browsers. No dependencies.

```
npm install @mzinga/sdk
```

Generate the types of your instance, custom entities included:

```
MZINGA_API_KEY=[API_KEY] npx mzinga-sdk generate --url https://tenant.example.com --out src/mzinga-types.ts
```

```ts
import { createClient } from '@mzinga/sdk'
import type { Collections, Globals } from './mzinga-types'

const mzinga = createClient<Collections, Globals>({
  url: 'https://tenant.example.com',
  apiKey: process.env.MZINGA_API_KEY, // server code only
})

const { docs } = await mzinga.find('stories', { where: { slug: { equals: 'hello' } } })
```

Generating types needs Mzinga Apps 2.2 or later, or the [`@mzinga/openapi`](https://www.npmjs.com/package/@mzinga/openapi) plugin.

See the [documentation](https://docs.mzinga.io/rest-api/sdk). [MIT](./LICENSE).
