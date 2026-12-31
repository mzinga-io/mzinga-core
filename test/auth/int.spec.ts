import { randomUUID as uuid } from 'crypto'
// graphql-request 7 is an ES module with a CommonJS build; TypeScript 5.2 reports TS1479.
// @ts-ignore TS1479
import { GraphQLClient } from 'graphql-request'
import { jwtDecode } from 'jwt-decode'

import type { User } from '../../packages/mzinga/src/auth'

import payload from '../../packages/mzinga/src'
import configPromise from '../auth/config'
import { devUser } from '../credentials'
import { initPayloadTest } from '../helpers/configHelpers'
import { apiKeysSlug, authEvents, namedSaveToJWTValue, saveToJWTKey, slug } from './shared'

let apiUrl
let client: GraphQLClient

const headers = {
  'Content-Type': 'application/json',
}

const { email, password } = devUser

describe('Auth', () => {
  beforeAll(async () => {
    const { serverURL } = await initPayloadTest({ __dirname, init: { local: false } })
    apiUrl = `${serverURL}/api`
    const config = await configPromise
    const url = `${serverURL}${config.routes.api}${config.routes.graphQL}`
    client = new GraphQLClient(url)
  })

  afterAll(async () => {
    if (typeof payload.db.destroy === 'function') {
      await payload.db.destroy(payload)
    }
  })

  describe('GraphQL - admin user', () => {
    let token
    let user
    beforeAll(async () => {
      // language=graphQL
      const query = `mutation {
          loginUser(email: "${devUser.email}", password: "${devUser.password}") {
              token
              user {
                  id
                  email
              }
          }
      }`
      const response = await client.request(query)
      user = response.loginUser.user
      token = response.loginUser.token
    })

    it('should login', async () => {
      expect(user.id).toBeDefined()
      expect(user.email).toEqual(devUser.email)
      expect(token).toBeDefined()
    })

    it('should have fields saved to JWT', async () => {
      const decoded = jwtDecode<User>(token)
      const { collection, email: jwtEmail, exp, iat, roles } = decoded

      expect(jwtEmail).toBeDefined()
      expect(collection).toEqual('users')
      expect(Array.isArray(roles)).toBeTruthy()
      expect(iat).toBeDefined()
      expect(exp).toBeDefined()
    })
  })

  describe('REST - admin user', () => {
    beforeAll(async () => {
      await fetch(`${apiUrl}/${slug}/first-register`, {
        body: JSON.stringify({
          email,
          password,
        }),
        headers,
        method: 'post',
      })
    })

    it('should prevent registering a new first user', async () => {
      const response = await fetch(`${apiUrl}/${slug}/first-register`, {
        body: JSON.stringify({
          email: 'thisuser@shouldbeprevented.com',
          password: 'get-out',
        }),
        headers,
        method: 'post',
      })

      expect(response.status).toBe(403)
    })

    it('should login a user successfully', async () => {
      const response = await fetch(`${apiUrl}/${slug}/login`, {
        body: JSON.stringify({
          email,
          password,
        }),
        headers,
        method: 'post',
      })

      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.token).toBeDefined()
    })

    describe('logged in', () => {
      let token: string | undefined
      let loggedInUser: User | undefined

      beforeAll(async () => {
        const response = await fetch(`${apiUrl}/${slug}/login`, {
          body: JSON.stringify({
            email,
            password,
          }),
          headers,
          method: 'post',
        })

        const data = await response.json()
        token = data.token
        loggedInUser = data.user
      })

      it('should allow a user to change password without returning password', async () => {
        const result = await payload.update({
          id: loggedInUser.id,
          collection: slug,
          data: {
            password: 'test',
          },
        })

        expect(result.id).toStrictEqual(loggedInUser.id)
        expect(result.password).toBeUndefined()
      })

      it('should return a logged in user from /me', async () => {
        const response = await fetch(`${apiUrl}/${slug}/me`, {
          headers: {
            ...headers,
            Authorization: `JWT ${token}`,
          },
        })

        const data = await response.json()

        expect(response.status).toBe(200)
        expect(data.user.email).toBeDefined()
      })

      it('marks only answers to logged-in callers as private', async () => {
        const url = `${apiUrl}/${slug}/me`
        const cacheControl = async (requestHeaders: Record<string, string>) =>
          (await fetch(url, { headers: requestHeaders })).headers.get('cache-control')

        expect(await cacheControl({ Authorization: `JWT ${token}` })).toBe('private, no-cache')
        expect(
          await cacheControl({ Cookie: `${payload.config.cookiePrefix}-token=${token}` }),
        ).toBe('private, no-cache')
        expect(await cacheControl({})).toBeNull()
        expect(await cacheControl({ Authorization: 'JWT invalid' })).toBeNull()
      })

      it('should have fields saved to JWT', async () => {
        const decoded = jwtDecode<User>(token)
        const {
          collection,
          email: jwtEmail,
          exp,
          iat,
          roles,
          [saveToJWTKey]: customJWTPropertyKey,
          tabLiftedSaveToJWT,
          unnamedTabSaveToJWTFalse,
          'x-lifted-from-group': liftedFromGroup,
          'x-tab-field': unnamedTabSaveToJWTString,
        } = decoded

        const group = decoded['x-group'] as Record<string, unknown>
        const tab = decoded.saveToJWTTab as Record<string, unknown>
        const tabString = decoded['tab-test'] as Record<string, unknown>

        expect(jwtEmail).toBeDefined()
        expect(collection).toEqual('users')
        expect(collection).toEqual('users')
        expect(Array.isArray(roles)).toBeTruthy()
        // 'x-custom-jwt-property-name': 'namedSaveToJWT value'
        expect(customJWTPropertyKey).toEqual(namedSaveToJWTValue)
        expect(group).toBeDefined()
        expect(group['x-test']).toEqual('nested property')
        expect(group.saveToJWTFalse).toBeUndefined()
        expect(liftedFromGroup).toEqual('lifted from group')
        expect(tabLiftedSaveToJWT).toEqual('lifted from unnamed tab')
        expect(tab['x-field']).toEqual('yes')
        expect(tabString.includedByDefault).toEqual('yes')
        expect(unnamedTabSaveToJWTString).toEqual('text')
        expect(unnamedTabSaveToJWTFalse).toBeUndefined()
        expect(iat).toBeDefined()
        expect(exp).toBeDefined()
      })

      it('should allow authentication with an API key with useAPIKey', async () => {
        const apiKey = '0123456789ABCDEFGH'

        const user = await payload.create({
          collection: slug,
          data: {
            apiKey,
            email: 'dev@example.com',
            password: 'test',
          },
        })

        const response = await fetch(`${apiUrl}/${slug}/me`, {
          headers: {
            ...headers,
            Authorization: `${slug} API-Key ${user?.apiKey}`,
          },
        })

        const data = await response.json()

        expect(response.status).toBe(200)
        expect(data.user.email).toBeDefined()
        expect(data.user.apiKey).toStrictEqual(apiKey)
      })

      it('should give each login and each renewal a token of its own', async () => {
        const login = async () => {
          const response = await fetch(`${apiUrl}/${slug}/login`, {
            body: JSON.stringify({ email, password }),
            headers,
            method: 'post',
          })
          return (await response.json()).token as string
        }
        const renew = async () => {
          const response = await fetch(`${apiUrl}/${slug}/refresh-token`, {
            headers: { Authorization: `JWT ${token}` },
            method: 'post',
          })
          return (await response.json()).refreshedToken as string
        }

        const tokens = await Promise.all([login(), login(), login(), renew(), renew(), renew()])

        expect(tokens.every(Boolean)).toBe(true)
        expect(new Set(tokens).size).toBe(tokens.length)
      })

      it('should refresh a token and reset its expiration', async () => {
        const response = await fetch(`${apiUrl}/${slug}/refresh-token`, {
          headers: {
            Authorization: `JWT ${token}`,
          },
          method: 'post',
        })

        const data = await response.json()

        expect(response.status).toBe(200)
        expect(data.refreshedToken).toBeDefined()
      })

      it('should refresh a token and receive an up-to-date user', async () => {
        expect(loggedInUser?.custom).toBe('Hello, world!')

        await payload.update({
          id: loggedInUser?.id || '',
          collection: slug,
          data: {
            custom: 'Goodbye, world!',
          },
        })

        const response = await fetch(`${apiUrl}/${slug}/refresh-token`, {
          headers: {
            Authorization: `JWT ${token}`,
          },
          method: 'post',
        })

        const data = await response.json()

        expect(response.status).toBe(200)
        expect(data.user.custom).toBe('Goodbye, world!')
      })

      it('should allow a user to be created', async () => {
        const response = await fetch(`${apiUrl}/${slug}`, {
          body: JSON.stringify({
            email: 'name@test.com',
            password,
            roles: ['editor'],
          }),
          headers: {
            Authorization: `JWT ${token}`,
            'Content-Type': 'application/json',
          },
          method: 'post',
        })

        const data = await response.json()

        expect(response.status).toBe(201)
        expect(data).toHaveProperty('message')
        expect(data).toHaveProperty('doc')

        const { doc } = data

        expect(doc).toHaveProperty('email')
        expect(doc).toHaveProperty('createdAt')
        expect(doc).toHaveProperty('roles')
      })

      it('should allow verification of a user', async () => {
        const emailToVerify = 'verify@me.com'
        const response = await fetch(`${apiUrl}/public-users`, {
          body: JSON.stringify({
            email: emailToVerify,
            password,
            roles: ['editor'],
          }),
          headers: {
            Authorization: `JWT ${token}`,
            'Content-Type': 'application/json',
          },
          method: 'post',
        })

        expect(response.status).toBe(201)

        const userResult = await payload.find({
          collection: 'public-users',
          limit: 1,
          showHiddenFields: true,
          where: {
            email: {
              equals: emailToVerify,
            },
          },
        })

        const { _verificationToken, _verified } = userResult.docs[0]

        expect(_verified).toBe(false)
        expect(_verificationToken).toBeDefined()

        const verificationResponse = await fetch(
          `${apiUrl}/public-users/verify/${_verificationToken}`,
          {
            headers: {
              'Content-Type': 'application/json',
            },
            method: 'post',
          },
        )

        expect(verificationResponse.status).toBe(200)

        const afterVerifyResult = await payload.find({
          collection: 'public-users',
          limit: 1,
          showHiddenFields: true,
          where: {
            email: {
              equals: emailToVerify,
            },
          },
        })

        const { _verificationToken: afterToken, _verified: afterVerified } =
          afterVerifyResult.docs[0]
        expect(afterVerified).toBe(true)
        expect(afterToken).toBeNull()
      })

      describe('User Preferences', () => {
        const key = 'test'
        const property = 'store'
        let data

        beforeAll(async () => {
          const response = await fetch(`${apiUrl}/payload-preferences/${key}`, {
            body: JSON.stringify({
              value: { property },
            }),
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'post',
          })
          data = await response.json()
        })

        it('should create', async () => {
          expect(data.doc.key).toStrictEqual(key)
          expect(data.doc.value.property).toStrictEqual(property)
        })

        it('should read', async () => {
          const response = await fetch(`${apiUrl}/payload-preferences/${key}`, {
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'get',
          })
          data = await response.json()
          expect(data.key).toStrictEqual(key)
          expect(data.value.property).toStrictEqual(property)
        })

        it('should update', async () => {
          const response = await fetch(`${apiUrl}/payload-preferences/${key}`, {
            body: JSON.stringify({
              value: { property: 'updated', property2: 'test' },
            }),
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'post',
          })

          data = await response.json()

          const result = await payload.find({
            collection: 'payload-preferences',
            depth: 0,
            where: {
              key: { equals: key },
            },
          })

          expect(data.doc.key).toStrictEqual(key)
          expect(data.doc.value.property).toStrictEqual('updated')
          expect(data.doc.value.property2).toStrictEqual('test')

          expect(result.docs).toHaveLength(1)
        })

        it('should delete', async () => {
          const response = await fetch(`${apiUrl}/payload-preferences/${key}`, {
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'delete',
          })

          data = await response.json()

          const result = await payload.find({
            collection: 'payload-preferences',
            depth: 0,
            where: {
              key: { equals: key },
            },
          })

          expect(result.docs).toHaveLength(0)
        })
      })

      describe('Account Locking', () => {
        const userEmail = 'lock@me.com'

        const tryLogin = async () => {
          await fetch(`${apiUrl}/${slug}/login`, {
            body: JSON.stringify({
              email: userEmail,
              password: 'bad',
            }),
            headers: {
              'Content-Type': 'application/json',
            },
            method: 'post',
          })
          // expect(loginRes.status).toEqual(401);
        }

        beforeAll(async () => {
          const response = await fetch(`${apiUrl}/${slug}/login`, {
            body: JSON.stringify({
              email,
              password,
            }),
            headers,
            method: 'post',
          })

          const data = await response.json()
          token = data.token

          // New user to lock
          await fetch(`${apiUrl}/${slug}`, {
            body: JSON.stringify({
              email: userEmail,
              password,
            }),
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'post',
          })
        })

        it('should lock the user after too many attempts', async () => {
          await tryLogin()
          await tryLogin()
          await tryLogin() // Let it call multiple times, therefore the unlock condition has no bug.

          const userResult = await payload.find({
            collection: slug,
            limit: 1,
            showHiddenFields: true,
            where: {
              email: {
                equals: userEmail,
              },
            },
          })

          const { lockUntil, loginAttempts } = userResult.docs[0]

          expect(loginAttempts).toBe(2)
          expect(lockUntil).toBeDefined()
        })

        it('should unlock account once lockUntil period is over', async () => {
          // Lock user
          await tryLogin()
          await tryLogin()

          const loginAfterLimit = await fetch(`${apiUrl}/${slug}/login`, {
            body: JSON.stringify({
              email: userEmail,
              password,
            }),
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'post',
          }).then((res) => res.json())

          expect(loginAfterLimit.errors.length).toBeGreaterThan(0)

          const lockedUser = await payload.find({
            showHiddenFields: true,
            collection: slug,
            where: {
              email: {
                equals: userEmail,
              },
            },
          })

          expect(lockedUser.docs[0].loginAttempts).toBe(2)
          expect(lockedUser.docs[0].lockUntil).toBeDefined()

          const manuallyReleaseLock = new Date(Date.now() - 605 * 1000)
          const userLockElapsed = await payload.update({
            showHiddenFields: true,
            collection: slug,
            data: {
              lockUntil: manuallyReleaseLock,
            },
            where: {
              email: {
                equals: userEmail,
              },
            },
          })

          expect(userLockElapsed.docs[0].lockUntil).toEqual(manuallyReleaseLock.toISOString())

          // login
          await fetch(`${apiUrl}/${slug}/login`, {
            body: JSON.stringify({
              email: userEmail,
              password,
            }),
            headers: {
              Authorization: `JWT ${token}`,
              'Content-Type': 'application/json',
            },
            method: 'post',
          })

          const userResult = await payload.find({
            collection: slug,
            limit: 1,
            showHiddenFields: true,
            where: {
              email: {
                equals: userEmail,
              },
            },
          })

          const { lockUntil, loginAttempts } = userResult.docs[0]

          expect(loginAttempts).toBe(0)
          expect(lockUntil).toBeNull()
        })

        it('should not add up failed attempts across successful logins', async () => {
          const login = () =>
            fetch(`${apiUrl}/${slug}/login`, {
              body: JSON.stringify({ email: userEmail, password }),
              headers: { 'Content-Type': 'application/json' },
              method: 'post',
            })
          const attempts = async () => {
            const { docs } = await payload.find({
              collection: slug,
              showHiddenFields: true,
              where: { email: { equals: userEmail } },
            })
            return docs[0].loginAttempts
          }

          // As many failures as the limit (2), but never two in a row.
          for (let i = 0; i < 2; i += 1) {
            await tryLogin()
            expect(await attempts()).toBe(1)
            expect((await login()).status).toBe(200)
            expect(await attempts()).toBe(0)
          }
        })

        describe('at the same moment', () => {
          const post = (path: string, body: unknown) =>
            fetch(`${apiUrl}/${slug}/${path}`, {
              body: JSON.stringify(body),
              headers: { 'Content-Type': 'application/json' },
              method: 'post',
            })
          const together = async (count: number, tried: string) =>
            (
              await Promise.all(
                Array.from({ length: count }, () =>
                  post('login', { email: userEmail, password: tried }),
                ),
              )
            ).map(({ status }) => status)
          const stored = async () =>
            (
              await payload.find({
                collection: slug,
                showHiddenFields: true,
                where: { email: { equals: userEmail } },
              })
            ).docs[0]
          const store = async (data: Record<string, unknown>) =>
            payload.update({ id: (await stored()).id, collection: slug, data })

          it('should answer every login', async () => {
            await store({ lockUntil: null, loginAttempts: 1 })
            expect(await together(8, password)).toEqual(Array(8).fill(200))
            expect((await stored()).loginAttempts).toBe(0)
          })

          it('should keep the number of attempts right', async () => {
            await store({ lockUntil: null, loginAttempts: 0 })
            const statuses = await together(8, 'bad')
            // Those that arrive after the lock are refused as locked, and don't count
            const counted = statuses.filter((status) => status === 401).length
            expect(statuses.filter((status) => status >= 500)).toEqual([])
            expect(counted).toBeGreaterThanOrEqual(2)

            const { lockUntil, loginAttempts } = await stored()
            expect(loginAttempts).toBeGreaterThanOrEqual(2)
            expect(new Date(lockUntil as string).getTime()).toBeGreaterThan(Date.now())
            expect((await together(1, password))[0]).not.toBe(200)
          })

          it('should start again after a lock that is over', async () => {
            await store({ lockUntil: new Date(Date.now() - 1000), loginAttempts: 2 })
            const statuses = await together(4, 'bad')
            expect(statuses.filter((status) => status >= 500)).toEqual([])
            expect(new Date((await stored()).lockUntil as string).getTime()).toBeGreaterThan(
              Date.now(),
            )
            await store({ lockUntil: null, loginAttempts: 0 })
          })
        })
      })
    })

    describe('afterAuthEvent hook', () => {
      const account = 'events@example.test'
      let id
      const post = (path: string, body: unknown, extra = {}) =>
        fetch(`${apiUrl}/${slug}/${path}`, {
          body: JSON.stringify(body),
          headers: { ...headers, ...extra },
          method: 'post',
        })
      const known = (event: string, more = {}) => ({
        caller: undefined,
        event,
        method: 'password',
        reason: undefined,
        user: { id, collection: slug, email: account },
        ...more,
      })

      beforeAll(async () => {
        ;({ id } = await payload.create({
          collection: slug,
          data: { email: account, password },
        }))
      })
      beforeEach(() => {
        authEvents.length = 0
      })

      it('reports logins and logouts', async () => {
        const { token } = await (await post('login', { email: account, password })).json()
        expect(authEvents).toEqual([known('login', { caller: id })])
        await post('logout', {}, { Authorization: `JWT ${token}` })
        expect(authEvents[1]).toEqual(known('logout', { caller: id }))
      })

      it('reports refused logins with the reason, and never with secrets', async () => {
        expect((await post('login', { email: 'nobody@example.test', password })).status).toBe(401)
        expect(authEvents).toEqual([
          known('loginFailed', { reason: 'unknown-account', user: null }),
        ])
        for (let i = 0; i < 3; i += 1) await post('login', { email: account, password: 'wrong' })
        expect(authEvents.slice(1)).toEqual([
          known('loginFailed', { reason: 'wrong-password' }),
          known('loginFailed', { reason: 'wrong-password' }),
          known('loginFailed', { reason: 'locked' }),
        ])
      })

      it('reports an unlocked account', async () => {
        await payload.unlock({ collection: slug, data: { email: account }, overrideAccess: true })
        expect(authEvents).toEqual([known('accountUnlocked')])
      })

      it('reports a password reset', async () => {
        const token = await payload.forgotPassword({
          collection: slug,
          data: { email: account },
          disableEmail: true,
        })
        await payload.resetPassword({
          collection: slug,
          data: { password, token },
          overrideAccess: true,
        })
        expect(authEvents).toEqual([known('passwordResetRequested'), known('passwordReset')])
      })

      it('answers a refused login as such when a hook fails', async () => {
        await expect(
          payload.login({
            collection: slug,
            context: { failAuthEventHook: true },
            data: { email: 'nobody@example.test', password },
          }),
        ).rejects.toThrow('The email or password provided is incorrect.')
        expect(authEvents).toHaveLength(1)
      })
    })

    it('should allow forgot-password by email', async () => {
      // TODO: Spy on payload sendEmail function
      const response = await fetch(`${apiUrl}/${slug}/forgot-password`, {
        body: JSON.stringify({
          email,
        }),
        headers: {
          'Content-Type': 'application/json',
        },
        method: 'post',
      })

      // expect(mailSpy).toHaveBeenCalled();

      expect(response.status).toBe(200)
    })

    it('should leave the other fields as they are on forgot-password', async () => {
      const apiKey = uuid()
      const account = await payload.create({
        collection: slug,
        data: { apiKey, email: 'key@example.test', enableAPIKey: true, password },
      })
      const me = async () =>
        (
          await fetch(`${apiUrl}/${slug}/me`, {
            headers: { ...headers, Authorization: `${slug} API-Key ${apiKey}` },
          })
        ).json()
      expect((await me()).user?.id).toBe(account.id)

      const token = await payload.forgotPassword({
        collection: slug,
        data: { email: 'key@example.test' },
        disableEmail: true,
      })
      expect((await me()).user?.id).toBe(account.id)

      await payload.resetPassword({
        collection: slug,
        data: { password, token },
        overrideAccess: true,
      })
      expect((await me()).user?.id).toBe(account.id)
    })

    it('should allow reset password', async () => {
      const token = await payload.forgotPassword({
        collection: 'users',
        data: {
          email: devUser.email,
        },
        disableEmail: true,
      })

      const result = await payload
        .resetPassword({
          collection: 'users',
          data: {
            password: devUser.password,
            token,
          },
          overrideAccess: true,
        })
        .catch((e) => console.error(e))

      expect(result).toBeTruthy()
    })

    it('should enforce access control on the me route', async () => {
      const user = await payload.create({
        collection: slug,
        data: {
          adminOnlyField: 'admin secret',
          email: 'insecure@me.com',
          password: 'test',
          roles: ['admin'],
        },
      })

      const response = await fetch(`${apiUrl}/${slug}/login`, {
        body: JSON.stringify({
          email: 'insecure@me.com',
          password: 'test',
        }),
        headers,
        method: 'post',
      })

      const data = await response.json()
      const adminMe = await fetch(`${apiUrl}/${slug}/me`, {
        headers: {
          Authorization: `JWT ${data.token}`,
        },
      }).then((res) => res.json())
      expect(adminMe.user.adminOnlyField).toEqual('admin secret')

      await payload.update({
        id: user?.id || '',
        collection: slug,
        data: {
          roles: ['editor'],
        },
      })

      const editorMe = await fetch(`${apiUrl}/${slug}/me`, {
        headers: {
          Authorization: `JWT ${adminMe?.token}`,
        },
      }).then((res) => res.json())
      expect(editorMe.user.adminOnlyField).toBeUndefined()
    })

    it('should not allow refreshing an invalid token', async () => {
      const response = await fetch(`${apiUrl}/${slug}/refresh-token`, {
        body: JSON.stringify({
          token: 'INVALID',
        }),
        headers,
        method: 'post',
      })

      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.token).toBeUndefined()
    })
  })

  describe('API Key', () => {
    it('should authenticate via the correct API key user', async () => {
      const usersQuery = await payload.find({
        collection: 'api-keys',
      })

      const [user1, user2] = usersQuery.docs

      const success = await fetch(`${apiUrl}/api-keys/${user2.id}`, {
        headers: {
          Authorization: `api-keys API-Key ${user2.apiKey}`,
          'Content-Type': 'application/json',
        },
      }).then((res) => res.json())

      expect(success.apiKey).toStrictEqual(user2.apiKey)

      const fail = await fetch(`${apiUrl}/api-keys/${user1.id}`, {
        headers: {
          Authorization: `api-keys API-Key ${user2.apiKey}`,
          'Content-Type': 'application/json',
        },
      })

      expect(fail.status).toStrictEqual(404)
    })

    it('should not remove an API key from a user when updating other fields', async () => {
      const apiKey = uuid()
      const user = await payload.create({
        collection: 'api-keys',
        data: {
          apiKey,
          enableAPIKey: true,
        },
      })

      const updatedUser = await payload.update({
        id: user.id,
        collection: 'api-keys',
        data: {
          enableAPIKey: true,
        },
      })

      const userResult = await payload.find({
        collection: 'api-keys',
        where: {
          id: {
            equals: user.id,
          },
        },
      })

      expect(updatedUser.apiKey).toStrictEqual(user.apiKey)
      expect(userResult.docs[0].apiKey).toStrictEqual(user.apiKey)
    })

    it('should disable api key after updating apiKey: null', async () => {
      const apiKey = uuid()
      const user = await payload.create({
        collection: apiKeysSlug,
        data: {
          apiKey,
          enableAPIKey: true,
        },
      })

      const updatedUser = await payload.update({
        id: user.id,
        collection: apiKeysSlug,
        data: {
          apiKey: null,
        },
      })

      // use the api key in a fetch to assert that it is disabled
      const response = await fetch(`${apiUrl}/${apiKeysSlug}/me`, {
        headers: {
          ...headers,
          Authorization: `${apiKeysSlug} API-Key ${apiKey}`,
        },
      }).then((res) => res.json())

      expect(updatedUser.apiKey).toBeNull()
      expect(response.user).toBeNull()
    })

    it('should disable api key after updating with enableAPIKey:false', async () => {
      const apiKey = uuid()
      const user = await payload.create({
        collection: apiKeysSlug,
        data: {
          apiKey,
          enableAPIKey: true,
        },
      })

      const updatedUser = await payload.update({
        id: user.id,
        collection: apiKeysSlug,
        data: {
          enableAPIKey: false,
        },
      })

      // use the api key in a fetch to assert that it is disabled
      const response = await fetch(`${apiUrl}/${apiKeysSlug}/me`, {
        headers: {
          ...headers,
          Authorization: `${apiKeysSlug} API-Key ${apiKey}`,
        },
      }).then((res) => res.json())

      expect(updatedUser.apiKey).toStrictEqual(apiKey)
      expect(response.user).toBeNull()
    })
  })
})
