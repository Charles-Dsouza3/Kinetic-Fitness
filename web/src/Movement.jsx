import { useEffect, useRef, useState } from 'react'
import { animate } from 'animejs'
import { Box, Pause, Play, Rotate3d } from 'lucide-react'

const duration = 4400

function phaseName(exercise, phase) {
  if (phase < .015 || phase >= .94) return 'Start position'
  if (phase >= .43 && phase < .55) return 'Hold'
  return (phase < .43) !== (exercise === 'pushup') ? 'Lift' : 'Lower'
}

export default function Movement({ exercise, name, equipment, tone }) {
  const position = exercise === 'pullup' ? 0 : .30
  const canvas = useRef(null)
  const setRange = useRef(null)
  const pose = useRef(position)
  const orbit = useRef({ angle: 0 })
  const engine = useRef(null)
  const currentTone = useRef(tone)
  const drag = useRef(null)
  const turn = useRef(null)
  const run = useRef(false)
  const [playing, setPlaying] = useState(false)
  const [status, setStatus] = useState('loading')
  const [phase, setPhase] = useState(() => phaseName(exercise, position))
  useEffect(() => {
    currentTone.current = tone
    engine.current?.setTone(tone)
  }, [tone])
  useEffect(() => {
    let rig, raf, cancelled = false, resizeObserver, intersection, time = 0, visible = false, dirty = true
    let width = 0, height = 0
    const element = canvas.current
    function draw() {
      if (rig && width && height) rig.render(pose.current, orbit.current.angle)
    }
    function updateTimeline() {
      const value = pose.current
      if (setRange.current) {
        setRange.current.value = Math.round(value * 1000)
        setRange.current.style.setProperty('--progress', (value * 100) + '%')
      }
      setPhase(phaseName(exercise, value))
    }
    function invalidate() { dirty = true }
    function lost(event) {
      event.preventDefault()
      run.current = false
      setPlaying(false)
      setStatus('unavailable')
    }
    function tick(now) {
      if (visible && run.current) {
        pose.current = (pose.current + (time ? Math.min(now - time, 50) / duration : 0)) % 1
        updateTimeline()
        dirty = true
      }
      if (dirty) { draw(); dirty = false }
      time = visible ? now : 0
      raf = requestAnimationFrame(tick)
    }
    element.addEventListener('webglcontextlost', lost)
    import('./movementRig.js').then(({ mountRig }) => {
      if (cancelled) return
      rig = mountRig(element, exercise, currentTone.current)
      engine.current = {
        invalidate, updateTimeline,
        setTone(theme) { rig.setTone(theme); invalidate() },
      }
      resizeObserver = new ResizeObserver(([{ contentRect }]) => {
        width = contentRect.width; height = contentRect.height
        if (width && height) { rig.resize(width, height); invalidate() }
      })
      intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        invalidate()
      })
      resizeObserver.observe(element)
      intersection.observe(element)
      raf = requestAnimationFrame(tick)
      setStatus('ready')
    }).catch(() => { if (!cancelled) setStatus('unavailable') })
    return () => {
      cancelled = true
      engine.current = null
      run.current = false
      turn.current?.cancel()
      resizeObserver?.disconnect()
      intersection?.disconnect()
      cancelAnimationFrame(raf)
      element.removeEventListener('webglcontextlost', lost)
      rig?.dispose()
    }
  }, [exercise])
  function play() {
    run.current = !run.current
    setPlaying(run.current)
  }
  function scrub(event) {
    run.current = false
    setPlaying(false)
    pose.current = Number(event.target.value) / 1000
    engine.current?.updateTimeline()
    engine.current?.invalidate()
  }
  function rotate() {
    turn.current?.cancel()
    const view = orbit.current
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      view.angle += Math.PI / 3
      engine.current?.invalidate()
      return
    }
    turn.current = animate(view, { angle: view.angle + Math.PI / 3, duration: 450, ease: 'outCubic', onUpdate: () => engine.current?.invalidate() })
  }
  return <div className="movement">
    <div className="movement-stage">
      <div className="movement-title"><h3>{name}</h3><p>{equipment}</p></div>
      <button className="icon-button orbit" type="button" disabled={status !== 'ready'} onClick={rotate} aria-label="Rotate animation" title="Rotate view"><Rotate3d size={18} aria-hidden="true" /></button>
      <canvas ref={canvas} role="img" aria-label={'Rotatable 3D demonstration of ' + name}
        onPointerDown={e => {
          if (status !== 'ready') return
          turn.current?.cancel()
          drag.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          if (drag.current === null) return
          orbit.current.angle += (drag.current - e.clientX) * .013
          drag.current = e.clientX
          engine.current?.invalidate()
        }}
        onLostPointerCapture={() => { drag.current = null }} />
      {status !== 'ready' && <p className="movement-message" role="status"><Box size={22} aria-hidden="true" />{status === 'loading' ? 'Loading the movement…' : '3D needs WebGL. Camera analysis is available in Form Lab.'}</p>}
    </div>
    <div className="playback">
      <button className="icon-button" type="button" disabled={status !== 'ready'} onClick={play} aria-label={playing ? 'Pause animation' : 'Play animation'}>{playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</button>
      <input ref={setRange} type="range" min="0" max="1000" defaultValue={position * 1000} style={{ '--progress': position * 100 + '%' }} disabled={status !== 'ready'} aria-label="Movement timeline" aria-valuetext={phase} onChange={scrub} />
      <span className="phase">{phase}</span>
    </div>
  </div>
}
