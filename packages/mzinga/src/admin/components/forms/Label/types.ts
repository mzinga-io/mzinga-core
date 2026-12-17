import type React from 'react'

export type Props = {
  htmlFor?: string
  label?: React.JSX.Element | Record<string, string> | false | string
  required?: boolean
}
