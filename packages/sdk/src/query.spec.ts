import { toQueryString } from './query'

const decoded = (query: Record<string, unknown>) => decodeURIComponent(toQueryString(query))

describe('query string', () => {
  it('writes nested conditions, lists, dates and null', () => {
    expect(
      decoded({
        depth: 0,
        draft: undefined,
        where: {
          or: [{ title: { equals: 'a & b' } }, { status: { in: ['open', 'closed'] } }],
          publishedAt: { less_than: new Date(0) },
          summary: { equals: null },
        },
      }),
    ).toBe(
      '?depth=0&where[or][0][title][equals]=a & b&where[or][1][status][in][0]=open&where[or][1][status][in][1]=closed&where[publishedAt][less_than]=1970-01-01T00:00:00.000Z&where[summary][equals]',
    )
    expect(toQueryString({ where: { title: { equals: 'a & b' } } })).toContain('a%20%26%20b')
    expect(toQueryString({ depth: undefined, where: {} })).toBe('')
  })

  it.each([
    [{ title: { equals: undefined } }],
    [{ title: undefined }],
    [{ title: {} }],
    [{ id: { in: [] } }],
    [{ or: [] }],
  ])('refuses a condition the server would ignore: %j', (where) => {
    expect(() => toQueryString({ where: { status: { equals: 'open' }, ...where } })).toThrow(
      TypeError,
    )
  })

  it('refuses more values than the server reads', () => {
    const ids = (length: number) => ({ where: { id: { in: Array(length).fill('x') } } })
    expect(() => toQueryString(ids(1000))).not.toThrow()
    expect(() => toQueryString(ids(1001))).toThrow(RangeError)
  })
})
