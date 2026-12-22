import React from 'react'
import { Link } from 'react-router'

import type { DocumentTabComponent } from '../../../../packages/mzinga/src/admin/components/elements/DocumentHeader/Tabs/types'

import { useConfig } from '../../../../packages/mzinga/src/admin/components/utilities/Config'
import './index.scss'

const CustomTabComponent: DocumentTabComponent = (props) => {
  const { id, collection, global, path } = props
  const {
    routes: { admin: adminRoute },
  } = useConfig()

  const documentURL = collection
    ? `${adminRoute}/collections/${collection.slug}/${id}`
    : `${adminRoute}/globals/${global?.slug}`

  return (
    <li className="custom-doc-tab">
      <Link to={`${documentURL}${path}`}>Custom Tab Component</Link>
    </li>
  )
}

export default CustomTabComponent
