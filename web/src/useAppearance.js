import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { revealTheme } from './themeReveal.js'

const storageKey = 'kinetic-appearance'
const query = matchMedia('(prefers-color-scheme: dark)')

export const appearanceOptions = [
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
  { value: 'dark', label: 'Dark' },
]

function validPreference(value) {
  return appearanceOptions.some(option => option.value === value) ? value : 'dark'
}

function readPreference() {
  try { return validPreference(localStorage.getItem(storageKey)) }
  catch { return 'dark' }
}

function subscribeSystem(callback) {
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

function systemTone() {
  return query.matches ? 'dark' : 'light'
}

export function useAppearance() {
  const [preference, setPreference] = useState(readPreference)
  const system = useSyncExternalStore(subscribeSystem, systemTone)
  const tone = preference === 'system' ? system : preference

  useLayoutEffect(() => {
    document.documentElement.dataset.kineticTheme = tone
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tone === 'dark' ? '#171816' : '#f5f1e9')
  }, [tone])

  useLayoutEffect(() => {
    const sync = event => {
      if (event.key === storageKey || event.key === null || event.persisted) setPreference(readPreference())
    }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])

  function change(next, picker) {
    revealTheme(picker, next === 'system' ? systemTone() : next, () => {
      // Commit the entire React tree before the browser captures the new view.
      flushSync(() => setPreference(next))
      try { localStorage.setItem(storageKey, next) } catch { /* The selection still applies to this page. */ }
    })
  }

  return { preference, tone, change }
}
