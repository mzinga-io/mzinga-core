/**
 * @jest-environment node
 */
import { PROVIDER_PRESETS } from './settings'
import {
  extractProviderRoles,
  getByPath,
  mapRoles,
  readRolesSourceConfig,
  rolesFromClaimValue,
} from './roles'

describe('roles utils', () => {
  describe('readRolesSourceConfig', () => {
    it('defaults to the provider preset', () => {
      expect(readRolesSourceConfig({}, {}, undefined, PROVIDER_PRESETS.zitadel)).toEqual({
        source: 'zitadel-metadata',
        claim: undefined,
        mapping: undefined,
      })
      expect(readRolesSourceConfig({}, {}, undefined, PROVIDER_PRESETS.keycloak)).toEqual({
        source: 'claim',
        claim: 'realm_access.roles',
        mapping: undefined,
      })
    })
    it('reads no roles with the generic preset and no settings', () => {
      const warn = jest.fn()
      const config = readRolesSourceConfig({}, {}, { warn }, PROVIDER_PRESETS.generic)
      expect(config).toEqual({ source: 'claim', claim: undefined, mapping: undefined })
      expect(extractProviderRoles({ roles: ['admin'] }, config)).toEqual([])
      expect(warn).not.toHaveBeenCalled()
    })
    it('reads the environment', () => {
      expect(
        readRolesSourceConfig(
          {},
          {
            OIDC_ROLES_SOURCE: 'claim',
            OIDC_ROLES_CLAIM: 'realm_access.roles',
            OIDC_ROLES_MAPPING: '{"realm-admin":"admin"}',
          },
        ),
      ).toEqual({
        source: 'claim',
        claim: 'realm_access.roles',
        mapping: { 'realm-admin': 'admin' },
      })
    })
    it('prefers plugin options over the environment', () => {
      expect(
        readRolesSourceConfig(
          { source: 'claim', claim: 'groups' },
          { OIDC_ROLES_SOURCE: 'zitadel-metadata', OIDC_ROLES_CLAIM: 'x' },
        ),
      ).toMatchObject({ source: 'claim', claim: 'groups' })
    })
    it('falls back to the default and warns on invalid values', () => {
      const warn = jest.fn()
      const config = readRolesSourceConfig(
        {},
        { OIDC_ROLES_SOURCE: 'ldap', OIDC_ROLES_MAPPING: 'not-json' },
        { warn },
        PROVIDER_PRESETS.zitadel,
      )
      expect(config.source).toBe('zitadel-metadata')
      expect(config.mapping).toBeUndefined()
      expect(warn).toHaveBeenCalledTimes(2)
    })
    it('warns when the claim source has no claim', () => {
      const warn = jest.fn()
      readRolesSourceConfig({}, { OIDC_ROLES_SOURCE: 'claim' }, { warn })
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('OIDC_ROLES_CLAIM'))
    })
  })

  describe('getByPath', () => {
    it('reads nested paths', () => {
      expect(
        getByPath({ resource_access: { app: { roles: ['a'] } } }, 'resource_access.app.roles'),
      ).toEqual(['a'])
    })
    it('reads keys containing dots or colons as a whole', () => {
      expect(getByPath({ 'a.b': 1 }, 'a.b')).toBe(1)
      expect(
        getByPath(
          { 'urn:zitadel:iam:org:project:roles': { x: {} } },
          'urn:zitadel:iam:org:project:roles',
        ),
      ).toEqual({ x: {} })
    })
    it('returns undefined for missing paths', () => {
      expect(getByPath({}, 'a.b')).toBeUndefined()
      expect(getByPath(undefined, 'a')).toBeUndefined()
    })
  })

  describe('rolesFromClaimValue', () => {
    it('accepts arrays, lists, JSON strings and role objects', () => {
      expect(rolesFromClaimValue(['admin', ' editor', 'admin', 3])).toEqual(['admin', 'editor'])
      expect(rolesFromClaimValue('admin, editor')).toEqual(['admin', 'editor'])
      expect(rolesFromClaimValue('["admin","editor"]')).toEqual(['admin', 'editor'])
      expect(rolesFromClaimValue({ admin: { '123': 'org.example' }, editor: {} })).toEqual([
        'admin',
        'editor',
      ])
      expect(rolesFromClaimValue(undefined)).toEqual([])
      expect(rolesFromClaimValue(42)).toEqual([])
    })
  })

  describe('mapRoles', () => {
    it('translates mapped roles and passes the others through', () => {
      expect(
        mapRoles(['realm-admin', 'staff', 'editor'], {
          'realm-admin': 'admin',
          staff: ['editor', 'public'],
        }),
      ).toEqual(['admin', 'editor', 'public'])
    })
    it('returns the roles unchanged without a mapping', () => {
      expect(mapRoles(['a'], undefined)).toEqual(['a'])
    })
  })

  describe('extractProviderRoles', () => {
    it('reads Keycloak realm roles', () => {
      expect(
        extractProviderRoles(
          { realm_access: { roles: ['offline_access', 'mzinga-editor'] } },
          {
            source: 'claim',
            claim: 'realm_access.roles',
            mapping: { 'mzinga-editor': 'editor' },
          },
        ),
      ).toEqual(['offline_access', 'editor'])
    })
    it('reads Zitadel project roles', () => {
      expect(
        extractProviderRoles(
          {
            'urn:zitadel:iam:org:project:roles': {
              admin: { '1': 'org.example' },
            },
          },
          { source: 'claim', claim: 'urn:zitadel:iam:org:project:roles' },
        ),
      ).toEqual(['admin'])
    })
    it('reads the Zitadel metadata by default', () => {
      expect(
        extractProviderRoles(
          { 'urn:zitadel:iam:user:metadata': { roles: btoa('admin,editor') } },
          { source: 'zitadel-metadata' },
        ),
      ).toEqual(['admin', 'editor'])
    })
    it('returns nothing for the claim source without a claim', () => {
      expect(extractProviderRoles({ roles: ['admin'] }, { source: 'claim' })).toEqual([])
    })
  })
})
