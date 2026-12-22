<p align="left">
  <a href="https://github.com/mzinga-io/mzinga-core/actions"><img alt="GitHub Workflow Status" src="https://img.shields.io/github/actions/workflow/status/mzinga-io/mzinga-core/main.yml?style=flat-square"></a>
</p>


<h3>The Story: Why We Forked PayloadCMS v2</h3>
<ul>
<li>Our journey began with a deep appreciation for PayloadCMS. The team at Newesis embraced PayloadCMS from its early days, recognizing its powerful architecture and contributing as individual developers to the open-source project. Mzinga was initially born as a suite of extensions on top of PayloadCMS version 2, adding new capabilities to an already excellent core.</li>
<li>When PayloadCMS evolved to version 3, it introduced significant architectural changes. After careful consideration, we decided that the v2 architecture remained the ideal foundation for our vision of a highly extensible, event-driven data platform.</li>
<li>With PayloadCMS v2 no longer actively maintained, we were at a crossroads. To ensure the long-term stability and evolution of the platform our clients and projects relied on, we made a crucial decision: we forked the latest release of PayloadCMS v2.</li>
<li>This fork is now Mzinga Core. By taking ownership of the core, we guarantee its maintenance and evolution, allowing us to innovate while preserving the architectural principles we value. The entire Mzinga.io ecosystem—Mzinga Core, Mzinga Apps, and Mzinga Tools, is now fully open source under the new mzinga-io organization on GitHub. This is our commitment to the community and to the future of this powerful platform.</li>
</ul>


## The Core Concept: Dynamic, API-First Data Modeling

The true power of Mzinga lies in its dynamic nature. You are not limited by a predefined schema. Instead, you can create entirely new classes of entities, or "Collections", at runtime.

The process is simple and powerful:
<ul>
<li>Define: You design your entity structure as a JSON object, defining fields, types, and relationships.</li>
<li>POST: You post this JSON definition to Mzinga's Custom Entities API.</li>
<li>Publish: Once the entity is published, Mzinga’s engine automatically goes to work.<li>
</ul>
Instantly, the platform provisions a complete set of APIs for your new entity, with no code generation or server restarts required. You get:
<ul>
<li>REST APIs: A full suite of CRUD (Create, Read, Update, Delete) endpoints.</li>
<li>GraphQL APIs: Powerful and flexible query capabilities, automatically reflecting your schema.</li>
<li>WebSockets: Real-time data publication for any operation, enabling reactive frontend applications.</li>
</ul>


<a target="_blank" href="https://github.com/mzinga-io/mzinga-core/discussions"><strong>Request Feature</strong></a>


## 🗒️ Documentation

The documentation is published at [docs.mzinga.io](https://docs.mzinga.io). Its source is in the [docs directory](./docs) of this repository (the site itself is in [website](./website)).

### Upgrading to Mzinga 2.0

Mzinga 2.0 has breaking changes (Node.js 22.12, Express 5, mongoose 9, React 19, `MZINGA_*` environment variables and more). Follow the [migration guide](./docs/upgrading/migrating-to-2.0.mdx) to upgrade a project from Mzinga 1.x. Operators of a running instance follow [Upgrading to Apps 2.0](./docs/upgrading/upgrading-mzinga-apps-2.0.mdx).

**Support:** 2.x is the current line; 1.x receives security fixes only; mzinga-apps and chart 0.x receive no updates (apps 1.0.0 is 0.31.1 renumbered, so 0.x → 1.0.0 is transparent). See [Versions and support](./docs/upgrading/versions-and-support.mdx).


## 🙋 Contributing

If you want to add contributions to this repository, please follow the instructions in [contributing.md](./CONTRIBUTING.md).

## 🚀 Run Mzinga

[Mzinga Apps](https://github.com/mzinga-io/mzinga-apps) is the Mzinga application built on these packages: the product to download and run. It is published as public container images (`ghcr.io/mzinga-io/mzinga-api` and `ghcr.io/mzinga-io/mzinga-backoffice`), with a [Helm chart](https://github.com/mzinga-io/helm-charts) to deploy it on Kubernetes.

The packages in this repository stay public on npm, so you can extend Mzinga or build your own application on them: see the [documentation](https://docs.mzinga.io).

## 🚨 Need help?

You can open a new conversations in our Github Discussions board or create a new Issue if you identify a problem.

- [GitHub Discussions](https://github.com/mzinga-io/mzinga-core/discussions)
- [GitHub Issues](https://github.com/mzinga-io/mzinga-core/issues)


## ⭐ Like what we're doing? Give us a star

## 👏 Thanks to all our contributors

<img align="left" src="https://contributors-img.web.app/image?repo=mzinga-io/mzinga-core"/>
