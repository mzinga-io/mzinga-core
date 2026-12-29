import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import qs from 'qs'
import React, { useEffect } from 'react'
import { BrowserRouter, useNavigate } from 'react-router'

import { SearchParamsProvider } from '../../utilities/SearchParams'
import WhereBuilder from './index'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'en', t: (key) => key }, t: (key) => key }),
}))
// Like the real one: it holds its own value, and sends the operator and the value one after the other.
jest.mock('./Condition', () => ({
  __esModule: true,
  default: function Condition({ andIndex, dispatch, orIndex, value }) {
    const [shown] = jest.requireActual('react').useState(() => JSON.stringify(value))
    return (
      <button
        onClick={() => {
          dispatch({ type: 'update', andIndex, operator: 'equals', orIndex })
          dispatch({ type: 'update', andIndex, orIndex, value: 'x' })
        }}
        type="button"
      >
        {shown}
      </button>
    )
  },
}))

const collection = { fields: [{ name: 'title', type: 'text' }], labels: { plural: 'Posts' } } as any
let navigate
const Outside = () => {
  const go = useNavigate()
  useEffect(() => {
    navigate = go
  }, [go])
  return null
}
const open = (search: string) => {
  window.history.replaceState(null, '', `/list?${search}`)
  return render(
    <BrowserRouter>
      <SearchParamsProvider>
        <Outside />
        <WhereBuilder collection={collection} />
      </SearchParamsProvider>
    </BrowserRouter>,
  )
}
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 700)))
/** The address follows a change with a delay, which is longer on a busy computer. */
const eventually = (check: () => void) => waitFor(check, { timeout: 15000 })
const address = () => qs.parse(window.location.search, { depth: 10, ignoreQueryPrefix: true })
const added = { and: [{ title: { equals: 'x' } }] }

describe('WhereBuilder', () => {
  jest.setTimeout(30000)
  afterEach(cleanup)

  it('leaves the address and its page alone until a filter changes', async () => {
    const search = 'page=3&where[or][0][status][equals]=a&where[or][1][status][equals]=b'
    open(search)
    await wait()
    expect(window.location.search).toBe(`?${search}`)
  })

  it('adds a filter to an "or" without "and" in the address', async () => {
    const view = open('page=3&where[or][0][status][equals]=a&where[or][1][status][equals]=b')
    fireEvent.click(view.getByText('or', { selector: 'button *' }))
    fireEvent.click(view.getByText('{"title":{}}'))
    await eventually(() =>
      expect(address()).toStrictEqual({
        page: '1',
        where: {
          or: [
            { and: [{ status: { equals: 'a' } }] },
            { and: [{ status: { equals: 'b' } }] },
            added,
          ],
        },
      }),
    )
  })

  it('adds a filter to a query that it can’t show', async () => {
    const view = open(
      'where[and][0][or][0][status][equals]=a&where[and][0][or][1][status][equals]=b',
    )
    fireEvent.click(view.getByText('addFilter'))
    fireEvent.click(view.getByText('{"title":{}}'))
    await eventually(() =>
      expect(address().where).toStrictEqual({
        and: [{ or: [{ status: { equals: 'a' } }, { status: { equals: 'b' } }] }],
        or: [added],
      }),
    )
  })

  it('follows an address that something else changes', async () => {
    const view = open('where[status][equals]=a')
    await wait()
    await act(async () => navigate('/list?where[status][equals]=b'))
    expect(view.getByText('{"status":{"equals":"b"}}')).toBeTruthy()
    await wait()
    expect(address()).toStrictEqual({ where: { status: { equals: 'b' } } })
  })

  it('follows the address back to a query that it wrote itself', async () => {
    const view = open('where[title][equals]=a')
    fireEvent.click(view.getByText('{"title":{"equals":"a"}}'))
    await eventually(() => expect(address().where).toStrictEqual({ or: [added] }))
    const written = window.location.search
    await act(async () => navigate('/list?where[title][equals]=b'))
    expect(view.getByText('{"title":{"equals":"b"}}')).toBeTruthy()
    await act(async () => navigate(`/list${written}`))
    expect(view.getByText('{"title":{"equals":"x"}}')).toBeTruthy()
  })
})
