import { useEffect, useState } from 'react'
import { defaultPreferences, validatePreferences } from '../lib/preferences'
import type { Preferences } from '../lib/preferences'

const KEY = 'stitchscale.preferences.v1'
export function usePreferences() {
  const [value, setValue] = useState(defaultPreferences)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const stored = window.stitchscale
          ? await window.stitchscale.loadPreferences()
          : JSON.parse(localStorage.getItem(KEY) ?? 'null')
        if (stored && active) setValue(validatePreferences(stored))
      } catch (error) {
        if (active)
          setError(
            `Could not load preferences: ${error instanceof Error ? error.message : 'Unknown error'}. Factory defaults are in use; saved projects keep their own settings.`,
          )
      } finally {
        if (active) setReady(true)
      }
    })()
    return () => {
      active = false
    }
  }, [])
  async function save(next: Preferences) {
    const checked = validatePreferences(next)
    if (window.stitchscale) await window.stitchscale.savePreferences(checked)
    else localStorage.setItem(KEY, JSON.stringify(checked))
    setValue(checked)
    setError('')
    return checked
  }
  return { value, ready, error, save }
}
