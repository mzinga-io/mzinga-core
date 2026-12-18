# Mzinga Vite Adapter

Official Vite adapter for [Mzinga](https://mzinga.io).

- [Main Repository](https://github.com/mzinga-io/mzinga-core)
- [Mzinga Docs](https://mzinga.io/docs)

## Installation

```bash
npm install @mzinga/bundler-vite
```

## Usage

```ts
import { buildConfig } from 'mzinga/config'
import { viteBundler } from '@mzinga/bundler-vite'

export default buildConfig({
  bundler: viteBundler(),
  // ...rest of config
})
```

More detailed usage can be found in the [Mzinga Docs](https://mzinga.io/docs/configuration/overview).
