type Admin = { command: (command: Record<string, unknown>) => Promise<Record<string, unknown>> }

/**
 * Whether the server supports transactions: a replica set member or a sharded cluster
 * (mongos). Asks the server rather than reading the connection string, which can reach a
 * replica set without naming it (`replicaSet=`). When the server can't be asked, falls back
 * to whether the connection string names a replica set.
 */
export const supportsTransactions = async (
  admin: Admin,
  namedReplicaSet: boolean,
): Promise<boolean> => {
  try {
    const hello = await admin.command({ hello: 1 })
    return Boolean(hello.setName) || hello.msg === 'isdbgrid'
  } catch {
    return namedReplicaSet
  }
}
