# @mzinga/plugin-export-collections

Adds **Export CSV** and **Export JSON** buttons to the list view of your collections. The export uses the filters, search and sort of the list.

The buttons call `GET /api/<collection>/export?type=csv|json`, which this plugin adds to each collection:

- only signed-in users can export;
- the collection's access control applies (read access, field access and the filters returned by read access), as for a normal list request;
- the file is built in memory and returned in the response, never written to disk;
- CSV cells that start with `=`, `+`, `-` or `@` are neutralised so spreadsheet apps don't run them as formulas.

This package replaces `@newesissrl/payload-exportcollections-plugin`.

## Install

```sh
pnpm add @mzinga/plugin-export-collections
```

```ts
import { buildConfig } from 'mzinga/config'
import { exportCollectionsPlugin } from '@mzinga/plugin-export-collections'

export default buildConfig({
  // ...
  plugins: [
    exportCollectionsPlugin({
      disabledCollections: ['users'],
    }),
  ],
})
```

## Options

| Option | Default | Description |
| --- | --- | --- |
| `disabledCollections` | `[]` | Slugs of collections that get neither the buttons nor the endpoint. |
| `componentPlacement` | `BeforeListTable` | Where the buttons go: `BeforeList`, `BeforeListTable`, `AfterListTable` or `AfterList`. |
| `maxDocs` | `10000` | Maximum number of documents in one export. When the limit cuts the export, the response has an `X-Export-Truncated` header. |
| `csvOptions` | | Options passed to [`json-2-csv`](https://github.com/mrodrig/json-2-csv). `preventCsvInjection` is on unless you set it to `false`. |
| `jsonReplacer` | | Replacer passed to `JSON.stringify` for JSON exports. |

## Migrating from `@newesissrl/payload-exportcollections-plugin`

- Change the import to `@mzinga/plugin-export-collections`; the function name and options are the same.
- `rootDir` and the `LoadResult` type are gone: exports were already returned in the response since 1.2.0.
- The button labels use the `general:export-list-csv`, `general:export-list-json` and `general:export-list-failed` translation keys, with English defaults.

## Licence

Apache-2.0, like the package it replaces.
