import { useEffect, useMemo, useState } from 'react'

import BrandMark from './components/BrandMark'
import CardPicker from './components/CardPicker'
import RangeMatrixModal from './components/RangeMatrixModal'
import { useHandStore } from './store/useHandStore'

const MOBILE_BREAKPOINT_QUERY = '(max-width: 767px)'

const SUIT_STYLES = {
  s: { symbol: '♠', textColor: 'text-slate-900' },
  h: { symbol: '♥', textColor: 'text-rose-500' },
  d: { symbol: '♦', textColor: 'text-sky-500' },
  c: { symbol: '♣', textColor: 'text-emerald-500' },
}

const SEAT_POSITIONS = [
  { x: '18%', y: 'max(8.5rem, 18%)' },
  { x: '38%', y: 'max(7.75rem, 14%)' },
  { x: '62%', y: 'max(7.75rem, 14%)' },
  { x: '82%', y: 'max(8.5rem, 18%)' },
  { x: '6.5%', y: '43%' },
  { x: '93.5%', y: '43%' },
  { x: '16%', y: '69%' },
  { x: '84%', y: '69%' },
]

function CardSlot({ label, value, onClick, isActive, size = 'base' }) {
  const suit = value?.[1]
  const suitStyle = suit ? SUIT_STYLES[suit] : null
  const hasCard = Boolean(value)

  const sizeClasses =
    size === 'large'
      ? 'h-28 w-20 rounded-[1.4rem] p-3'
      : size === 'small'
        ? 'h-16 w-11 rounded-[0.95rem] p-2'
        : 'h-20 w-14 rounded-[1rem] p-2'
  const labelClasses =
    size === 'small'
      ? 'text-[0.48rem] tracking-[0.18em]'
      : 'text-[0.54rem] tracking-[0.22em]'
  const rankClasses =
    size === 'small'
      ? 'text-lg'
      : size === 'base'
        ? 'text-xl'
        : 'text-2xl'
  const suitClasses =
    size === 'small'
      ? 'mt-1 text-base'
      : size === 'base'
        ? 'mt-1 text-lg'
        : 'mt-2 text-xl'
  const emptyRankClasses =
    size === 'small'
      ? 'text-sm'
      : 'text-base'
  const emptyDealClasses =
    size === 'small'
      ? 'mt-1 text-[0.5rem] tracking-[0.18em]'
      : 'mt-2 text-[0.58rem] tracking-[0.24em]'

  return (
    <button
      type="button"
      className={[
        'flex flex-col items-start justify-between border text-left shadow-card transition',
        sizeClasses,
        hasCard
          ? 'border-white/65 bg-white'
          : 'border-white/10 bg-white/5 hover:border-brass-400/60 hover:bg-white/10',
        isActive ? 'ring-2 ring-brass-300/50' : '',
      ].join(' ')}
      onClick={onClick}
    >
      {label ? (
        <span className={`font-semibold uppercase text-slate-500 ${labelClasses}`}>
          {label}
        </span>
      ) : null}

      {hasCard ? (
        <div className="w-full">
          <div className={`${rankClasses} font-semibold leading-none ${suitStyle.textColor}`}>
            {value[0]}
          </div>
          <div className={`${suitClasses} leading-none ${suitStyle.textColor}`}>
            {suitStyle.symbol}
          </div>
        </div>
      ) : (
        <div className="w-full">
          <div className={`font-semibold leading-none text-brass-200 ${emptyRankClasses}`}>--</div>
          <div className={`uppercase text-slate-400 ${emptyDealClasses}`}>
            Deal
          </div>
        </div>
      )}
    </button>
  )
}

function SeatStateButton({ isActive, label, onClick }) {
  return (
    <button
      type="button"
      className={[
        'rounded-full border px-2.5 py-1 text-[0.54rem] font-semibold uppercase tracking-[0.18em] transition',
        isActive
          ? 'border-brass-300/70 bg-brass-200/15 text-brass-200'
          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10',
      ].join(' ')}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

function SeatNode({
  seat,
  position,
  onSetState,
  onEditRange,
  equityPct,
  layout = 'desktop',
}) {
  const isMobileCard = layout === 'mobile'
  const stateTone =
    seat.state === 'ACTIVE'
      ? 'border-emerald-400/25 bg-emerald-400/10'
      : seat.state === 'PRE_FLOP_FOLD'
        ? 'border-amber-400/25 bg-amber-400/10'
        : 'border-white/10 bg-slate-950/70'
  const summaryLabel =
    seat.state === 'ABSENT' ? 'No Range' : seat.range.label
  const summaryMeta =
    seat.state === 'ABSENT'
      ? 'Set In Hand or Folded.'
      : `${seat.range.widthPct}% of combos`

  return (
    <article
      className={isMobileCard ? 'relative w-full' : 'absolute z-10'}
      style={
        isMobileCard
          ? undefined
          : {
              left: position.x,
              top: position.y,
              transform: 'translate(-50%, -50%)',
              width: 'clamp(7.1rem, 8.6vw, 8rem)',
            }
      }
    >
      <div
        className={[
          'border shadow-card backdrop-blur',
          isMobileCard ? 'rounded-[1.4rem] p-3' : 'rounded-[1.2rem] p-2',
          stateTone,
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p
              className={[
                'uppercase tracking-[0.24em] text-slate-400',
                isMobileCard ? 'text-[0.58rem]' : 'text-[0.5rem]',
              ].join(' ')}
            >
              Seat {seat.id}
            </p>
            <p className={`mt-1 font-semibold text-slate-100 ${isMobileCard ? 'text-base' : 'text-sm'}`}>
              {seat.state === 'ACTIVE'
                ? 'In Hand'
                : seat.state === 'PRE_FLOP_FOLD'
                  ? 'Folded'
                  : 'Empty'}
            </p>
          </div>

          {seat.state === 'ACTIVE' && equityPct !== null ? (
            <div
              className={[
                'rounded-full border border-emerald-300/30 bg-emerald-400/15 text-right',
                isMobileCard ? 'px-2.5 py-1.5' : 'px-2 py-1',
              ].join(' ')}
            >
              <p
                className={[
                  'uppercase tracking-[0.2em] text-emerald-100/70',
                  isMobileCard ? 'text-[0.52rem]' : 'text-[0.48rem]',
                ].join(' ')}
              >
                Eq
              </p>
              <p className={`font-semibold text-emerald-50 ${isMobileCard ? 'text-sm' : 'text-[0.72rem]'}`}>
                {equityPct.toFixed(1)}%
              </p>
            </div>
          ) : null}
        </div>

        <div className={`mt-2 flex flex-wrap ${isMobileCard ? 'gap-1.5' : 'gap-1'}`}>
          <SeatStateButton
            label="In Hand"
            isActive={seat.state === 'ACTIVE'}
            onClick={() => onSetState(seat.id, 'ACTIVE')}
          />
          <SeatStateButton
            label="Folded"
            isActive={seat.state === 'PRE_FLOP_FOLD'}
            onClick={() => onSetState(seat.id, 'PRE_FLOP_FOLD')}
          />
          <SeatStateButton
            label="Empty"
            isActive={seat.state === 'ABSENT'}
            onClick={() => onSetState(seat.id, 'ABSENT')}
          />
        </div>

        <div
          className={[
            'mt-3 rounded-2xl border border-white/10 bg-black/20',
            isMobileCard ? 'px-3 py-2.5' : 'px-2.5 py-2',
          ].join(' ')}
        >
          <p
            className={[
              'font-semibold uppercase tracking-[0.18em] text-slate-200',
              isMobileCard ? 'text-[0.72rem]' : 'text-[0.66rem]',
            ].join(' ')}
          >
            {summaryLabel}
          </p>
          <p className={`mt-1 text-slate-400 ${isMobileCard ? 'text-xs' : 'text-[0.62rem]'}`}>
            {summaryMeta}
          </p>
        </div>

        {seat.state === 'ABSENT' ? null : (
          <div className="mt-3">
            <button
              type="button"
              className={[
                'w-full rounded-full border border-brass-300/30 bg-brass-200/10 font-semibold uppercase tracking-[0.18em] text-brass-100 transition hover:bg-brass-200/20',
                isMobileCard ? 'px-3 py-2 text-[0.7rem]' : 'px-3 py-1.5 text-[0.64rem]',
              ].join(' ')}
              onClick={() => onEditRange(seat.id)}
            >
              Edit Range
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

function DesktopTableLayout({
  boardCards,
  heroCards,
  pickerTarget,
  openPicker,
  bigEquity,
  heroWin,
  heroTie,
  heroLoss,
  seats,
  setSeatState,
  openRangeEditor,
  villainEquityBySeat,
  equityState,
  requestReadiness,
}) {
  return (
    <>
      <div className="absolute left-1/2 top-[46%] h-[68%] w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-[999px] bg-[#2b1b11] p-4 shadow-table">
        <div className="relative h-full w-full rounded-[999px] border border-white/10 bg-[radial-gradient(circle_at_center,rgba(30,90,73,0.9),rgba(7,20,17,0.98))] shadow-[inset_0_0_0_2px_rgba(255,255,255,0.03),inset_0_20px_60px_rgba(0,0,0,0.35)]">
          <div className="absolute inset-x-0 top-[18%] flex justify-center">
            <div className="rounded-full border border-white/10 bg-black/25 px-5 py-2 text-center backdrop-blur">
              <p className="text-[0.54rem] uppercase tracking-[0.24em] text-slate-400">
                Hero Equity
              </p>
              <div className="mt-1 text-5xl font-semibold tracking-tight text-brass-200">
                {bigEquity}
                <span className="ml-1 text-xl align-top text-brass-300/70">%</span>
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 top-[38%] flex justify-center gap-3">
            {Array.from({ length: 5 }, (_, index) => (
              <CardSlot
                key={`board-${index + 1}`}
                label={`Board ${index + 1}`}
                value={boardCards[index] ?? ''}
                onClick={() => openPicker('board', index)}
                isActive={pickerTarget?.type === 'board' && pickerTarget.index === index}
                size="large"
              />
            ))}
          </div>

          <div className="absolute inset-x-0 bottom-[16%] flex justify-center">
            <div className="flex flex-wrap justify-center gap-2 rounded-full border border-white/10 bg-black/25 px-4 py-2 text-center text-sm text-slate-300/85 backdrop-blur">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                Win {heroWin}%
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                Tie {heroTie}%
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                Loss {heroLoss}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {seats.map((seat, index) => (
        <SeatNode
          key={seat.id}
          seat={seat}
          position={SEAT_POSITIONS[index]}
          onSetState={setSeatState}
          onEditRange={openRangeEditor}
          equityPct={villainEquityBySeat[seat.id] ?? null}
        />
      ))}

      <section className="absolute bottom-1 left-1/2 z-20 w-[min(22rem,92vw)] -translate-x-1/2 rounded-[1.75rem] border border-white/10 bg-slate-950/80 p-4 shadow-table backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-brass-300/70">
              Hero
            </p>
            <h2 className="mt-1 text-xl font-semibold text-brass-200">Your Hand</h2>
          </div>
        </div>

        <div className="mt-4 flex justify-center gap-4">
          {heroCards.map((card, index) => (
            <CardSlot
              key={`hero-${index + 1}`}
              label=""
              value={card}
              onClick={() => openPicker('hero', index)}
              isActive={pickerTarget?.type === 'hero' && pickerTarget.index === index}
              size="large"
            />
          ))}
        </div>

        <p className="mt-4 text-center text-sm text-slate-300/80">
          {equityState.status === 'error'
            ? equityState.error
            : requestReadiness.message}
        </p>
      </section>
    </>
  )
}

function MobilePortraitLayout({
  activeSeats,
  foldedSeats,
  boardCards,
  heroCards,
  pickerTarget,
  openPicker,
  bigEquity,
  heroWin,
  heroTie,
  heroLoss,
  seats,
  setSeatState,
  openRangeEditor,
  villainEquityBySeat,
  equityState,
  requestReadiness,
}) {
  return (
    <div className="mx-auto flex w-full max-w-[32rem] flex-col gap-3">
      <section className="rounded-[1.55rem] border border-white/10 bg-black/20 p-3.5 shadow-card backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.58rem] font-semibold uppercase tracking-[0.28em] text-brass-300/70">
              Hero
            </p>
            <h2 className="mt-1 text-lg font-semibold text-brass-200">Live Hand</h2>
          </div>
        </div>

        <div className="mt-3 text-center">
          <p className="text-[0.58rem] uppercase tracking-[0.24em] text-slate-400">
            Hero Equity
          </p>
          <div className="mt-1 text-[2.7rem] font-semibold tracking-tight text-brass-200">
            {bigEquity}
            <span className="ml-1 text-base align-top text-brass-300/70">%</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[0.92rem] text-slate-300/85">
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
            Win {heroWin}%
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
            Tie {heroTie}%
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
            Loss {heroLoss}%
          </span>
        </div>

        <div className="mt-3">
          <p className="text-[0.58rem] font-semibold uppercase tracking-[0.24em] text-slate-400">
            Board
          </p>
          <div className="mt-2 flex justify-center gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <CardSlot
                key={`mobile-board-${index + 1}`}
                label={`B${index + 1}`}
                value={boardCards[index] ?? ''}
                onClick={() => openPicker('board', index)}
                isActive={pickerTarget?.type === 'board' && pickerTarget.index === index}
                size="small"
              />
            ))}
          </div>
        </div>

        <div className="mt-3 rounded-[1.35rem] border border-white/10 bg-black/20 p-3">
          <div>
            <p className="text-[0.58rem] font-semibold uppercase tracking-[0.24em] text-slate-400">
              Your Hand
            </p>
          </div>

          <div className="mt-3 flex justify-center gap-3">
            {heroCards.map((card, index) => (
              <CardSlot
                key={`mobile-hero-${index + 1}`}
                label=""
                value={card}
                onClick={() => openPicker('hero', index)}
                isActive={pickerTarget?.type === 'hero' && pickerTarget.index === index}
                size="base"
              />
            ))}
          </div>

          <p className="mt-3 text-center text-sm text-slate-300/80">
            {equityState.status === 'error'
              ? equityState.error
              : requestReadiness.message}
          </p>
        </div>
      </section>

      <section className="rounded-[1.75rem] border border-white/10 bg-black/20 shadow-card backdrop-blur">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-[0.58rem] font-semibold uppercase tracking-[0.24em] text-slate-400">
              Seats
            </p>
            <h3 className="mt-1 text-base font-semibold text-brass-200">Players In The Hand</h3>
          </div>
          <div className="text-right">
            <p className="text-sm font-medium text-slate-100">{activeSeats} in hand</p>
            <p className="text-xs text-slate-400">{foldedSeats} folded</p>
          </div>
        </div>

        <div className="space-y-3 px-3 py-3">
          {seats.map((seat) => (
            <SeatNode
              key={`mobile-seat-${seat.id}`}
              seat={seat}
              onSetState={setSeatState}
              onEditRange={openRangeEditor}
              equityPct={villainEquityBySeat[seat.id] ?? null}
              layout="mobile"
            />
          ))}
        </div>
      </section>
    </div>
  )
}

function App({
  onNavigateHome = null,
}) {
  const heroCards = useHandStore((state) => state.heroCards)
  const boardCards = useHandStore((state) => state.boardCards)
  const seats = useHandStore((state) => state.seats)
  const trials = useHandStore((state) => state.trials)
  const setHeroCard = useHandStore((state) => state.setHeroCard)
  const setBoardCard = useHandStore((state) => state.setBoardCard)
  const setSeatState = useHandStore((state) => state.setSeatState)
  const setSeatRange = useHandStore((state) => state.setSeatRange)
  const resetHandState = useHandStore((state) => state.resetHandState)
  const buildRequestPayload = useHandStore((state) => state.buildRequestPayload)

  const [pickerTarget, setPickerTarget] = useState(null)
  const [rangeEditorSeatId, setRangeEditorSeatId] = useState(null)
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') {
      return false
    }

    return window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
  })
  const [equityState, setEquityState] = useState({
    status: 'idle',
    data: null,
    error: '',
  })

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT_QUERY)
    const updateViewportMode = (event) => {
      setIsMobile(event.matches)
    }

    setIsMobile(mediaQuery.matches)

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', updateViewportMode)
      return () => mediaQuery.removeEventListener('change', updateViewportMode)
    }

    mediaQuery.addListener(updateViewportMode)
    return () => mediaQuery.removeListener(updateViewportMode)
  }, [])

  const activeSeats = seats.filter((seat) => seat.state === 'ACTIVE').length
  const foldedSeats = seats.filter((seat) => seat.state === 'PRE_FLOP_FOLD').length
  const boardCardsFilled = boardCards.filter(Boolean)
  const hasBoardGap = boardCards.some(
    (card, index) => !card && boardCards.slice(index + 1).some(Boolean),
  )
  const validBoardCount = [0, 3, 4, 5].includes(boardCardsFilled.length)
  const heroReady = heroCards.every(Boolean)
  const activeRangesReady = seats
    .filter((seat) => seat.state === 'ACTIVE')
    .every((seat) => seat.range.approxCombos > 0)

  const requestReadiness = useMemo(() => {
    if (!heroReady) {
      return {
        canRequest: false,
        keepLastData: false,
        message: 'Set Hero Cards',
      }
    }

    if (hasBoardGap || !validBoardCount) {
      return {
        canRequest: false,
        keepLastData: true,
        message: 'Board Must Be 0, 3, 4, or 5 Cards',
      }
    }

    if (activeSeats === 0) {
      return {
        canRequest: false,
        keepLastData: false,
        message: 'Set At Least One Opponent',
      }
    }

    if (!activeRangesReady) {
      return {
        canRequest: false,
        keepLastData: false,
        message: 'Set Every In-Hand Range',
      }
    }

    return {
      canRequest: true,
      keepLastData: true,
      message: 'Ready',
    }
  }, [activeRangesReady, activeSeats, hasBoardGap, heroReady, validBoardCount])

  useEffect(() => {
    if (!requestReadiness.canRequest) {
      setEquityState((current) => ({
        status: 'idle',
        data: requestReadiness.keepLastData ? current.data : null,
        error: requestReadiness.message,
      }))
      return undefined
    }

    const requestId = `frontend-${Date.now()}`
    const payload = buildRequestPayload(requestId)
    const controller = new AbortController()
    const timeoutId = window.setTimeout(async () => {
      setEquityState((current) => ({
        status: 'loading',
        data: current.data,
        error: '',
      }))

      try {
        const response = await fetch('/api/equity', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        })
        const body = await response.json()

        if (!response.ok || body.status !== 'ok') {
          throw new Error(body?.error?.message ?? 'Equity request failed.')
        }

        setEquityState({
          status: 'success',
          data: body.result,
          error: '',
        })
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setEquityState({
          status: 'error',
          data: null,
          error: error.message,
        })
      }
    }, 250)

    return () => {
      controller.abort()
      window.clearTimeout(timeoutId)
    }
  }, [buildRequestPayload, heroCards, boardCards, seats, requestReadiness])

  const heroResult = equityState.data?.hero
  const villainResults = equityState.data?.villains ?? []
  const bigEquity =
    heroResult !== undefined ? (heroResult.equity_bp / 100).toFixed(1) : '--.-'
  const heroWin =
    heroResult !== undefined ? (heroResult.win_bp / 100).toFixed(1) : '--.-'
  const heroTie =
    heroResult !== undefined ? (heroResult.tie_bp / 100).toFixed(1) : '--.-'
  const heroLoss =
    heroResult !== undefined ? (heroResult.loss_bp / 100).toFixed(1) : '--.-'
  const villainEquityBySeat = useMemo(
    () =>
      Object.fromEntries(
        villainResults.map((villain) => [
          villain.seat_index,
          villain.equity_bp / 100,
        ]),
      ),
    [villainResults],
  )

  const pickerSlots = useMemo(() => {
    if (!pickerTarget) {
      return []
    }

    const values = pickerTarget.type === 'hero' ? heroCards : boardCards
    const prefix = pickerTarget.type === 'hero' ? 'Hero' : 'Board'

    return values.map((value, index) => ({
      label: `${prefix} ${index + 1}`,
      value,
    }))
  }, [boardCards, heroCards, pickerTarget])

  const pickerTitle = pickerTarget
    ? pickerTarget.type === 'hero'
      ? 'Deal Hero Cards'
      : 'Deal Board Cards'
    : ''

  const openPicker = (type, index) => {
    setRangeEditorSeatId(null)
    setPickerTarget({ type, index })
  }
  const closePicker = () => setPickerTarget(null)
  const openRangeEditor = (seatId) => {
    setPickerTarget(null)
    setRangeEditorSeatId(seatId)
  }
  const closeRangeEditor = () => setRangeEditorSeatId(null)

  const focusPickerSlot = (index) => {
    if (!pickerTarget) {
      return
    }
    setPickerTarget({
      type: pickerTarget.type,
      index,
    })
  }

  const nextBoardIndex = (nextBoardCards, currentIndex) => {
    const filledCount = nextBoardCards.filter(Boolean).length
    const hasGap = nextBoardCards.some(
      (card, index) => !card && nextBoardCards.slice(index + 1).some(Boolean),
    )

    if (!hasGap && [3, 4, 5].includes(filledCount)) {
      return -1
    }

    const nextForward = nextBoardCards.findIndex(
      (value, index) => index > currentIndex && !value,
    )

    if (nextForward !== -1) {
      return nextForward
    }

    return nextBoardCards.findIndex((value) => !value)
  }

  const advancePicker = (type, currentIndex, nextValues) => {
    if (type === 'board') {
      const nextIndex = nextBoardIndex(nextValues, currentIndex)

      if (nextIndex !== -1) {
        setPickerTarget({ type, index: nextIndex })
        return
      }

      closePicker()
      return
    }

    const nextForward = nextValues.findIndex(
      (value, index) => index > currentIndex && !value,
    )

    if (nextForward !== -1) {
      setPickerTarget({ type, index: nextForward })
      return
    }

    const nextAny = nextValues.findIndex((value) => !value)
    if (nextAny !== -1) {
      setPickerTarget({ type, index: nextAny })
      return
    }

    closePicker()
  }

  const handleCardSelect = (card) => {
    if (!pickerTarget) {
      return
    }

    const currentValues = pickerTarget.type === 'hero' ? heroCards : boardCards
    const existingIndex = currentValues.findIndex((value) => value === card)

    if (existingIndex !== -1) {
      if (pickerTarget.type === 'hero') {
        setHeroCard(existingIndex, '')
        setPickerTarget({ type: 'hero', index: existingIndex })
      } else {
        setBoardCard(existingIndex, '')
        setPickerTarget({ type: 'board', index: existingIndex })
      }
      return
    }

    if (pickerTarget.type === 'hero') {
      const nextHeroCards = heroCards.map((value, index) =>
        index === pickerTarget.index ? card : value,
      )
      setHeroCard(pickerTarget.index, card)
      advancePicker('hero', pickerTarget.index, nextHeroCards)
      return
    }

    const nextBoardCards = boardCards.map((value, index) =>
      index === pickerTarget.index ? card : value,
    )
    setBoardCard(pickerTarget.index, card)
    advancePicker('board', pickerTarget.index, nextBoardCards)
  }

  const handleClearCard = () => {
    if (!pickerTarget) {
      return
    }

    const values = pickerTarget.type === 'hero' ? heroCards : boardCards
    let clearIndex = pickerTarget.index

    if (!values[clearIndex]) {
      clearIndex = -1

      for (let index = values.length - 1; index >= 0; index -= 1) {
        if (values[index]) {
          clearIndex = index
          break
        }
      }
    }

    if (clearIndex === -1) {
      return
    }

    if (pickerTarget.type === 'hero') {
      setHeroCard(clearIndex, '')
      setPickerTarget({ type: 'hero', index: clearIndex })
      return
    }

    setBoardCard(clearIndex, '')
    setPickerTarget({ type: 'board', index: clearIndex })
  }

  const editingSeat =
    rangeEditorSeatId !== null
      ? seats.find((seat) => seat.id === rangeEditorSeatId) ?? null
      : null
  const isOverlayOpen = pickerTarget !== null || rangeEditorSeatId !== null
  const handleResetHand = () => {
    resetHandState()
    setPickerTarget(null)
    setRangeEditorSeatId(null)
    setEquityState({
      status: 'idle',
      data: null,
      error: '',
    })
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-felt-950 bg-grain text-slate-100">
      <header className="px-3 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6 sm:pt-4">
        <div className="mx-auto max-w-[1500px]">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[1.1rem] border border-white/10 bg-black/20 px-3 py-3 shadow-card backdrop-blur md:hidden">
            <div className="flex items-center gap-2">
              {onNavigateHome ? (
                <button
                  type="button"
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-2 transition hover:bg-white/10"
                  onClick={onNavigateHome}
                >
                  <BrandMark compact />
                </button>
              ) : null}
              <button
                type="button"
                className="rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-100 transition hover:bg-amber-500/20"
                onClick={handleResetHand}
              >
                Reset Hand
              </button>
            </div>
            <div className="flex items-center gap-2">
              <div className="rounded-full border border-white/10 bg-white/5 px-3 py-2">
                <p className="text-[0.48rem] uppercase tracking-[0.2em] text-slate-400">
                  Seats
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-100">
                  {activeSeats}/{foldedSeats}
                </p>
              </div>
            </div>
          </div>

          <div className="hidden flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/10 bg-black/20 px-4 py-4 shadow-card backdrop-blur md:flex md:flex-row md:rounded-full md:px-5 md:py-3">
            {onNavigateHome ? (
              <button
                type="button"
                className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:bg-white/10"
                onClick={onNavigateHome}
              >
                <BrandMark compact />
              </button>
            ) : (
              <div />
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 text-right">
              <button
                type="button"
                className="rounded-full border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-100 transition hover:bg-amber-500/20"
                onClick={handleResetHand}
              >
                Reset Hand
              </button>
              <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2">
                <p className="text-[0.54rem] uppercase tracking-[0.22em] text-slate-400">
                  Seats
                </p>
                <p className="mt-1 text-sm font-medium text-slate-100">
                  {activeSeats} in hand / {foldedSeats} folded
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main
        className={[
          'relative flex-1 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6 sm:pb-4',
          isMobile ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden',
        ].join(' ')}
      >
        <div
          className={[
            'relative mx-auto max-w-[1500px] transition duration-200',
            isMobile ? 'min-h-full' : 'h-full',
            isOverlayOpen
              ? 'scale-[0.985] opacity-35 blur-[1px]'
              : '',
          ].join(' ')}
        >
          {isMobile ? (
            <MobilePortraitLayout
              activeSeats={activeSeats}
              foldedSeats={foldedSeats}
              boardCards={boardCards}
              heroCards={heroCards}
              pickerTarget={pickerTarget}
              openPicker={openPicker}
              bigEquity={bigEquity}
              heroWin={heroWin}
              heroTie={heroTie}
              heroLoss={heroLoss}
              seats={seats}
              setSeatState={setSeatState}
              openRangeEditor={openRangeEditor}
              villainEquityBySeat={villainEquityBySeat}
              equityState={equityState}
              requestReadiness={requestReadiness}
            />
          ) : (
            <DesktopTableLayout
              boardCards={boardCards}
              heroCards={heroCards}
              pickerTarget={pickerTarget}
              openPicker={openPicker}
              bigEquity={bigEquity}
              heroWin={heroWin}
              heroTie={heroTie}
              heroLoss={heroLoss}
              seats={seats}
              setSeatState={setSeatState}
              openRangeEditor={openRangeEditor}
              villainEquityBySeat={villainEquityBySeat}
              equityState={equityState}
              requestReadiness={requestReadiness}
            />
          )}
        </div>
      </main>
      <CardPicker
        isOpen={pickerTarget !== null}
        title={pickerTitle}
        slots={pickerSlots}
        activeIndex={pickerTarget?.index ?? 0}
        targetType={pickerTarget?.type ?? null}
        onFocusSlot={focusPickerSlot}
        onClose={closePicker}
        onSelect={handleCardSelect}
        onClear={handleClearCard}
      />

      <RangeMatrixModal
        isOpen={rangeEditorSeatId !== null}
        seat={editingSeat}
        onClose={closeRangeEditor}
        onSaveRange={setSeatRange}
      />
    </div>
  )
}

export default App
