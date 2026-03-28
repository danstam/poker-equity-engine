import { useEffect, useMemo, useState } from 'react'

import { parseCardCode, rangeHasLiveCombo } from '../lib/preflopRange'
import { useHandStore } from '../store/useHandStore'

const SUITS = [
  {
    key: 's',
    symbol: '♠',
    textColor: 'text-slate-900',
    selectedTextColor: 'text-slate-100',
    borderColor: 'border-slate-500/50',
    chipColor: 'bg-slate-200 text-slate-900',
    activeColor: 'ring-slate-300/80',
  },
  {
    key: 'h',
    symbol: '♥',
    textColor: 'text-rose-500',
    selectedTextColor: 'text-rose-200',
    borderColor: 'border-rose-500/40',
    chipColor: 'bg-rose-500/20 text-rose-100',
    activeColor: 'ring-rose-300/80',
  },
  {
    key: 'd',
    symbol: '♦',
    textColor: 'text-sky-500',
    selectedTextColor: 'text-sky-200',
    borderColor: 'border-sky-500/40',
    chipColor: 'bg-sky-500/20 text-sky-100',
    activeColor: 'ring-sky-300/80',
  },
  {
    key: 'c',
    symbol: '♣',
    textColor: 'text-emerald-500',
    selectedTextColor: 'text-emerald-200',
    borderColor: 'border-emerald-500/40',
    chipColor: 'bg-emerald-500/20 text-emerald-100',
    activeColor: 'ring-emerald-300/80',
  },
]

const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2']

function CardPicker({
  isOpen,
  title,
  slots,
  activeIndex,
  targetType,
  onFocusSlot,
  onClose,
  onSelect,
  onClear,
}) {
  const heroCards = useHandStore((state) => state.heroCards)
  const boardCards = useHandStore((state) => state.boardCards)
  const seats = useHandStore((state) => state.seats)
  const [helperMessage, setHelperMessage] = useState('')
  const pickerCards = useMemo(
    () => new Set(slots.map((slot) => slot.value).filter(Boolean)),
    [slots],
  )

  const occupiedCards = useMemo(() => {
    const allCards = [...heroCards, ...boardCards].filter(Boolean)
    return new Set(allCards.filter((card) => !pickerCards.has(card)))
  }, [boardCards, heroCards, pickerCards])

  const boardHasGap = slots.some(
    (slot, index) => !slot.value && slots.slice(index + 1).some((nextSlot) => nextSlot.value),
  )
  const boardFilledCount = slots.filter((slot) => slot.value).length
  const boardCanClose =
    targetType !== 'board' || (!boardHasGap && [0, 3, 4, 5].includes(boardFilledCount))

  const handleAttemptClose = () => {
    if (!boardCanClose) {
      setHelperMessage(
        'Finish the board before closing. Hold’em boards must have 0, 3, 4, or 5 cards.',
      )
      return
    }

    setHelperMessage('')
    onClose()
  }

  useEffect(() => {
    if (!isOpen) {
      setHelperMessage('')
      return undefined
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        handleAttemptClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [boardCanClose, isOpen, onClose])

  useEffect(() => {
    setHelperMessage('')
  }, [activeIndex, isOpen, targetType])

  const cardStatus = useMemo(() => {
    const entries = {}

    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const card = `${rank}${suit.key}`
        const selectedSlotIndex = slots.findIndex((slot) => slot.value === card)

        if (selectedSlotIndex !== -1) {
          entries[card] = {
            state: 'selected',
            reason: '',
          }
          continue
        }

        if (occupiedCards.has(card)) {
          entries[card] = {
            state: 'occupied',
            reason: 'Card already used in the known hero or board cards.',
          }
          continue
        }

        const nextHeroCards =
          targetType === 'hero'
            ? heroCards.map((value, index) => (index === activeIndex ? card : value))
            : heroCards
        const nextBoardCards =
          targetType === 'board'
            ? boardCards.map((value, index) => (index === activeIndex ? card : value))
            : boardCards
        const deadCards = new Set(
          [...nextHeroCards, ...nextBoardCards]
            .filter(Boolean)
            .map((value) => parseCardCode(value))
            .filter((value) => value !== null),
        )

        const blockingSeat = seats.find((seat) => {
          if (seat.state === 'ABSENT' || (seat.range?.approxCombos ?? 0) <= 0) {
            return false
          }

          return !rangeHasLiveCombo(seat.range.weightsBp, deadCards)
        })

        if (blockingSeat) {
          entries[card] = {
            state: 'blocked',
            reason: `Blocked: this would leave Seat ${blockingSeat.id} with no legal combos.`,
          }
          continue
        }

        entries[card] = {
          state: 'available',
          reason: '',
        }
      }
    }

    return entries
  }, [activeIndex, boardCards, heroCards, occupiedCards, seats, slots, targetType])

  const blockedCardCount = Object.values(cardStatus).filter(
    (entry) => entry.state === 'blocked',
  ).length
  const visibleHelperMessage =
    helperMessage ||
    (blockedCardCount > 0
      ? 'Dimmed cards are impossible with the current hero, board, and seat ranges.'
      : '')

  if (!isOpen) {
    return null
  }

  const renderCardButton = (card, suit, isCompact = false) => {
    const selectedSlotIndex = slots.findIndex((slot) => slot.value === card)
    const status = cardStatus[card] ?? { state: 'available', reason: '' }
    const isUnavailable = status.state === 'occupied' || status.state === 'blocked'
    const isSelected = status.state === 'selected'
    const isCurrentSelection = selectedSlotIndex === activeIndex
    const interactionShadow = isCurrentSelection
      ? isSelected
        ? 'shadow-[inset_0_0_0_1px_rgba(214,188,125,0.34),inset_0_0_0_3px_rgba(255,255,255,0.18)]'
        : 'shadow-[inset_0_0_0_2px_rgba(255,255,255,0.18)]'
      : isSelected
        ? 'shadow-[inset_0_0_0_1px_rgba(214,188,125,0.34)]'
        : ''

    return (
      <button
        key={card}
        type="button"
        aria-pressed={isSelected}
        aria-disabled={isUnavailable}
        title={status.reason || undefined}
        className={[
          'flex border text-left shadow-card transition',
          isCompact
            ? 'h-12 items-center justify-center rounded-xl px-2'
            : 'aspect-[3/4] min-h-16 flex-col items-start justify-between rounded-2xl px-2 py-2 md:min-h-20 md:px-3',
          isSelected ? suit.selectedTextColor : suit.textColor,
          isUnavailable
            ? 'cursor-not-allowed border-white/5 bg-white/10 text-slate-500 opacity-35'
            : isSelected
              ? 'border-brass-300/60 bg-slate-900 hover:border-brass-300/80 hover:bg-slate-900/95 hover:shadow-xl'
              : `bg-white ${suit.borderColor} hover:border-brass-400/60 hover:bg-brass-200/10 hover:shadow-xl`,
          interactionShadow,
        ].join(' ')}
        onClick={() => {
          if (status.state === 'occupied' || status.state === 'blocked') {
            setHelperMessage(status.reason)
            return
          }

          setHelperMessage('')
          onSelect(card)
        }}
      >
        {isCompact ? (
          <span className="text-xl leading-none md:text-2xl">{suit.symbol}</span>
        ) : (
          <>
            <span className="text-base font-semibold leading-none md:text-lg">{card[0]}</span>
            <span className="self-end text-xl leading-none md:text-2xl">{suit.symbol}</span>
          </>
        )}
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-0 py-0 backdrop-blur-sm md:px-6 md:py-4">
      <div
        className="flex h-full w-full max-w-[1180px] flex-col overflow-hidden rounded-none border-0 bg-slate-950/96 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+1rem)] shadow-table md:h-auto md:max-h-[calc(100dvh-2rem)] md:rounded-[2rem] md:border md:border-white/10 md:px-6 md:pb-6 md:pt-6"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex flex-col gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.34em] text-brass-300/70">
              Card Picker
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-brass-200">{title}</h2>
            {visibleHelperMessage ? (
              <p className="mt-2 max-w-2xl text-sm text-slate-300/80">
                {visibleHelperMessage}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-full border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-100 transition hover:bg-amber-500/20"
              onClick={onClear}
            >
              Clear Card
            </button>
            <button
              type="button"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/10"
              onClick={handleAttemptClose}
            >
              Done
            </button>
          </div>
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-auto pb-1 md:mt-5 md:max-h-[68vh]">
          <div className="space-y-2.5 md:hidden">
            {RANKS.map((rank) => (
              <div
                key={`mobile-rank-${rank}`}
                className="grid grid-cols-[2.75rem_repeat(4,minmax(0,1fr))] gap-2"
              >
                <div className="flex items-center justify-center rounded-xl border border-white/10 bg-white/5 text-base font-semibold text-brass-200">
                  {rank}
                </div>

                {SUITS.map((suit) => renderCardButton(`${rank}${suit.key}`, suit, true))}
              </div>
            ))}
          </div>

          <div className="hidden min-w-[58rem] space-y-3 md:block">
            {SUITS.map((suit) => (
              <div
                key={suit.key}
                className="grid grid-cols-[7rem_repeat(13,minmax(0,1fr))] gap-2"
              >
                <div
                  className={`flex items-center justify-start gap-2 rounded-2xl border px-3 py-2 ${suit.borderColor} ${suit.chipColor}`}
                >
                  <span className={`text-3xl leading-none ${suit.textColor}`}>{suit.symbol}</span>
                </div>

                {RANKS.map((rank) => renderCardButton(`${rank}${suit.key}`, suit))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default CardPicker
