import type { BlockBlobClient } from '@azure/storage-blob'

const getRangeFromHeader = async (
  blockBlobClient: BlockBlobClient,
  rangeHeader?: string,
): Promise<{ end: number | undefined; start: number }> => {
  const fullRange = { end: undefined, start: 0 }

  if (!rangeHeader) {
    return fullRange
  }

  const size = await blockBlobClient.getProperties().then((props) => props.contentLength)
  if (size === undefined) {
    return fullRange
  }

  // range-parser is an ES module: load it with import(), which works from CommonJS
  const { parse } = await import('range-parser')
  const { type, ranges } = parse(size, rangeHeader)
  if (type !== 'bytes' || ranges.length !== 1) {
    return fullRange
  }

  return { end: ranges[0].end, start: ranges[0].start }
}

export default getRangeFromHeader
