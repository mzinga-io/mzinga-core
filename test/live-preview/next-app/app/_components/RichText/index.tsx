import React from 'react'

import serializeSlate from './serializeSlate'

import classes from './index.module.scss'

const RichText: React.FC<{
  className?: string
  content: any
  renderUploadFilenameOnly?: boolean
}> = ({ className, content, renderUploadFilenameOnly }) => {
  if (!content) {
    return null
  }

  return (
    <div className={[classes.richText, className].filter(Boolean).join(' ')}>
      {serializeSlate(content, renderUploadFilenameOnly)}
    </div>
  )
}

export default RichText
