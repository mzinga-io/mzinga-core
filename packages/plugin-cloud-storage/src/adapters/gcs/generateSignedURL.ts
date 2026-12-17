import type { Storage } from '@google-cloud/storage'

import path from 'path'

import type { GenerateSignedURL } from '../../types'

interface Args {
  bucket: string
  getStorageClient: () => Storage
}

/**
 * V4 signed URL for reading the object.
 *
 * With a service account key file, signing happens locally. With Application Default
 * Credentials (e.g. GKE Workload Identity) the client calls the IAM Credentials
 * `signBlob` API, so the service account needs `iam.serviceAccounts.signBlob` on itself
 * (role `roles/iam.serviceAccountTokenCreator`).
 *
 * With @google-cloud/storage v7 and later the URL uses the client's `apiEndpoint` (path style),
 * so a custom endpoint is honoured. v6 always signs for https://storage.googleapis.com.
 */
export const getGenerateSignedURL =
  ({ bucket, getStorageClient }: Args): GenerateSignedURL =>
  async ({ contentDisposition, expiresIn, filename, prefix = '' }) => {
    const [url] = await getStorageClient()
      .bucket(bucket)
      .file(path.posix.join(prefix, filename))
      .getSignedUrl({
        action: 'read',
        expires: Date.now() + expiresIn * 1000,
        version: 'v4',
        ...(contentDisposition ? { responseDisposition: contentDisposition } : {}),
      })

    return url
  }
