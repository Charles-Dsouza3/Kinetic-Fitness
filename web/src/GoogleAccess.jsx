import { useEffect, useLayoutEffect, useRef, useState } from 'react'

let sdk
function loadGoogle() {
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.onload = () => resolve(window.google.accounts.id)
      script.onerror = () => {
        script.remove()
        sdk = undefined
        reject(new Error('Google unavailable'))
      }
      document.head.append(script)
    })
  }
  return sdk
}

export default function GoogleAccess({ register, journal }) {
  const host = useRef(null)
  const current = useRef(journal)
  const [status, setStatus] = useState('loading')
  useLayoutEffect(() => { current.current = journal }, [journal])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function mount() {
      const response = await fetch('/api/journal/google', {
        headers: { 'X-Kinetic': 'journal' }, cache: 'no-store', signal,
      })
      if (!response.ok) return
      const { clientId, nonce } = await response.json()
      if (!clientId || signal.aborted) return
      const google = await loadGoogle()
      if (signal.aborted) return
      google.initialize({
        client_id: clientId, nonce, auto_select: false,
        callback: ({ credential }) => {
          if (!signal.aborted && !current.current.busy && credential) {
            current.current.authenticate('google', { credential })
          }
        },
      })
      google.renderButton(host.current, {
        type: 'standard', size: 'large', shape: 'rectangular',
        theme: document.documentElement.dataset.kineticTheme === 'dark' ? 'filled_black' : 'outline',
        text: register ? 'signup_with' : 'signin_with',
        width: Math.min(350, host.current.parentElement.parentElement.clientWidth),
      })
      setStatus('ready')
    }
    mount().catch(() => { if (!signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [register])

  if (status === 'error') return <p role="status">Google sign-in couldn’t load. You can still use a password.</p>
  return <div className="google-access" hidden={status !== 'ready'} inert={journal.busy}>
    <div ref={host} />
    <small>or</small>
  </div>
}
