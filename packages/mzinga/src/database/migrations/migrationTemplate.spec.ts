import { migrationTemplate } from './migrationTemplate'

describe('migrationTemplate', () => {
  it('imports the migration types from @mzinga/db-mongodb', () => {
    expect(migrationTemplate).toContain('from "@mzinga/db-mongodb"')
    expect(migrationTemplate).not.toContain('@payloadcms')
  })
})
