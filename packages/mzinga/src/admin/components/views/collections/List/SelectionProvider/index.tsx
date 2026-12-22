import queryString from 'qs'
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

import type { Where } from '../../../../../../types'

import { useLocale } from '../../../../utilities/Locale'
import { getAllAvailableWhere } from './getAllAvailableWhere'

export enum SelectAllStatus {
  AllAvailable = 'allAvailable',
  AllInPage = 'allInPage',
  None = 'none',
  Some = 'some',
}

type SelectionContext = {
  count: number
  getQueryParams: (additionalParams?: Where) => string
  selectAll: SelectAllStatus
  selected: Record<number | string, boolean>
  setSelection: (id: number | string) => void
  toggleAll: (allAvailable?: boolean) => void
  totalDocs: number
}

const Context = createContext({} as SelectionContext)

type Props = {
  children: React.ReactNode
  docs: any[]
  totalDocs: number
  /**
   * The filter `docs` were loaded with, search included. "Select all" acts on it; without it,
   * only the documents on the page can be selected.
   */
  where?: Where
}
export const SelectionProvider: React.FC<Props> = ({
  children,
  docs = [],
  totalDocs,
  where: listWhere,
}) => {
  const contextRef = useRef({} as SelectionContext)

  const { code: locale } = useLocale()
  const [selected, setSelected] = useState<SelectionContext['selected']>({})
  const [selectAll, setSelectAll] = useState<SelectAllStatus>(SelectAllStatus.None)
  const [count, setCount] = useState(0)
  const canSelectAllAvailable = listWhere !== undefined
  const listWhereKey = JSON.stringify(listWhere)

  const toggleAll = useCallback(
    (allAvailable = false) => {
      const rows = {}
      if (allAvailable) {
        setSelectAll(
          canSelectAllAvailable ? SelectAllStatus.AllAvailable : SelectAllStatus.AllInPage,
        )
        docs.forEach(({ id }) => {
          rows[id] = true
        })
      } else if (
        selectAll === SelectAllStatus.AllAvailable ||
        selectAll === SelectAllStatus.AllInPage
      ) {
        setSelectAll(SelectAllStatus.None)
        docs.forEach(({ id }) => {
          rows[id] = false
        })
      } else {
        docs.forEach(({ id }) => {
          rows[id] = selectAll !== SelectAllStatus.Some
        })
      }
      setSelected(rows)
    },
    [canSelectAllAvailable, docs, selectAll],
  )

  const setSelection = useCallback(
    (id) => {
      const isSelected = !selected[id]
      const newSelected = {
        ...selected,
        [id]: isSelected,
      }
      if (!isSelected) {
        setSelectAll(SelectAllStatus.Some)
      }
      setSelected(newSelected)
    },
    [selected],
  )

  const getQueryParams = useCallback(
    (additionalParams?: Where): string => {
      let where: Where
      if (selectAll === SelectAllStatus.AllAvailable) {
        where = getAllAvailableWhere(listWhere)
      } else {
        where = {
          id: {
            in: Object.keys(selected)
              .filter((id) => selected[id])
              .map((id) => id),
          },
        }
      }
      if (additionalParams) {
        where = {
          and: [{ ...additionalParams }, where],
        }
      }
      return queryString.stringify(
        {
          locale,
          where,
        },
        { addQueryPrefix: true },
      )
    },
    [listWhere, selectAll, selected, locale],
  )

  useEffect(() => {
    if (selectAll === SelectAllStatus.AllAvailable) {
      return
    }
    let some = false
    let all = true
    Object.values(selected).forEach((val) => {
      all = all && val
      some = some || val
    })

    if (all) {
      setSelectAll(SelectAllStatus.AllInPage)
    } else if (some) {
      setSelectAll(SelectAllStatus.Some)
    } else {
      setSelectAll(SelectAllStatus.None)
    }
  }, [docs, selectAll, selected])

  useEffect(() => {
    const rows = {}
    if (docs.length) {
      docs.forEach(({ id }) => {
        rows[id] = false
      })
      setSelected(rows)
    }
    setSelectAll(SelectAllStatus.None)
    // Also when the filter changes: the documents it matches aren't loaded yet, and a
    // selection made with the previous filter must not apply to them.
  }, [docs, listWhereKey])

  useEffect(() => {
    const newCount =
      selectAll === SelectAllStatus.AllAvailable
        ? totalDocs
        : Object.keys(selected).filter((id) => selected[id]).length
    setCount(newCount)
  }, [selectAll, selected, totalDocs])

  contextRef.current = {
    count,
    getQueryParams,
    selectAll,
    selected,
    setSelection,
    toggleAll,
    totalDocs,
  }

  return <Context.Provider value={contextRef.current}>{children}</Context.Provider>
}

export const useSelection = (): SelectionContext => useContext(Context)
