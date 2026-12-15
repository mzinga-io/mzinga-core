import { Button } from 'mzinga/components/elements'
import { useConfig, useSearchParams } from 'mzinga/components/utilities'
import qs from 'qs'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

const ExportTypes = {
  CSV: 'csv',
  JSON: 'json',
}

const fileNameFrom = (res: Response, fallback: string): string => {
  const disposition = res.headers?.get?.('Content-Disposition') || ''
  const match = /filename="([^"]+)"/.exec(disposition)
  return match ? match[1] : fallback
}

const ExportButton: React.FC<{
  disabled: boolean
  onClick: (type: string) => void
  type: string
}> = ({ type, disabled, onClick }) => {
  const { t } = useTranslation('general')
  return (
    <Button
      data-testid={`export-list-${type}`}
      disabled={disabled}
      onClick={() => onClick(type)}
      type="button"
    >
      {t(`export-list-${type}`, `Export ${type.toUpperCase()}`)}
    </Button>
  )
}

export const ExportListButtons: React.FC<{ collection?: { slug: string } }> = ({ collection }) => {
  const params = useSearchParams()
  const [isExporting, setIsExporting] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const { t } = useTranslation('general')
  const config = useConfig()
  const slug = collection?.slug

  if (!config?.serverURL || !slug) {
    return null
  }

  const {
    routes: { api },
    serverURL,
  } = config

  const exportList = async (exportType: string) => {
    setIsExporting(true)
    setHasFailed(false)
    try {
      const query = qs.stringify({
        search: params?.search,
        sort: params?.sort,
        type: exportType,
        where: params?.where,
      })
      const res = await fetch(`${serverURL}${api}/${slug}/export?${query}`, {
        credentials: 'include',
        method: 'GET',
      })
      if (!res.ok) {
        setHasFailed(true)
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileNameFrom(res, `exports-${slug}.${exportType}`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setHasFailed(true)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div
      style={{
        alignItems: 'center',
        display: 'flex',
        gap: 'calc(var(--base) / 2)',
        justifyContent: 'flex-end',
      }}
    >
      {hasFailed && <span role="alert">{t('export-list-failed', 'Export failed')}</span>}
      <ExportButton disabled={isExporting} onClick={exportList} type={ExportTypes.CSV} />
      <ExportButton disabled={isExporting} onClick={exportList} type={ExportTypes.JSON} />
    </div>
  )
}
