# Mzinga Core

<p align="left">
  <a href="https://github.com/mzinga-io/mzinga-core/actions"><img alt="GitHub Workflow Status" src="https://img.shields.io/github/actions/workflow/status/mzinga-io/mzinga-core/main.yml?style=flat-square"></a>
  <a href="https://www.npmjs.com/package/mzinga"><img alt="npm" src="https://img.shields.io/npm/v/mzinga?style=flat-square"></a>
  <a href="https://docs.mzinga.io"><img alt="Documentation" src="https://img.shields.io/badge/docs-docs.mzinga.io-blue?style=flat-square"></a>
</p>

**Mzinga Core** is the open source engine of [Mzinga](https://github.com/mzinga-io), a Data API platform on Node.js, MongoDB and React: you define collections and fields, and Mzinga serves them as REST and GraphQL APIs with authentication, access control, hooks, versions, localization and an admin panel.

📖 **Documentation: [docs.mzinga.io](https://docs.mzinga.io)**

## The story: why we forked Payload CMS v2

The team at Newesis adopted [Payload CMS](https://payloadcms.com/) from its early days and contributed to it as individual developers. Mzinga began as a set of extensions on top of Payload version 2.

Payload 3 changed the architecture significantly. We decided that the v2 architecture remained the right foundation for a highly extensible, event-driven data platform, and with v2 no longer actively maintained, we forked its latest release. That fork is Mzinga Core: a hard fork that we maintain and evolve ourselves, with every fix made here.

The whole ecosystem, [Mzinga Core](https://github.com/mzinga-io/mzinga-core), [Mzinga Apps](https://github.com/mzinga-io/mzinga-apps) and the [Helm charts](https://github.com/mzinga-io/helm-charts), is open source under the [mzinga-io](https://github.com/mzinga-io) organization.

## Dynamic, API-first data modeling

You are not limited to a schema fixed at build time. New collections can be added while Mzinga runs:

1. **Define** the entity as JSON: fields, types, relationships, access.
2. **Post** the definition to the API (or create it in the admin panel).
3. **Use it.** Mzinga registers the collection on every running instance, without code generation or a restart, and serves:
   - **REST:** the full set of create, read, update and delete endpoints;
   - **GraphQL:** queries and mutations that follow the schema;
   - **real-time updates** to Socket.IO clients, filtered by each client's access (with Mzinga Apps' real-time mode).

With Mzinga Apps, [pipelines](https://docs.mzinga.io/administration/pipelines) move data and files between these collections and other systems without code: work tools such as Jira and GitHub, business systems such as Salesforce and ServiceNow, cloud storage, data lakes, translation, AI models and any HTTP API.

From Mzinga Apps 2.6, [AI assistants](https://docs.mzinga.io/administration/ai-assistants) can do this work through the Model Context Protocol, with a person's own account, and [accounts are better protected](https://docs.mzinga.io/administration/account-security): a second step at login, password rules, expiry dates, sessions that can be ended, and confirmation of each administration change.

From Mzinga Apps 2.7, HubSpot, Salesforce, Dynamics 365 and ServiceNow are [connected step by step](https://docs.mzinga.io/administration/pipelines), custom entities are checked in full when they are saved, and the container images run without root, on amd64 and arm64.

See [Collections registered at runtime](https://docs.mzinga.io/collections/live-collections) and [Custom entities](https://docs.mzinga.io/administration/custom-entities).

## Packages

| Package | |
|---|---|
| [`mzinga`](./packages/mzinga) | The core: config, database layer, REST and GraphQL APIs, auth, admin panel |
| [`@mzinga/db-mongodb`](./packages/db-mongodb) | MongoDB adapter (MongoDB is the only supported database) |
| [`@mzinga/bundler-webpack`](./packages/bundler-webpack) | Webpack bundler for the admin panel |
| [`@mzinga/richtext-slate`](./packages/richtext-slate) | Slate rich text editor |
| [`@mzinga/openapi`](./packages/openapi) | OpenAPI description of the REST API, for each caller |
| [`@mzinga/sdk`](./packages/sdk) | TypeScript client for the REST API, with types generated from your instance |
| [`@mzinga/plugin-oidc`](./packages/plugin-oidc) | OpenID Connect login and bearer tokens (Zitadel, Keycloak and other providers) |
| [`@mzinga/plugin-cloud-storage`](./packages/plugin-cloud-storage) | Uploads on Amazon S3, Azure Blob Storage or Google Cloud Storage, with signed URLs |
| [`@mzinga/plugin-export-collections`](./packages/plugin-export-collections) | Export collection lists as CSV or JSON from the admin panel |
| [`@mzinga/plugin-form-builder`](./packages/plugin-form-builder) | Forms and form submissions |
| [`@mzinga/plugin-seo`](./packages/plugin-seo) | SEO fields |
| [`@mzinga/eslint-config`](./packages/eslint-config) | ESLint and Prettier settings |

Mzinga 2.x needs **Node.js 22.12 or later** and **MongoDB 4.4 or later** (a replica set for transactions). All packages of one project use the same version.

## Run Mzinga

[Mzinga Apps](https://github.com/mzinga-io/mzinga-apps) is the application built on these packages: the product to download and run. It is published as public container images (`ghcr.io/mzinga-io/mzinga-api` and `ghcr.io/mzinga-io/mzinga-backoffice`), with a [Helm chart](https://github.com/mzinga-io/helm-charts) to deploy it on Kubernetes. See [Run Mzinga](https://docs.mzinga.io/run/overview).

The packages stay public on npm, so you can extend Mzinga or build your own application on them.

## Versions and support

| Line | Status |
|---|---|
| **2.x** | Current: features, bug fixes and security fixes |
| **1.x** | End of support (22 December 2026): no updates, security fixes included. Upgrade to 2.x |

Mzinga 2.0 released core, apps and the Helm chart together as 2.0.0. mzinga-apps and the chart 0.x receive no updates either; they can upgrade straight to 2.x. See [Versions and support](./docs/upgrading/versions-and-support.mdx).

**Upgrading to 2.0.** Mzinga 2.0 has breaking changes (Node.js 22.12, Express 5, mongoose 9, React 19, `MZINGA_*` environment variables and more):

- developers on the packages: [Migrating to Mzinga 2.0](./docs/upgrading/migrating-to-2.0.mdx);
- operators of a running instance: [Upgrading to Apps 2.0](./docs/upgrading/upgrading-mzinga-apps-2.0.mdx).

## Documentation source

The documentation is published at [docs.mzinga.io](https://docs.mzinga.io). Its source is in the [docs](./docs) directory; the site is in [website](./website).

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md). Ideas and questions go to [GitHub Discussions](https://github.com/mzinga-io/mzinga-core/discussions), problems to [GitHub Issues](https://github.com/mzinga-io/mzinga-core/issues). Report security issues privately, as described in [SECURITY.md](./SECURITY.md).

## License

[MIT](./license.md), keeping the original Payload notice. `@mzinga/plugin-oidc` and `@mzinga/plugin-export-collections` are Apache-2.0.

## Contributors

<img align="left" src="https://contributors-img.web.app/image?repo=mzinga-io/mzinga-core"/>
