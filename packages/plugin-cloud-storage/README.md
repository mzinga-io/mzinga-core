# Mzinga Cloud Storage Plugin

This package contains the officially supported Mzinga Cloud Storage plugin. It extends Mzinga to allow you to store all uploaded media in third-party permanent storage.

#### Requirements

- Mzinga 2.0 or later

## Installation

`pnpm add @mzinga/plugin-cloud-storage` or `npm install @mzinga/plugin-cloud-storage`

## Usage

Add this package into your dependencies executing this code in your command line:

`pnpm add @mzinga/plugin-cloud-storage`

Now install this plugin within your Mzinga config as follows:

```ts
import { buildConfig } from 'mzinga/config'
import path from 'path'
import { cloudStorage } from '@mzinga/plugin-cloud-storage'

export default buildConfig({
  plugins: [
    cloudStorage({
      collections: {
        'my-collection-slug': {
          adapter: theAdapterToUse, // see docs for the adapter you want to use
        },
      },
    }),
  ],
  // The rest of your config goes here
})
```

### Conditionally Enabling/Disabling

The proper way to conditionally enable/disable this plugin is to use the `enabled` property.

```ts
cloudStorage({
  enabled: process.env.MY_CONDITION === 'true',
  collections: {
    'my-collection-slug': {
      adapter: theAdapterToUse, // see docs for the adapter you want to use
    },
  },
}),
```

If the code is included _in any way in your config_ but conditionally disabled in another fashion, you may run into issues such as `Webpack Build Error: Can't Resolve 'fs' and 'stream'` or similar because the plugin must be run at all times in order to properly extend the webpack config.

## Features

**Adapter-based Implementation**

This plugin supports the following adapters:

- [Azure Blob Storage](#azure-blob-storage-adapter)
- [AWS S3-style Storage](#s3-adapter)
- [Google Cloud Storage](#gcs-adapter)

However, you can create your own adapter for any third-party service you would like to use.

All adapters are configured in the `dev` directory's [config](https://github.com/mzinga-io/mzinga-core/blob/main/packages/plugin-cloud-storage/dev/src/payload.config.ts). See this file for examples.

## Plugin options

This plugin is configurable to work across many different Mzinga collections. A `*` denotes that the property is required.

| Option           | Type                                                                                                                                   | Description                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `collections` \* | Record<string, [CollectionOptions](https://github.com/mzinga-io/mzinga-core/blob/main/packages/plugin-cloud-storage/src/types.ts#L93)> | Object with keys set to the slug of collections you want to enable the plugin for, and values set to collection-specific options. |
| `enabled`        |                                                                                                                                        | `boolean` to conditionally enable/disable plugin. Default: true.                                                                  |

**Collection-specific options:**

| Option                        | Type                                                                                                                 | Description                                                                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `adapter` \*                  | [Adapter](https://github.com/mzinga-io/mzinga-core/blob/main/packages/plugin-cloud-storage/src/types.ts#L68)         | Pass in the adapter that you'd like to use for this collection. You can also set this field to `null` for local development if you'd like to bypass cloud storage in certain scenarios and use local storage. |
| `disableLocalStorage`         | `boolean`                                                                                                            | Choose to disable local storage on this collection. Defaults to `true`.                                                                                                                                       |
| `disablePayloadAccessControl` | `true`                                                                                                               | Set to `true` to disable Mzinga's access control. [More](#payload-access-control)                                                                                                                             |
| `prefix`                      | `string`                                                                                                             | Set to `media/images` to upload files inside `media/images` folder in the bucket.                                                                                                                             |
| `generateFileURL`             | [GenerateFileURL](https://github.com/mzinga-io/mzinga-core/blob/main/packages/plugin-cloud-storage/src/types.ts#L70) | Override the generated file URL with one that you create.                                                                                                                                                     |
| `signedURLs`                  | `boolean \| SignedURLOptions`                                                                                        | Adds an endpoint that returns short-lived signed URLs for direct downloads from storage. [More](#signed-urls)                                                                                                 |

### Azure Blob Storage Adapter

To use the Azure Blob Storage adapter, you need to have `@azure/storage-blob` installed in your project dependencies. To do so, run `yarn add @azure/storage-blob`.

From there, create the adapter, passing in all of its required properties:

```js
import { azureBlobStorageAdapter } from '@mzinga/plugin-cloud-storage/azure'

// if you need to obtain credentials you may do so by following the instructions here: https://docs.microsoft.com/en-us/azure/storage/common/storage-auth-aad-app?tabs=javascript
// or you can use the connection string directly.

const adapter = azureBlobStorageAdapter({
  connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING,
  containerName: process.env.AZURE_STORAGE_CONTAINER_NAME,
  allowContainerCreate: process.env.AZURE_STORAGE_ALLOW_CONTAINER_CREATE === 'true',
  baseURL: process.env.AZURE_STORAGE_ACCOUNT_BASEURL,
  /**
   * Optional: You may wish to obtain credentials that cannot be passed through in the connectionString connection option. In that case the connectionString will only be the URL to the storage account.
   * Can be one of AnonymousCredential | StorageSharedKeyCredential | TokenCredential
   **/
  credentials: new StorageSharedKeyCredential(
    process.env.AZURE_STORAGE_ACCOUNT_NAME,
    process.env.AZURE_STORAGE_ACCOUNT_KEY,
  ),
})

// Now you can pass this adapter to the plugin
```

### S3 Adapter

To use the S3 adapter, some peer dependencies need to be installed:

`yarn add @aws-sdk/client-s3 @aws-sdk/lib-storage aws-crt`.

From there, create the adapter, passing in all of its required properties:

```js
import { s3Adapter } from '@mzinga/plugin-cloud-storage/s3'

const adapter = s3Adapter({
  config: {
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    },
    region: process.env.S3_REGION,
    // ... Other S3 configuration
  },
  bucket: process.env.S3_BUCKET,
})

// Now you can pass this adapter to the plugin
```

Note that the credentials option does not have to be used when you are running Mzinga on an EC2 instance that has been configured with an IAM Role with necessary permissions.

Other S3 Client configuration is documented [here](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/clients/client-s3/interfaces/s3clientconfig.html).

Any upload over 50MB will automatically be uploaded using S3's multi-part upload.

#### Other S3-Compatible Storage

If you're running an S3-compatible object storage such as MinIO or Digital Ocean Spaces, you'll have to set the `endpoint` appropriately for the provider.

```js
import { s3Adapter } from '@mzinga/plugin-cloud-storage/s3'

const adapter = s3Adapter({
  config: {
    endpoint: process.env.S3_ENDPOINT, // Configure for your provider
    // ...
  },
  // ...
})
```

### GCS Adapter

To use the GCS adapter, you need to have `@google-cloud/storage` installed in your project dependencies. To do so, run `yarn add @google-cloud/storage`. Versions 6 to 9 are supported; Mzinga is tested with version 9 (which needs Node.js 22 or later).

From there, create the adapter, passing in all of its required properties:

```js
import { gcsAdapter } from '@mzinga/plugin-cloud-storage/gcs'

const adapter = gcsAdapter({
  options: {
    // you can choose any method for authentication, and authorization which is being provided by `@google-cloud/storage`
    keyFilename: './gcs-credentials.json',
    //OR
    credentials: JSON.parse(process.env.GCS_CREDENTIALS || '{}'), // this env variable will have stringify version of your credentials.json file
  },
  // With @google-cloud/storage 9, `credentials` still works but google-auth-library logs a deprecation
  // warning. `keyFilename` or Application Default Credentials avoid it.
  bucket: process.env.GCS_BUCKET,
})

// Now you can pass this adapter to the plugin
```

### Mzinga Access Control

Mzinga ships with access control that runs _even on statically served files_. The same `read` access control property on your `upload`-enabled collections is used, and it allows you to restrict who can request your uploaded files.

To preserve this feature, by default, this plugin _keeps all file URLs exactly the same_. Your file URLs won't be updated to point directly to your cloud storage source, as in that case, Mzinga's access control will be completely bypassed and you would need public readability on your cloud-hosted files.

Instead, all uploads will still be reached from the default `/collectionSlug/staticURL/filename` path. This plugin will "pass through" all files that are hosted on your third-party cloud service—with the added benefit of keeping your existing access control in place.

If this does not apply to you (your upload collection has `read: () => true` or similar) you can disable this functionality by setting `disablePayloadAccessControl` to `true`. When this setting is in place, this plugin will update your file URLs to point directly to your cloud host.

### Signed URLs

Signed URLs give you a third option: keep the files private **and** keep access control, but let clients download straight from the storage service instead of through the server. This helps with large files and with offloading download traffic.

Turn them on per collection:

```ts
cloudStorage({
  collections: {
    files: {
      adapter,
      signedURLs: true, // or { expiresIn: 300, maxExpiresIn: 3600 }
    },
  },
})
```

This adds `GET /api/{collection}/:id/signed-url`. The endpoint loads the document with the caller's own `read` access control. If the caller can read the document, it returns a short-lived, read-only URL for the file. If not, it answers like `findByID` does (404 or 403) and nothing is signed.

| Query parameter | Description                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `expiresIn`     | Lifetime in seconds, from 1 to `maxExpiresIn`. Defaults to `expiresIn` from the options.                             |
| `size`          | Name of an image size, to sign that size instead of the original file.                                               |
| `disposition`   | `attachment` or `inline`. The storage service then sends a matching `Content-Disposition` header with the file name. |
| `redirect`      | `true` answers `302` to the signed URL instead of returning JSON, so the endpoint can be used directly in a link.    |

Response:

```json
{
  "url": "https://bucket.s3.eu-west-1.amazonaws.com/files/report.pdf?X-Amz-Algorithm=...",
  "expiresAt": "2026-12-03T10:15:00.000Z",
  "expiresIn": 900,
  "filename": "report.pdf"
}
```

| Option         | Default | Description                                                                                                            |
| -------------- | ------- | ---------------------------------------------------------------------------------------------------------------------- |
| `expiresIn`    | `900`   | Default lifetime in seconds.                                                                                           |
| `maxExpiresIn` | `3600`  | Largest lifetime a caller may ask for. Capped at 604800 (7 days), the limit of S3, GCS and Azure user delegation keys. |

Things to know:

- A signed URL is a bearer credential: anyone holding it can download the file until it expires. Keep lifetimes short. The endpoint sends `Cache-Control: no-store`.
- Revoking a user's access does not revoke URLs already issued to them.
- **S3:** signed locally. With temporary credentials (IAM role, IRSA, SSO), a URL also stops working when those credentials expire.
- **Azure:** with an account key (a connection string containing `AccountKey`, or a `StorageSharedKeyCredential`) the adapter creates a service SAS locally. With a `TokenCredential` (managed or workload identity) it creates a user delegation SAS, and the identity needs the _Storage Blob Delegator_ role (or _Storage Blob Data Reader/Contributor_). SAS-only connection strings cannot sign new URLs.
- **GCS:** with a service account key, signing is local. With Application Default Credentials (for example GKE Workload Identity) the client calls the IAM `signBlob` API, so the service account needs `roles/iam.serviceAccountTokenCreator` on itself. With `@google-cloud/storage` v7 and later, signed URLs use the client's `apiEndpoint`; v6 always signs for `https://storage.googleapis.com`, so use v7 or later with a custom endpoint.
- The adapter's `generateSignedURL` is optional. Enabling `signedURLs` with an adapter that lacks it fails at startup.

### Azure container access

When `allowContainerCreate` is `true`, the Azure adapter creates the container with the `containerAccess` level: `blob` (default, kept for backward compatibility, allows anonymous reads), `container`, or `private`. Use `private` when files should only be reachable through Mzinga or signed URLs.

## Local development

For instructions regarding how to develop with this plugin locally, [click here](https://github.com/mzinga-io/mzinga-core/blob/main/packages/plugin-cloud-storage/docs/local-dev.md).

## Questions

Open an [issue](https://github.com/mzinga-io/mzinga-core/issues) with any questions about using this plugin.

## Credit

This plugin was created with significant help, and code, from [Alex Bechmann](https://github.com/alexbechmann) and [Richard VanBergen](https://github.com/richardvanbergen). Thank you!!
