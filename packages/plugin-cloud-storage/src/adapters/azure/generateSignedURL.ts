import type {
  BlobSASSignatureValues,
  BlobServiceClient,
  ContainerClient,
  StorageSharedKeyCredential,
  UserDelegationKey,
} from '@azure/storage-blob'

import {
  BlobSASPermissions,
  SASProtocol,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob'
import path from 'path'

import type { GenerateSignedURL } from '../../types'

interface Args {
  getServiceClient: () => BlobServiceClient
  getStorageClient: () => ContainerClient
}

// Start the SAS a few minutes in the past to tolerate clock skew between hosts.
const CLOCK_SKEW_MS = 5 * 60 * 1000
// Reuse a user delegation key for at least a day, so most requests need no extra round trip.
const DELEGATION_KEY_MIN_LIFETIME_MS = 24 * 60 * 60 * 1000
// Azure caps user delegation keys at 7 days.
const DELEGATION_KEY_MAX_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

const isSharedKeyCredential = (credential: unknown): credential is StorageSharedKeyCredential =>
  typeof (credential as StorageSharedKeyCredential)?.computeHMACSHA256 === 'function' &&
  typeof (credential as StorageSharedKeyCredential)?.accountName === 'string'

const isTokenCredential = (credential: unknown): boolean =>
  typeof (credential as { getToken?: unknown })?.getToken === 'function'

/**
 * Read-only blob SAS URL.
 *
 * - Account key (connection string with AccountKey, or StorageSharedKeyCredential):
 *   service SAS, signed locally.
 * - TokenCredential (managed identity, workload identity, service principal):
 *   user delegation SAS. The identity needs the "Storage Blob Delegator" role
 *   (or "Storage Blob Data Contributor/Reader") on the storage account.
 * - Anonymous / SAS connection strings cannot sign new URLs.
 */
export const getGenerateSignedURL = ({
  getServiceClient,
  getStorageClient,
}: Args): GenerateSignedURL => {
  let cachedDelegationKey: UserDelegationKey | null = null

  const getUserDelegationKey = async (sasExpiresOn: Date): Promise<UserDelegationKey> => {
    if (
      cachedDelegationKey &&
      cachedDelegationKey.signedExpiresOn.getTime() >= sasExpiresOn.getTime()
    ) {
      return cachedDelegationKey
    }

    const now = Date.now()
    const keyExpiresOn = new Date(
      Math.min(
        Math.max(sasExpiresOn.getTime(), now + DELEGATION_KEY_MIN_LIFETIME_MS),
        now + DELEGATION_KEY_MAX_LIFETIME_MS,
      ),
    )

    cachedDelegationKey = await getServiceClient().getUserDelegationKey(
      new Date(now - CLOCK_SKEW_MS),
      keyExpiresOn,
    )
    return cachedDelegationKey
  }

  return async ({ contentDisposition, expiresIn, filename, prefix = '' }) => {
    const containerClient = getStorageClient()
    const blobName = path.posix.join(prefix, filename)
    const blobClient = containerClient.getBlobClient(blobName)

    const now = Date.now()
    const expiresOn = new Date(now + expiresIn * 1000)

    const sasValues: BlobSASSignatureValues = {
      blobName,
      containerName: containerClient.containerName,
      expiresOn,
      permissions: BlobSASPermissions.parse('r'),
      // Allow plain HTTP only when the account itself is served over HTTP (e.g. Azurite).
      protocol: blobClient.url.startsWith('https:') ? SASProtocol.Https : SASProtocol.HttpsAndHttp,
      startsOn: new Date(now - CLOCK_SKEW_MS),
      ...(contentDisposition ? { contentDisposition } : {}),
    }

    const { credential } = blobClient

    if (isSharedKeyCredential(credential)) {
      const sas = generateBlobSASQueryParameters(sasValues, credential).toString()
      return `${blobClient.url}?${sas}`
    }

    if (isTokenCredential(credential)) {
      const serviceClient = getServiceClient()
      const delegationKey = await getUserDelegationKey(expiresOn)
      const sas = generateBlobSASQueryParameters(
        sasValues,
        delegationKey,
        serviceClient.accountName,
      ).toString()
      return `${blobClient.url}?${sas}`
    }

    throw new Error(
      'Azure signed URLs need an account key (connection string with AccountKey, or StorageSharedKeyCredential) or a TokenCredential for a user delegation SAS.',
    )
  }
}
