import { startTransition, useCallback, useEffect, useRef, useState } from 'react'

import App from './App'
import LandingPage from './components/LandingPage'
import { LANDING_PAGE_CONTENT } from './content/landingPageContent'

const LANDING_PATH = '/'
const APP_PATH = '/app'

const normalizePath = (pathname) => {
  const trimmed = pathname.replace(/\/+$/, '') || LANDING_PATH

  if (trimmed === APP_PATH) {
    return APP_PATH
  }

  return LANDING_PATH
}

const buildAperturePath = (radius, wobble, phase = 0, steps = 80) => {
  const points = []

  for (let step = 0; step <= steps; step += 1) {
    const angle = (Math.PI * 2 * step) / steps
    const ripple =
      1 +
      wobble * Math.sin(angle * 6 + phase) +
      (wobble * 0.34) * Math.sin(angle * 12 - phase * 0.7)
    const x = 500 + Math.cos(angle) * radius * ripple
    const y = 500 + Math.sin(angle) * radius * ripple

    points.push(`${step === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`)
  }

  return `${points.join(' ')} Z`
}

const APERTURE_LINES = Array.from({ length: 28 }, (_, index) => {
  const radius = 140 + index * 18
  const wobble = 0.03 + index * 0.0014
  const phase = index * 0.33

  return {
    id: `outer-${index}`,
    path: buildAperturePath(radius, wobble, phase),
  }
})

const APERTURE_LINES_OFFSET = Array.from({ length: 18 }, (_, index) => {
  const radius = 160 + index * 24
  const wobble = 0.022 + index * 0.001
  const phase = 0.48 + index * 0.29

  return {
    id: `inner-${index}`,
    path: buildAperturePath(radius, wobble, phase),
  }
})

function RootApp() {
  const [path, setPath] = useState(() => {
    if (typeof window === 'undefined') {
      return LANDING_PATH
    }

    return normalizePath(window.location.pathname)
  })
  const [launchPhase, setLaunchPhase] = useState('idle')
  const launchTimersRef = useRef([])
  const landingCopy = LANDING_PAGE_CONTENT

  const clearLaunchTimers = useCallback(() => {
    launchTimersRef.current.forEach((timerId) => window.clearTimeout(timerId))
    launchTimersRef.current = []
  }, [])

  const navigateTo = useCallback((nextPath, { replace = false } = {}) => {
    if (typeof window === 'undefined') {
      return
    }

    const normalizedPath = normalizePath(nextPath)
    const currentPath = normalizePath(window.location.pathname)

    if (replace || normalizedPath !== currentPath) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', normalizedPath)
    }

    startTransition(() => {
      setPath(normalizedPath)
    })
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const normalizedPath = normalizePath(window.location.pathname)
    if (normalizedPath !== window.location.pathname) {
      window.history.replaceState({}, '', normalizedPath)
    }

    setPath(normalizedPath)

    const handlePopState = () => {
      clearLaunchTimers()
      setLaunchPhase('idle')
      setPath(normalizePath(window.location.pathname))
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      clearLaunchTimers()
      window.removeEventListener('popstate', handlePopState)
    }
  }, [clearLaunchTimers])

  const handleLaunchApp = useCallback(() => {
    if (launchPhase !== 'idle') {
      return
    }

    clearLaunchTimers()
    setLaunchPhase('opening')

    launchTimersRef.current = [
      window.setTimeout(() => {
        navigateTo(APP_PATH)
        setLaunchPhase('covered')
      }, 650),
      window.setTimeout(() => {
        setLaunchPhase('revealing')
      }, 980),
      window.setTimeout(() => {
        setLaunchPhase('idle')
      }, 1600),
    ]
  }, [clearLaunchTimers, launchPhase, navigateTo])

  const handleNavigateHome = useCallback(() => {
    clearLaunchTimers()
    setLaunchPhase('idle')
    navigateTo(LANDING_PATH)
  }, [clearLaunchTimers, navigateTo])

  const isLaunching = launchPhase !== 'idle'
  const isTransitionCovering =
    launchPhase === 'opening' || launchPhase === 'covered'
  const isTransitionRevealing = launchPhase === 'revealing'
  const isAppRoute = path === APP_PATH
  const transitionCopy = landingCopy.transition
  return (
    <div className={`route-shell ${isAppRoute ? 'route-shell--app' : 'route-shell--landing'}`}>
      <div
        className={[
          'route-shell__page',
          isTransitionCovering ? 'route-shell__page--launching' : '',
          isTransitionRevealing ? 'route-shell__page--revealing' : '',
        ].join(' ')}
      >
        {isAppRoute ? (
          <App onNavigateHome={handleNavigateHome} />
        ) : (
          <LandingPage
            isLaunching={isLaunching}
            onLaunchApp={handleLaunchApp}
          />
        )}
      </div>

      <div
        aria-hidden="true"
        className={[
          'route-transition',
          isLaunching ? 'route-transition--active' : '',
          launchPhase === 'opening' ? 'route-transition--opening' : '',
          launchPhase === 'covered' ? 'route-transition--covered' : '',
          launchPhase === 'revealing' ? 'route-transition--revealing' : '',
        ].join(' ')}
      >
        <div className="route-transition__scene">
          <div className="route-transition__backdrop" />
          <div className="route-transition__halo route-transition__halo--one" />
          <div className="route-transition__halo route-transition__halo--two" />
          <svg
            className="route-transition__field"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="routeTransitionFieldGradient" x1="20%" x2="80%" y1="14%" y2="86%">
                <stop offset="0%" stopColor="#14342d" />
                <stop offset="34%" stopColor="#70d5ae" />
                <stop offset="72%" stopColor="#8f63e4" />
                <stop offset="100%" stopColor="#d7bc7d" />
              </linearGradient>
            </defs>

            <g className="route-transition__field-set route-transition__field-set--one">
              {APERTURE_LINES.map((line) => (
                <path key={line.id} d={line.path} />
              ))}
            </g>

            <g className="route-transition__field-set route-transition__field-set--two">
              {APERTURE_LINES_OFFSET.map((line) => (
                <path key={line.id} d={line.path} />
              ))}
            </g>
          </svg>
          <div className="route-transition__ring" />
          <div className="route-transition__aperture" />
          <div className="route-transition__stage">
            <div className="route-transition__stage-copy">
              {transitionCopy.eyebrow ? (
                <span className="route-transition__eyebrow">{transitionCopy.eyebrow}</span>
              ) : null}
              <strong>{transitionCopy.label}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default RootApp
