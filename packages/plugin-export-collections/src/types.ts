import type { Json2CsvOptions } from 'json-2-csv'

export type ExportCollectionsPluginConfig = {
  /** Where the export buttons go in the list view (default `BeforeListTable`). */
  componentPlacement?: 'AfterList' | 'AfterListTable' | 'BeforeList' | 'BeforeListTable'
  /** `preventCsvInjection` is on unless set to false here. */
  csvOptions?: Json2CsvOptions
  /** Collections that get neither the buttons nor the endpoint. */
  disabledCollections?: string[]
  jsonReplacer?: (key: string, value: unknown) => unknown
  /** Maximum number of documents in one export (default 10000). */
  maxDocs?: number
}
