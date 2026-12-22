# Security Policy

## Supported versions

| Version                   | Security fixes                                   |
| ------------------------- | ------------------------------------------------ |
| 2.x (latest minor)        | Yes                                              |
| 1.x (latest minor)        | Yes, security fixes only: plan the upgrade to 2.x |
| Older minors of 1.x, 2.x  | No: upgrade to the latest minor                  |
| Payload CMS v2 (upstream) | Not covered by this policy                       |

Fixes are released as a new patch or minor of every affected `mzinga` and `@mzinga/*` package, on each supported line. See [Versions and support](./docs/upgrading/versions-and-support.mdx).

## Scope

Mzinga core started as a fork of Payload CMS v2 and is maintained independently. Mzinga handles vulnerability reports for the whole codebase, including the code that comes from Payload v2 and the admin bundle's dependencies. Advisories published for later Payload versions are checked against this code.

## Reporting a Vulnerability

Please report security issues **privately** to [contact@mzinga.io](mailto:contact@mzinga.io), not in public issues or pull requests. Include a description, steps to reproduce and the affected versions if you know them.

We answer within 5 business days and aim to fix valid reports within 30 days, then publish a GitHub security advisory crediting the reporter, with their consent.
