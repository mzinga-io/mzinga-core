# @mzinga/openapi

Describes the REST API of a Mzinga configuration in OpenAPI 3.0, for the caller who asks for it: only the collections, operations and fields they have permission for.

```ts
import { openAPIPlugin } from '@mzinga/openapi'

export default buildConfig({
  plugins: [openAPIPlugin()], // GET /api/openapi.json
})
```

See the [documentation](https://docs.mzinga.io/rest-api/openapi).

Derived from [payload-openapi](https://github.com/teunmooij/payload-tools) by Teun Mooij. [MIT](./LICENSE).
