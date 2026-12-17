import type { NextFunction, Request, RequestHandler, Response, Router } from 'express'

import { EventEmitter } from 'events'
import express from 'express'

import type { Plugin } from '../config/types'
import type { Field } from '../fields/config/types'
import type { Payload } from '../mzinga'
import type { CollectionConfig, SanitizedCollectionConfig } from './config/types'

import { validateCollection } from '../config/validate'
import { InvalidConfiguration } from '../errors'
import mountEndpoints from '../express/mountEndpoints'
import registerGraphQLSchema from '../graphql/registerSchema'
import bindCollectionMiddleware from './bindCollection'
import buildEndpoints from './buildEndpoints'
import sanitizeCollection from './config/sanitize'

export type CollectionsRegistryEvents = {
  registered: [collection: SanitizedCollectionConfig]
  unregistered: [slug: string]
  updated: [collection: SanitizedCollectionConfig]
}

/** Slugs (relationTo) referenced by the relationship and upload fields of a field tree. */
const referencedSlugs = (fields: Field[], into = new Set<string>()): Set<string> => {
  for (const field of fields || []) {
    if ((field.type === 'relationship' || field.type === 'upload') && field.relationTo) {
      const targets = Array.isArray(field.relationTo) ? field.relationTo : [field.relationTo]
      targets.forEach((slug) => into.add(slug))
    }
    if ('fields' in field && Array.isArray(field.fields)) referencedSlugs(field.fields, into)
    if (field.type === 'tabs') field.tabs.forEach((tab) => referencedSlugs(tab.fields, into))
    if (field.type === 'blocks')
      field.blocks.forEach((block) => referencedSlugs(block.fields, into))
  }
  return into
}

const pluginName = (plugin: Plugin, index: number): string => plugin.name || `#${index + 1}`

/**
 * Registers, updates and removes collections at runtime (live registration,
 * LR1): REST routes, GraphQL schema and database models follow without a
 * restart. Only plain collections are supported: auth and upload collections,
 * and collections defined in the config, still need a restart.
 *
 * Operations run one at a time. Each one is applied completely or not at all.
 * Every API process must register the same collections: the registry only
 * changes the process it runs in.
 */
export class CollectionsRegistry extends EventEmitter {
  private readonly live = new Set<string>()
  private queue: Promise<unknown> = Promise.resolve()
  private readonly routers = new Map<string, Router>()
  private readonly warnedPlugins = new Set<Plugin>()

  constructor(private readonly payload: Payload) {
    super()
  }

  /** Slugs of the collections registered at runtime. */
  get liveSlugs(): string[] {
    return Array.from(this.live)
  }

  private assertRegistrable(collection: CollectionConfig): void {
    if (!collection?.slug || typeof collection.slug !== 'string') {
      throw new InvalidConfiguration('A live collection needs a slug')
    }
    if (collection.auth) {
      throw new InvalidConfiguration(
        `Collection "${collection.slug}" has auth enabled: auth collections can't be registered at runtime, restart Mzinga to add them`,
      )
    }
    if (collection.upload) {
      throw new InvalidConfiguration(
        `Collection "${collection.slug}" has uploads enabled: upload collections can't be registered at runtime, restart Mzinga to add them`,
      )
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation, operation)
    this.queue = result.catch(() => undefined)
    return result
  }

  /** Runs every plugin's per-collection hook (LR2), then sanitizes and validates. */
  private prepare(incoming: CollectionConfig): SanitizedCollectionConfig {
    this.assertRegistrable(incoming)
    const { config, logger } = this.payload
    let collection = incoming
    ;(config.plugins || []).forEach((plugin, index) => {
      if (typeof plugin.collection === 'function') {
        collection = plugin.collection(collection, config)
      } else if (!this.warnedPlugins.has(plugin)) {
        this.warnedPlugins.add(plugin)
        logger.warn(
          `Plugin ${pluginName(plugin, index)} has no per-collection hook: it isn't applied to collections registered at runtime`,
        )
      }
    })
    this.assertRegistrable(collection)

    const others = config.collections.filter(({ slug }) => slug !== collection.slug)
    // Relationships may point to existing collections and to the collection itself.
    const sanitized = sanitizeCollection(
      { ...config, collections: [...others, { fields: [], slug: collection.slug }] },
      collection,
    )
    const errors = validateCollection(sanitized)
    if (errors.length) {
      throw new InvalidConfiguration(
        `Invalid collection "${sanitized.slug}":\n${errors.join('\n')}`,
      )
    }
    return sanitized
  }

  /** Slugs that the dispatcher must not take over (other API routes). */
  private reservedSlugs(): Set<string> {
    const { endpoints, routes } = this.payload.config
    const firstSegment = (route: string) => (route || '').split('/').filter(Boolean)[0]
    return new Set(
      [
        'access',
        'globals',
        firstSegment(routes.graphQL),
        firstSegment(routes.graphQLPlayground),
        ...(endpoints || []).filter((e) => !e.root).map((e) => firstSegment(e.path)),
        ...this.payload.config.globals.map(({ slug }) => slug),
      ].filter(Boolean),
    )
  }

  private rebuildGraphQL(): void {
    if (this.payload.config.graphQL.disable) return
    const { payload } = this
    const snapshot = {
      graphQL: new Map(Object.entries(payload.collections).map(([slug, c]) => [slug, c.graphQL])),
      Mutation: payload.Mutation,
      Query: payload.Query,
      schema: payload.schema,
      types: payload.types,
      validationRules: payload.validationRules,
    }
    try {
      // Synchronous: no request can see a half-built schema.
      registerGraphQLSchema(payload)
    } catch (err) {
      Object.assign(payload, {
        Mutation: snapshot.Mutation,
        Query: snapshot.Query,
        schema: snapshot.schema,
        types: snapshot.types,
        validationRules: snapshot.validationRules,
      })
      snapshot.graphQL.forEach((graphQL, slug) => {
        if (payload.collections[slug]) payload.collections[slug].graphQL = graphQL
      })
      throw err
    }
  }

  /** Express handler that routes `/<slug>/...` to the collection's router. */
  dispatcher(): RequestHandler {
    return (req: Request, res: Response, next: NextFunction) => {
      const router = this.routers.get(req.params.slug as string)
      if (!router) {
        next()
        return
      }
      router(req, res, next)
    }
  }

  /** Builds the REST router of a collection; replaces the previous one. */
  mount(collection: SanitizedCollectionConfig): void {
    const router = express.Router()
    router.all('/{*splat}', bindCollectionMiddleware(this.payload.collections[collection.slug]))
    mountEndpoints(this.payload.express, router, buildEndpoints(collection))
    this.routers.set(collection.slug, router)
  }

  private async apply(
    collection: SanitizedCollectionConfig,
    previous?: SanitizedCollectionConfig,
  ): Promise<void> {
    const { payload } = this
    const { slug } = collection
    const index = payload.config.collections.findIndex((c) => c.slug === slug)
    if (index === -1) payload.config.collections.push(collection)
    else payload.config.collections[index] = collection
    payload.collections[slug] = { config: collection }
    await payload.db.registerCollection(collection)
    this.rebuildGraphQL()
    if (payload.router) this.mount(collection)
    if (previous === undefined) this.live.add(slug)
  }

  private async remove(slug: string): Promise<void> {
    const { payload } = this
    this.routers.delete(slug)
    payload.config.collections = payload.config.collections.filter((c) => c.slug !== slug)
    delete payload.collections[slug]
    this.live.delete(slug)
    await payload.db.unregisterCollection?.(slug)
    this.rebuildGraphQL()
  }

  private assertAdapter(): void {
    if (typeof this.payload.db.registerCollection !== 'function') {
      throw new InvalidConfiguration(
        "The database adapter doesn't support collections registered at runtime",
      )
    }
  }

  /** Adds a collection. Its relationships may only point to existing collections and to itself. */
  register(incoming: CollectionConfig): Promise<SanitizedCollectionConfig> {
    return this.enqueue(async () => {
      this.assertAdapter()
      const slug = incoming?.slug
      if (slug && this.payload.collections[slug]) {
        throw new InvalidConfiguration(`Collection "${slug}" already exists`)
      }
      if (slug && this.reservedSlugs().has(slug)) {
        throw new InvalidConfiguration(`"${slug}" is reserved by another API route`)
      }
      const collection = this.prepare(incoming)
      try {
        await this.apply(collection)
      } catch (err) {
        await this.remove(collection.slug).catch(() => undefined)
        throw err
      }
      this.payload.logger.info(`Collection "${collection.slug}" registered`)
      this.emit('registered', collection)
      return collection
    })
  }

  /** Replaces a collection registered at runtime. Stored documents are kept. */
  update(incoming: CollectionConfig): Promise<SanitizedCollectionConfig> {
    return this.enqueue(async () => {
      this.assertAdapter()
      const slug = incoming?.slug
      if (!this.live.has(slug)) {
        throw new InvalidConfiguration(
          `Collection "${slug}" wasn't registered at runtime: change it in the config and restart Mzinga`,
        )
      }
      const previous = this.payload.collections[slug].config
      const collection = this.prepare(incoming)
      try {
        await this.apply(collection, previous)
      } catch (err) {
        await this.apply(previous, previous).catch((restoreErr) =>
          this.payload.logger.error(
            `Collection "${slug}" couldn't be restored after a failed update: ${restoreErr}`,
          ),
        )
        throw err
      }
      this.payload.logger.info(`Collection "${slug}" updated`)
      this.emit('updated', collection)
      return collection
    })
  }

  /** Removes a collection registered at runtime. Stored documents are kept. */
  unregister(slug: string): Promise<void> {
    return this.enqueue(async () => {
      if (!this.live.has(slug)) {
        throw new InvalidConfiguration(
          `Collection "${slug}" wasn't registered at runtime: remove it from the config and restart Mzinga`,
        )
      }
      const referencedBy = this.payload.config.collections
        .filter((c) => c.slug !== slug && referencedSlugs(c.fields).has(slug))
        .map((c) => c.slug)
      if (referencedBy.length) {
        throw new InvalidConfiguration(
          `Collection "${slug}" is referenced by ${referencedBy.join(', ')}: remove those relationships first`,
        )
      }
      await this.remove(slug)
      this.payload.logger.info(`Collection "${slug}" unregistered`)
      this.emit('unregistered', slug)
    })
  }
}
