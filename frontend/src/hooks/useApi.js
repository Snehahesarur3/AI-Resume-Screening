import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../services/api'

/**
 * Run an async loader and expose { data, loading, error, reload, setData }.
 * Re-runs whenever `deps` change; ignores stale responses.
 */
export function useApi(loader, deps = [], { enabled = true } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState(null)
  const callId = useRef(0)

  const reload = useCallback(() => {
    if (!enabled) return Promise.resolve()
    const id = ++callId.current
    setLoading(true)
    setError(null)
    return loader()
      .then((d) => { if (id === callId.current) setData(d) })
      .catch((e) => { if (id === callId.current) setError(errorMessage(e)) })
      .finally(() => { if (id === callId.current) setLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled])

  useEffect(() => { reload() }, [reload])

  return { data, loading, error, reload, setData }
}

export function useDebounce(value, delay = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}
