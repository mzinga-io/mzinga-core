import type * as AWS from '@aws-sdk/client-s3'

import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import path from 'path'

import type { GenerateSignedURL } from '../../types'

interface Args {
  bucket: string
  getStorageClient: () => AWS.S3
}

/**
 * Presigns a GetObject request (SigV4). Signing happens locally, without a call to S3.
 *
 * When the client uses temporary credentials (IAM role, IRSA, SSO), the URL also
 * stops working when those credentials expire, even if `expiresIn` is longer.
 */
export const getGenerateSignedURL =
  ({ bucket, getStorageClient }: Args): GenerateSignedURL =>
  async ({ contentDisposition, expiresIn, filename, prefix = '' }) => {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: path.posix.join(prefix, filename),
      ...(contentDisposition ? { ResponseContentDisposition: contentDisposition } : {}),
    })

    return getSignedUrl(getStorageClient(), command, { expiresIn })
  }
