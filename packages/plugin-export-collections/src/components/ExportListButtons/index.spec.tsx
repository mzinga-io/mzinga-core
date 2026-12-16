import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { ExportListButtons } from '.'

jest.mock('mzinga/components/elements', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}))
jest.mock('mzinga/components/utilities', () => ({
  useConfig: () => ({ routes: { api: '/api' }, serverURL: 'http://localhost:3033' }),
  useSearchParams: () => ({ search: 'abc', where: { status: { equals: 'x' } } }),
}))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

describe('ExportListButtons', () => {
  afterEach(() => jest.restoreAllMocks())

  it('renders both buttons', async () => {
    await act(async () => render(<ExportListButtons collection={{ slug: 'stories' }} />))
    expect(screen.getByTestId('export-list-json')).toBeDefined()
    expect(screen.getByTestId('export-list-csv')).toBeDefined()
  })

  it('downloads the file returned by the export endpoint, with the list filters', async () => {
    window.fetch = jest.fn().mockResolvedValue({
      blob: async () => new Blob(['id\n1']),
      headers: { get: () => 'attachment; filename="exports-stories-1.csv"' },
      ok: true,
    })
    URL.createObjectURL = jest.fn(() => 'blob:x')
    URL.revokeObjectURL = jest.fn()
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await act(async () => render(<ExportListButtons collection={{ slug: 'stories' }} />))
    await act(async () => fireEvent.click(screen.getByTestId('export-list-csv')))
    const [url, init] = (window.fetch as jest.Mock).mock.calls[0]
    expect(url).toMatch(/^http:\/\/localhost:3033\/api\/stories\/export\?/)
    expect(url).toContain('type=csv')
    expect(url).toContain('search=abc')
    expect(decodeURIComponent(url)).toContain('where[status][equals]=x')
    expect(init).toEqual(expect.objectContaining({ credentials: 'include' }))
    expect(click).toHaveBeenCalled()
  })

  it('shows an error when the export is refused', async () => {
    window.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 })
    await act(async () => render(<ExportListButtons collection={{ slug: 'stories' }} />))
    await act(async () => fireEvent.click(screen.getByTestId('export-list-json')))
    expect(screen.getByRole('alert')).toBeDefined()
  })
})
