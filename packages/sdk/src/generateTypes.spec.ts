import { generateTypes } from './generateTypes'

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const json = (schema: unknown) => ({ content: { 'application/json': { schema } } })
const readOnly = (slug: string, schema: unknown) => ({
  [`/${slug}/{id}`]: {
    get: { operationId: `${slug}_findByID`, responses: { '200': json(schema) } },
  },
  [`/${slug}`]: { get: { operationId: `${slug}_find`, responses: {} } },
})
const describeAPI = (paths: any, schemas: any = {}) => ({
  components: { schemas },
  openapi: '3.0.3',
  paths,
})

describe('generated types', () => {
  it('turns schemas into types', () => {
    const types = generateTypes(
      describeAPI(readOnly('odd-names', ref('OddName')), {
        '1st': { type: 'object', properties: { id: { type: 'integer' } } },
        OddName: {
          type: 'object',
          description: 'Ends a comment: */',
          properties: {
            'a-b': { type: 'string', nullable: true },
            anything: { nullable: true },
            kind: { type: 'string', enum: ['x', null], nullable: true },
            list: { type: 'array', items: { oneOf: [{ type: 'string' }, ref('1st')] } },
            open: { type: 'object' },
          },
          required: ['a-b'],
        },
        Unused: { type: 'string' },
      }),
    )
    expect(types).toContain('"odd-names": {\n    doc: OddName\n    read: true\n  }')
    expect(types).toContain('/** Ends a comment: * / */')
    expect(types).toContain('"a-b": string | null')
    expect(types).toContain('anything?: unknown\n')
    expect(types).toContain('kind?: "x" | null\n')
    expect(types).toContain('list?: (string | _1st)[]')
    expect(types).toContain('open?: {\n    [key: string]: unknown\n  }')
    expect(types).toContain('export type _1st = {')
    expect(types).not.toContain('Unused')
  })

  it("doesn't depend on the order of the collections", () => {
    const [a, b] = [readOnly('a', ref('A')), readOnly('b', ref('B'))]
    const [A, B] = [{ type: 'string' }, { type: 'number' }]
    expect(generateTypes(describeAPI({ ...a, ...b }, { A, B }))).toBe(
      generateTypes(describeAPI({ ...b, ...a }, { A, B })),
    )
  })

  it('ignores custom endpoints that look like operations', () => {
    const paths = { '/health': { get: { operationId: 'health', responses: {} } } }
    expect(generateTypes(describeAPI(paths))).toContain('Collections = Record<never, never>')
  })

  it('refuses other documents', () => {
    expect(() => generateTypes({ swagger: '2.0' } as any)).toThrow('not an OpenAPI 3.0 document')
  })
})
