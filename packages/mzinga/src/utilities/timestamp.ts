export const timestamp = (label) => {
  if (!process.env.MZINGA_TIME) process.env.MZINGA_TIME = String(new Date().getTime())
  const now = new Date()
  console.log(`[${now.getTime() - Number(process.env.MZINGA_TIME)}ms] ${label}`)
}
