import type * as Preset from '@docusaurus/preset-classic'
import type { Config } from '@docusaurus/types'

import { themes as prismThemes } from 'prism-react-renderer'

// Branch the "Edit this page" links point to. The 2.0 docs live on release/2.0 until 2.0 GA;
// switch this to 'main' together with the deploy branch in .github/workflows/docs.yml.
const editBranch = 'release/2.0'

const github = 'https://github.com/mzinga-io'

// Folders of ../docs listed under "Build and extend" in sidebars.ts.
const buildAndExtendDirs = [
  'packages',
  'configuration',
  'collections',
  'fields',
  'access-control',
  'hooks',
  'authentication',
  'upload',
  'versions',
  'localization',
  'admin',
  'rich-text',
  'database',
  'email',
  'typescript',
  'plugins',
]

/**
 * The pages in ../docs use their own front matter keys (shared with the GitHub view of the docs):
 * `label`, `order` and `desc`. Map them to the Docusaurus keys here, so the pages don't need
 * Docusaurus-specific front matter.
 */
const mapFrontMatter = (frontMatter: Record<string, unknown>): Record<string, unknown> => {
  const { desc, label, order, ...rest } = frontMatter
  const mapped: Record<string, unknown> = { ...rest }
  if (label !== undefined && mapped.sidebar_label === undefined) mapped.sidebar_label = label
  if (order !== undefined && mapped.sidebar_position === undefined) mapped.sidebar_position = order
  if (desc !== undefined && mapped.description === undefined) mapped.description = desc
  if (typeof mapped.keywords === 'string') {
    mapped.keywords = mapped.keywords
      .split(',')
      .map((keyword) => keyword.trim())
      .filter(Boolean)
  }
  return mapped
}

const config: Config = {
  title: 'Mzinga',
  tagline: 'Open source Data API platform',
  favicon: 'img/favicon.svg',

  url: 'https://docs.mzinga.io',
  baseUrl: '/',
  trailingSlash: false,

  organizationName: 'mzinga-io',
  projectName: 'mzinga-core',

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  onDuplicateRoutes: 'throw',

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  markdown: {
    format: 'mdx',
    hooks: {
      onBrokenMarkdownImages: 'throw',
      onBrokenMarkdownLinks: 'throw',
    },
    parseFrontMatter: async (params) => {
      const result = await params.defaultParseFrontMatter(params)
      return { ...result, frontMatter: mapFrontMatter(result.frontMatter) }
    },
  },

  presets: [
    [
      'classic',
      {
        blog: false,
        docs: {
          path: '../docs',
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          editUrl: ({ docPath }) => `${github}/mzinga-core/edit/${editBranch}/docs/${docPath}`,
          showLastUpdateTime: false,
        },
        pages: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themes: [
    [
      '@easyops-cn/docusaurus-search-local',
      {
        // Built at build time and served with the site: no external search service.
        docsDir: '../docs',
        docsRouteBasePath: '/',
        explicitSearchResultPath: true,
        hashed: true,
        highlightSearchTermsOnTargetPage: false,
        indexBlog: false,
        indexPages: false,
      },
    ],
  ],

  themeConfig: {
    colorMode: {
      respectPrefersColorScheme: true,
    },
    docs: {
      sidebar: {
        autoCollapseCategories: true,
        hideable: true,
      },
    },
    footer: {
      copyright: `© ${new Date().getFullYear()} Newesis Srl. Mzinga is open source.`,
      links: [
        {
          items: [
            { label: 'What is Mzinga?', to: '/' },
            { label: 'Run Mzinga', to: '/run/overview' },
            { label: 'Administration', to: '/administration/overview' },
            { label: 'Versions and support', to: '/upgrading/versions-and-support' },
            { label: 'Migrating to 2.0', to: '/upgrading/migrating-to-2.0' },
            { label: 'Upgrading to Apps 2.0', to: '/upgrading/upgrading-mzinga-apps-2.0' },
          ],
          title: 'Docs',
        },
        {
          items: [
            { href: `${github}/mzinga-core`, label: 'mzinga-core' },
            { href: `${github}/mzinga-apps`, label: 'mzinga-apps' },
            { href: `${github}/helm-charts`, label: 'helm-charts' },
          ],
          title: 'Source code',
        },
        {
          items: [
            { href: `${github}/mzinga-core/discussions`, label: 'Discussions' },
            { href: `${github}/mzinga-core/issues`, label: 'Issues' },
            { href: `${github}/mzinga-core/blob/main/SECURITY.md`, label: 'Security policy' },
          ],
          title: 'Community',
        },
      ],
      style: 'dark',
    },
    navbar: {
      items: [
        // activeBaseRegex: highlight the section of the current page (and name it in search results).
        {
          activeBaseRegex: '^/(introduction/.*)?$',
          label: 'Introduction',
          position: 'left',
          to: '/',
        },
        { activeBaseRegex: '^/run/', label: 'Run Mzinga', position: 'left', to: '/run/overview' },
        {
          activeBaseRegex: '^/administration/',
          label: 'Administration',
          position: 'left',
          to: '/administration/overview',
        },
        {
          activeBaseRegex: `^/(${buildAndExtendDirs.join('|')})/`,
          label: 'Build and extend',
          position: 'left',
          to: '/packages/installation',
        },
        {
          activeBaseRegex: '^/(queries|rest-api|graphql|local-api)/',
          label: 'API reference',
          position: 'left',
          to: '/queries/overview',
        },
        {
          items: [
            { href: `${github}/mzinga-core`, label: 'mzinga-core (packages)' },
            { href: `${github}/mzinga-apps`, label: 'mzinga-apps (product)' },
            { href: `${github}/helm-charts`, label: 'helm-charts' },
          ],
          label: 'GitHub',
          position: 'right',
        },
      ],
      logo: {
        alt: 'Mzinga',
        src: 'img/logo.svg',
      },
      title: 'Mzinga',
    },
    prism: {
      additionalLanguages: ['bash', 'diff', 'docker'],
      darkTheme: prismThemes.dracula,
      theme: prismThemes.github,
    },
  } satisfies Preset.ThemeConfig,
}

export default config
