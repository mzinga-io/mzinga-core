import type { ReactNode } from 'react'

import CodeBlock from '@theme/CodeBlock'

type RequestExample =
  | {
      body?: Record<string, unknown>
      credentials?: boolean
      headers?: boolean
      query?: boolean
    }
  | boolean

type RestExample = {
  description: string
  example?: {
    req?: RequestExample
    res?: Record<string, unknown> & { data?: Record<string, unknown>; paginated?: boolean }
    slug?: string
  }
  method: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT'
  operation: string
  path: string
}

const examplePath = (path: string): string =>
  path
    .replace('{collection-slug}', 'pages')
    .replace('{user-collection}', 'users')
    .replace('{global-slug}', 'header')
    .replace('{id}', '644a5c24cc1383022535fc7c')
    .replace('{key}', 'region')

const requestCode = ({ method, path }: RestExample, req: RequestExample): string => {
  const options = typeof req === 'object' ? req : {}
  const lines: string[] = []
  if (options.query) {
    lines.push(
      "import qs from 'qs'",
      '',
      'const query = qs.stringify(',
      "  { where: { title: { equals: 'Home' } } },",
      '  { addQueryPrefix: true },',
      ')',
      '',
    )
  }
  const url = `\`http://localhost:3000${examplePath(path)}${options.query ? '${query}' : ''}\``
  lines.push(`const res = await fetch(${url}, {`)
  lines.push(`  method: '${method}',`)
  if (options.credentials) lines.push("  credentials: 'include',")
  if (options.headers) lines.push("  headers: { 'Content-Type': 'application/json' },")
  if (options.body) {
    const body = JSON.stringify(options.body, null, 2).split('\n').join('\n  ')
    lines.push(`  body: JSON.stringify(${body}),`)
  }
  lines.push('})', 'const data = await res.json()')
  return lines.join('\n')
}

const responseBody = (res: NonNullable<RestExample['example']>['res']): unknown => {
  if (!res) return undefined
  const { data, paginated, ...rest } = res
  if (!paginated) return res
  return {
    docs: [data ?? rest],
    hasNextPage: false,
    hasPrevPage: false,
    limit: 10,
    nextPage: null,
    page: 1,
    pagingCounter: 1,
    prevPage: null,
    totalDocs: 1,
    totalPages: 1,
  }
}

/**
 * Table of REST operations with an example request (fetch) and response for each,
 * shown in a collapsible block.
 */
export default function RestExamples({ data }: { data: RestExample[] }): ReactNode {
  return (
    <div className="rest-examples">
      <table>
        <thead>
          <tr>
            <th>Operation</th>
            <th>Method</th>
            <th>Path</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={`${row.method} ${row.path}`}>
              <td>{row.operation}</td>
              <td>
                <code>{row.method}</code>
              </td>
              <td>
                <code>{row.path}</code>
              </td>
              <td>{row.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data
        .filter((row) => row.example)
        .map((row) => {
          const { req = true, res } = row.example ?? {}
          const response = responseBody(res)
          return (
            <details key={`${row.method} ${row.path} example`}>
              <summary>
                Example: {row.operation} (<code>{row.method}</code> <code>{row.path}</code>)
              </summary>
              <p>Request</p>
              <CodeBlock language="ts">{requestCode(row, req)}</CodeBlock>
              {response !== undefined && (
                <>
                  <p>Response</p>
                  <CodeBlock language="json">{JSON.stringify(response, null, 2)}</CodeBlock>
                </>
              )}
            </details>
          )
        })}
    </div>
  )
}
