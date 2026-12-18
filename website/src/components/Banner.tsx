import type { ReactNode } from 'react'

import Admonition from '@theme/Admonition'

type BannerType = 'alert' | 'default' | 'error' | 'info' | 'success' | 'warning'

// The docs use <Banner type="..."> callouts: render them as Docusaurus admonitions.
const admonitionType: Record<BannerType, 'danger' | 'info' | 'note' | 'tip' | 'warning'> = {
  alert: 'danger',
  default: 'note',
  error: 'danger',
  info: 'info',
  success: 'tip',
  warning: 'warning',
}

export default function Banner({
  children,
  type = 'default',
}: {
  children: ReactNode
  type?: BannerType
}): ReactNode {
  return <Admonition type={admonitionType[type] ?? 'note'}>{children}</Admonition>
}
