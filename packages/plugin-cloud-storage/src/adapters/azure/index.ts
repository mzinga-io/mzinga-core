import type { TokenCredential } from '@azure/core-http'
import type {
  AnonymousCredential,
  ContainerClient,
  PublicAccessType,
  StorageSharedKeyCredential,
} from '@azure/storage-blob'

import { BlobServiceClient } from '@azure/storage-blob'

import type { Adapter, GeneratedAdapter } from '../../types'

import { getGenerateSignedURL } from './generateSignedURL'
import { getGenerateURL } from './generateURL'
import { getHandleDelete } from './handleDelete'
import { getHandleUpload } from './handleUpload'
import { getHandler } from './staticHandler'
import { extendWebpackConfig } from './webpack'

export interface Args {
  allowContainerCreate: boolean
  baseURL: string
  /**
   * Connection string, or the account URL (https://<account>.blob.core.windows.net)
   * when `credential` is passed.
   */
  connectionString: string
  /**
   * Public access level used when `allowContainerCreate` creates the container.
   * `private` blocks anonymous reads, so files are only reachable through the
   * Mzinga API or signed URLs.
   *
   * Default: `blob` (anonymous read access to blobs, kept for backward compatibility)
   */
  containerAccess?: 'private' | PublicAccessType
  containerName: string
  credential?: AnonymousCredential | StorageSharedKeyCredential | TokenCredential
}

export const azureBlobStorageAdapter = ({
  allowContainerCreate,
  baseURL,
  connectionString,
  containerAccess = 'blob',
  containerName,
  credential,
}: Args): Adapter => {
  let serviceClient: BlobServiceClient | null = null
  let storageClient: ContainerClient | null = null

  const getServiceClient = (): BlobServiceClient => {
    if (serviceClient) return serviceClient
    serviceClient = credential
      ? new BlobServiceClient(connectionString, credential)
      : BlobServiceClient.fromConnectionString(connectionString)
    return serviceClient
  }

  const getStorageClient = (): ContainerClient => {
    if (storageClient) return storageClient
    return (storageClient = getServiceClient().getContainerClient(containerName))
  }

  const createContainerIfNotExists = () => {
    getStorageClient().createIfNotExists(
      containerAccess === 'private' ? {} : { access: containerAccess },
    )
  }

  return ({ collection, prefix }): GeneratedAdapter => {
    return {
      generateSignedURL: getGenerateSignedURL({ getServiceClient, getStorageClient }),
      generateURL: getGenerateURL({ baseURL, containerName }),
      handleDelete: getHandleDelete({ collection, getStorageClient }),
      handleUpload: getHandleUpload({
        collection,
        getStorageClient,
        prefix,
      }),
      staticHandler: getHandler({ collection, getStorageClient }),
      webpack: extendWebpackConfig,
      ...(allowContainerCreate && { onInit: createContainerIfNotExists }),
    }
  }
}
