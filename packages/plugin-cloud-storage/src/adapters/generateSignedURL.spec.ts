// These tests sign URLs with fake, locally generated credentials.
// All three SDKs sign offline, so no cloud account or emulator is needed.
import { BlobServiceClient } from '@azure/storage-blob'
import { generateKeyPairSync } from 'crypto'

import { azureBlobStorageAdapter } from './azure'
import { gcsAdapter } from './gcs'
import { s3Adapter } from './s3'

// The AWS SDK reads AWS_ENDPOINT_URL from the environment (CI sets it for the
// LocalStack integration tests). These tests expect the default AWS endpoint.
const savedEndpoints = {
  AWS_ENDPOINT_URL: process.env.AWS_ENDPOINT_URL,
  AWS_ENDPOINT_URL_S3: process.env.AWS_ENDPOINT_URL_S3,
}
delete process.env.AWS_ENDPOINT_URL
delete process.env.AWS_ENDPOINT_URL_S3
afterAll(() => {
  for (const [name, value] of Object.entries(savedEndpoints)) {
    if (value !== undefined) process.env[name] = value
  }
})

const collection = { fields: [], slug: 'files', upload: {} }
const FAKE_AZURE_KEY = Buffer.from('not-a-real-key-not-a-real-key-00').toString('base64')
const DISPOSITION = `attachment; filename="a b.pdf"; filename*=UTF-8''a%20b.pdf`

describe('S3 generateSignedURL', () => {
  const adapter = s3Adapter({
    bucket: 'my-bucket',
    config: {
      credentials: { accessKeyId: 'AKIAFAKEFAKEFAKE', secretAccessKey: 'fake-secret' },
      region: 'eu-west-1',
    },
  })({ collection, prefix: 'tenant/files' })

  it('presigns a GetObject URL with the requested lifetime', async () => {
    const url = new URL(
      await adapter.generateSignedURL({
        collection,
        expiresIn: 300,
        filename: 'a b.pdf',
        prefix: 'tenant/files',
      }),
    )

    expect(url.hostname).toBe('my-bucket.s3.eu-west-1.amazonaws.com')
    expect(decodeURIComponent(url.pathname)).toBe('/tenant/files/a b.pdf')
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300')
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)
    expect(url.searchParams.has('response-content-disposition')).toBe(false)
  })

  it('adds the response content disposition', async () => {
    const url = new URL(
      await adapter.generateSignedURL({
        collection,
        contentDisposition: DISPOSITION,
        expiresIn: 60,
        filename: 'a b.pdf',
      }),
    )
    expect(url.searchParams.get('response-content-disposition')).toBe(DISPOSITION)
  })

  it('works with a path-style custom endpoint (MinIO, LocalStack)', async () => {
    const minio = s3Adapter({
      bucket: 'my-bucket',
      config: {
        credentials: { accessKeyId: 'minio', secretAccessKey: 'minio-secret' },
        endpoint: 'http://localhost:9000',
        forcePathStyle: true,
        region: 'us-east-1',
      },
    })({ collection })
    const url = new URL(
      await minio.generateSignedURL({ collection, expiresIn: 60, filename: 'x.txt' }),
    )
    expect(url.origin).toBe('http://localhost:9000')
    expect(url.pathname).toBe('/my-bucket/x.txt')
  })
})

describe('Azure generateSignedURL', () => {
  afterEach(() => jest.restoreAllMocks())

  it('creates a read-only HTTPS service SAS from an account key', async () => {
    const adapter = azureBlobStorageAdapter({
      allowContainerCreate: false,
      baseURL: 'https://testaccount.blob.core.windows.net',
      connectionString: `DefaultEndpointsProtocol=https;AccountName=testaccount;AccountKey=${FAKE_AZURE_KEY};EndpointSuffix=core.windows.net`,
      containerName: 'uploads',
    })({ collection })

    const url = new URL(
      await adapter.generateSignedURL({
        collection,
        contentDisposition: DISPOSITION,
        expiresIn: 300,
        filename: 'a b.pdf',
        prefix: 'tenant/files',
      }),
    )

    expect(url.origin).toBe('https://testaccount.blob.core.windows.net')
    expect(decodeURIComponent(url.pathname)).toBe('/uploads/tenant/files/a b.pdf')
    expect(url.searchParams.get('sp')).toBe('r')
    expect(url.searchParams.get('sr')).toBe('b')
    expect(url.searchParams.get('spr')).toBe('https')
    expect(url.searchParams.get('rscd')).toBe(DISPOSITION)
    expect(url.searchParams.get('sig')).toBeTruthy()

    const lifetime = Date.parse(url.searchParams.get('se')) - Date.now()
    expect(lifetime).toBeGreaterThan(290_000)
    expect(lifetime).toBeLessThanOrEqual(300_000)
  })

  it('allows HTTP only for HTTP endpoints such as Azurite', async () => {
    const adapter = azureBlobStorageAdapter({
      allowContainerCreate: false,
      baseURL: 'http://127.0.0.1:10000/devstoreaccount1',
      connectionString: `DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=${FAKE_AZURE_KEY};BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;`,
      containerName: 'uploads',
    })({ collection })

    const url = new URL(
      await adapter.generateSignedURL({ collection, expiresIn: 60, filename: 'x.txt' }),
    )
    expect(url.searchParams.get('spr')).toBe('https,http')
  })

  it('creates a user delegation SAS for token credentials and caches the key', async () => {
    const now = Date.now()
    const getUserDelegationKey = jest
      .spyOn(BlobServiceClient.prototype, 'getUserDelegationKey')
      .mockResolvedValue({
        signedExpiresOn: new Date(now + 24 * 60 * 60 * 1000),
        signedObjectId: '00000000-0000-0000-0000-000000000001',
        signedService: 'b',
        signedStartsOn: new Date(now - 60_000),
        signedTenantId: '00000000-0000-0000-0000-000000000002',
        signedVersion: '2020-02-10',
        value: FAKE_AZURE_KEY,
      } as any)

    const adapter = azureBlobStorageAdapter({
      allowContainerCreate: false,
      baseURL: 'https://testaccount.blob.core.windows.net',
      connectionString: 'https://testaccount.blob.core.windows.net',
      containerName: 'uploads',
      credential: { getToken: jest.fn() } as any,
    })({ collection })

    const first = new URL(
      await adapter.generateSignedURL({ collection, expiresIn: 300, filename: 'x.txt' }),
    )
    await adapter.generateSignedURL({ collection, expiresIn: 600, filename: 'y.txt' })

    expect(getUserDelegationKey).toHaveBeenCalledTimes(1)
    expect(first.searchParams.get('skoid')).toBe('00000000-0000-0000-0000-000000000001')
    expect(first.searchParams.get('sp')).toBe('r')
    expect(first.searchParams.get('sig')).toBeTruthy()
  })

  it('refuses to sign with a SAS-only connection string', async () => {
    const adapter = azureBlobStorageAdapter({
      allowContainerCreate: false,
      baseURL: 'https://testaccount.blob.core.windows.net',
      connectionString:
        'BlobEndpoint=https://testaccount.blob.core.windows.net/;SharedAccessSignature=sv=2020-02-10&sig=fake',
      containerName: 'uploads',
    })({ collection })

    await expect(
      adapter.generateSignedURL({ collection, expiresIn: 60, filename: 'x.txt' }),
    ).rejects.toThrow(/account key .* or a TokenCredential/)
  })
})

describe('GCS generateSignedURL', () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
    publicKeyEncoding: { format: 'pem', type: 'spki' },
  })

  const adapter = gcsAdapter({
    bucket: 'my-bucket',
    options: {
      credentials: {
        client_email: 'mzinga@test-project.iam.gserviceaccount.com',
        private_key: privateKey,
      },
      projectId: 'test-project',
    },
  })({ collection })

  it('creates a V4 read URL with the requested lifetime and disposition', async () => {
    const url = new URL(
      await adapter.generateSignedURL({
        collection,
        contentDisposition: DISPOSITION,
        expiresIn: 300,
        filename: 'a b.pdf',
        prefix: 'tenant/files',
      }),
    )

    expect(url.hostname).toBe('storage.googleapis.com')
    expect(decodeURIComponent(url.pathname)).toBe('/my-bucket/tenant/files/a b.pdf')
    expect(url.searchParams.get('X-Goog-Algorithm')).toBe('GOOG4-RSA-SHA256')
    expect(url.searchParams.get('X-Goog-Expires')).toBe('300')
    expect(url.searchParams.get('response-content-disposition')).toBe(DISPOSITION)
    expect(url.searchParams.get('X-Goog-Signature')).toMatch(/^[0-9a-f]+$/)
  })

  it('signs for a custom apiEndpoint (emulators, private endpoints)', async () => {
    const custom = gcsAdapter({
      bucket: 'my-bucket',
      options: {
        apiEndpoint: 'http://localhost:4443',
        credentials: {
          client_email: 'mzinga@test-project.iam.gserviceaccount.com',
          private_key: privateKey,
        },
        projectId: 'test-project',
      },
    })({ collection })

    const url = new URL(
      await custom.generateSignedURL({ collection, expiresIn: 60, filename: 'x.txt' }),
    )
    expect(url.origin).toBe('http://localhost:4443')
    expect(url.pathname).toBe('/my-bucket/x.txt')
    expect(url.searchParams.get('X-Goog-Signature')).toBeTruthy()
  })
})
