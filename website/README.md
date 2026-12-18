# Mzinga documentation site

The source of [docs.mzinga.io](https://docs.mzinga.io), built with [Docusaurus](https://docusaurus.io). The pages themselves are in [`../docs`](../docs); this folder holds only the site: configuration, sidebar, theme and components.

`website/` is a separate package with its own lockfile, outside the pnpm workspace of the repository.

## Run it locally

Needs Node.js 22.12 or later and pnpm.

```bash
cd website
pnpm install --ignore-workspace
pnpm start
```

`pnpm start` serves the site at `http://localhost:3000` and reloads when you edit a page. To check what will be published:

```bash
pnpm typecheck
pnpm build   # fails on broken links and anchors
pnpm serve   # serves the build folder
```

## Writing pages

- Pages are MDX 3 files in `docs/<section>/<page>.mdx`. The URL is the path without `docs/` and `.mdx`, for example `docs/fields/text.mdx` is `/fields/text`.
- Front matter: `title`, `label` (sidebar label), `order` (position in its section), `desc` (meta description), `keywords`. `docusaurus.config.ts` maps them to the Docusaurus keys.
- The sidebar sections are defined in `sidebars.ts`; a new page in an existing folder appears in its section automatically.
- Link to other pages with relative file paths, for example `[Fields](../fields/overview.mdx#admin-config)`, so the links work on GitHub too and the build can check them.
- Callouts: `<Banner type="info|success|warning|error">...</Banner>`. In MDX, write `{`, `}` and `<` in text as code (`` `<` ``) or escape them, and use `{/* comments */}` instead of HTML comments.

## Deployment

[`.github/workflows/docs.yml`](../.github/workflows/docs.yml) builds the site on every pull request that changes `docs/` or `website/`, and publishes it to GitHub Pages on every push to the branch the 2.0 docs live on (`release/2.0` until 2.0 GA, then `main`). The custom domain is configured in the repository's Pages settings.
