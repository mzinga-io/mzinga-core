import React, { createContext, useCallback, useContext, useState } from 'react'

export type Theme = 'dark' | 'light'

export type ThemeContext = {
  autoMode: boolean
  setTheme: (theme: Theme) => void
  theme: Theme
}

const initialContext: ThemeContext = {
  autoMode: true,
  setTheme: () => null,
  theme: 'light',
}

const Context = createContext(initialContext)

const localStorageKey = 'mzinga-theme'
// Still read so a theme chosen before 2.0 is kept.
const legacyLocalStorageKey = 'payload-theme'

const readStoredTheme = (): null | string =>
  window.localStorage.getItem(localStorageKey) ?? window.localStorage.getItem(legacyLocalStorageKey)

const getTheme = () => {
  let theme: Theme
  const themeFromStorage = readStoredTheme()

  if (themeFromStorage === 'light' || themeFromStorage === 'dark') {
    theme = themeFromStorage
  } else {
    theme =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
  }

  document.documentElement.setAttribute('data-theme', theme)
  return theme
}

export const ThemeProvider: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(getTheme)
  const [autoMode, setAutoMode] = useState(() => {
    const themeFromStorage = readStoredTheme()
    return !themeFromStorage
  })

  const setTheme = useCallback((themeToSet: 'auto' | Theme) => {
    if (themeToSet === 'light' || themeToSet === 'dark') {
      setThemeState(themeToSet)
      setAutoMode(false)
      window.localStorage.setItem(localStorageKey, themeToSet)
      document.documentElement.setAttribute('data-theme', themeToSet)
    } else if (themeToSet === 'auto') {
      window.localStorage.removeItem(localStorageKey)
      window.localStorage.removeItem(legacyLocalStorageKey)
      const themeFromOS =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
      document.documentElement.setAttribute('data-theme', themeFromOS)
      setAutoMode(true)
      setThemeState(themeFromOS)
    }
  }, [])

  return <Context.Provider value={{ autoMode, setTheme, theme }}>{children}</Context.Provider>
}

export const useTheme = (): ThemeContext => useContext(Context)

export default Context
