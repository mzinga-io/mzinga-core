import { graphiqlHTML } from './graphiqlHTML'

const importMapOf = (html: string) =>
  JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(html)[1]) as {
    imports: Record<string, string>
    integrity: Record<string, string>
  }

describe('graphiqlHTML', () => {
  it('points GraphiQL at the GraphQL endpoint and sends cookies', () => {
    const html = graphiqlHTML({ endpoint: '/api/graphql', title: 'GraphiQL' })
    expect(html).toContain('url: "/api/graphql"')
    expect(html).toContain("credentials: 'include'")
    expect(html).toContain("method: 'POST'")
    expect(html).toContain('<title>GraphiQL</title>')
  })

  it('pins every module to an exact version with an integrity hash', () => {
    const map = importMapOf(graphiqlHTML({ endpoint: '/api/graphql', title: 'GraphiQL' }))
    const remote = Object.values(map.imports).filter((url) => url.startsWith('https://'))
    for (const url of remote) {
      expect(url).toMatch(/^https:\/\/esm\.sh\/(@[\w-]+\/)?[\w-]+@\d+\.\d+\.\d+/)
    }
    for (const url of remote.filter((u) => !u.endsWith('/'))) {
      expect(map.integrity[url]).toMatch(/^sha384-/)
    }
    for (const url of Object.keys(map.integrity)) {
      expect(url).toMatch(/^https:\/\/esm\.sh\/(@[\w-]+\/)?[\w-]+@\d+\.\d+\.\d+/)
    }
  })

  it('escapes the endpoint and title so they cannot break out of the page', () => {
    const html = graphiqlHTML({
      endpoint: '/api/</script><script>alert(1)</script>',
      title: '<b>x</b>',
    })
    expect(html).not.toContain('</script><script>alert(1)')
    expect(html).toContain('\\u003c/script\\u003e')
    expect(html).toContain('<title>&lt;b&gt;x&lt;/b&gt;</title>')
  })
})
