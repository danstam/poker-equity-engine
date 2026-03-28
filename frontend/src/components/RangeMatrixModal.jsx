import { useEffect, useMemo, useState } from 'react'

import {
  createAnyTwoRange,
  createEmptyRange,
  createPercentileRange,
  createRangeFromMatrix,
  FULL_WEIGHT_BP,
  HALF_WEIGHT_BP,
  MATRIX_CELLS,
  RANKS_DESC,
} from '../lib/preflopRange'
import { useHandStore } from '../store/useHandStore'

const RANK_TO_INDEX = {
  '2': 0,
  '3': 1,
  '4': 2,
  '5': 3,
  '6': 4,
  '7': 5,
  '8': 6,
  '9': 7,
  T: 8,
  J: 9,
  Q: 10,
  K: 11,
  A: 12,
}

const SUIT_TO_INDEX = {
  d: 0,
  c: 1,
  h: 2,
  s: 3,
}

const parseCard = (card) => {
  if (!card || card.length !== 2) {
    return null
  }

  const rank = card[0]?.toUpperCase()
  const suit = card[1]?.toLowerCase()

  if (!(rank in RANK_TO_INDEX) || !(suit in SUIT_TO_INDEX)) {
    return null
  }

  return (RANK_TO_INDEX[rank] << 2) | SUIT_TO_INDEX[suit]
}

const nextWeight = (weight) => {
  if (weight <= 0) {
    return HALF_WEIGHT_BP
  }

  if (weight < FULL_WEIGHT_BP) {
    return FULL_WEIGHT_BP
  }

  return 0
}

const ACTIVE_PRESET_PERCENTILES = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]
const FOLDED_PRESET_PERCENTILES = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]

const buildPercentilePresets = (direction, percentiles) =>
  percentiles.map((percentile) => ({
    label: `${direction === 'bottom' ? 'Bottom' : 'Top'} ${percentile}%`,
    range: createPercentileRange({ percentile, direction }),
  }))

const ACTIVE_PRESETS = [
  { label: 'Any Two', range: createAnyTwoRange() },
  ...buildPercentilePresets('top', ACTIVE_PRESET_PERCENTILES),
  { label: 'Clear', range: createEmptyRange() },
]

const FOLDED_PRESETS = [
  ...buildPercentilePresets('bottom', FOLDED_PRESET_PERCENTILES),
  { label: 'Clear', range: createEmptyRange() },
]

const presetButtonsForState = (seatState) => {
  if (seatState === 'PRE_FLOP_FOLD') {
    return FOLDED_PRESETS
  }

  return ACTIVE_PRESETS
}

const cellTone = (weight) => {
  if (weight >= FULL_WEIGHT_BP) {
    return 'border-emerald-300/50 bg-emerald-400/25 text-emerald-100'
  }

  if (weight > 0) {
    return 'border-amber-300/50 bg-amber-300/20 text-amber-50'
  }

  return 'border-white/10 bg-slate-950/80 text-slate-300 hover:border-white/20 hover:bg-white/10'
}

function RangeMatrixModal({ isOpen, seat, onClose, onSaveRange }) {
  const [draftRange, setDraftRange] = useState(() => createEmptyRange())
  const heroCards = useHandStore((state) => state.heroCards)
  const boardCards = useHandStore((state) => state.boardCards)

  useEffect(() => {
    if (!isOpen || !seat) {
      return
    }

    setDraftRange(seat.range)
  }, [isOpen, seat])

  useEffect(() => {
    if (!isOpen) {
      return undefined
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isOpen, onClose])

  const presets = useMemo(
    () => presetButtonsForState(seat?.state),
    [seat?.state],
  )
  const deadCards = useMemo(
    () =>
      [...heroCards, ...boardCards]
        .filter(Boolean)
        .map((card) => parseCard(card))
        .filter((cardId) => cardId !== null),
    [boardCards, heroCards],
  )
  const deadCardSet = useMemo(() => new Set(deadCards), [deadCards])
  const liveStats = useMemo(() => {
    const totalAvailableCombos =
      ((52 - deadCards.length) * (51 - deadCards.length)) / 2

    let liveWeightedCombos = 0

    const perCell = MATRIX_CELLS.map((cell, index) => {
      const liveComboCount = cell.comboCards.reduce((count, [cardA, cardB]) => {
        if (deadCardSet.has(cardA) || deadCardSet.has(cardB)) {
          return count
        }

        return count + 1
      }, 0)
      const totalComboCount = cell.comboCards.length
      const weight = draftRange.matrixBp[index] ?? 0

      liveWeightedCombos += (liveComboCount * weight) / FULL_WEIGHT_BP

      return {
        liveComboCount,
        totalComboCount,
      }
    })

    return {
      perCell,
      liveWeightedCombos: Number(liveWeightedCombos.toFixed(2)),
      totalAvailableCombos,
      liveWidthPct:
        totalAvailableCombos > 0
          ? Number(((liveWeightedCombos / totalAvailableCombos) * 100).toFixed(1))
          : 0,
    }
  }, [deadCardSet, deadCards.length, draftRange.matrixBp])

  if (!isOpen || !seat) {
    return null
  }

  const handlePreset = (nextRange) => {
    setDraftRange(nextRange)
  }

  const handleCellClick = (matrixIndex) => {
    const nextMatrix = [...draftRange.matrixBp]
    nextMatrix[matrixIndex] = nextWeight(nextMatrix[matrixIndex])

    setDraftRange(
      createRangeFromMatrix({
        matrixBp: nextMatrix,
        label: 'Custom',
      }),
    )
  }

  const handleSave = () => {
    onSaveRange(seat.id, draftRange)
    onClose()
  }

  const modeLabel = draftRange.mode === 'custom' ? 'Custom' : draftRange.label

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-0 py-0 backdrop-blur-sm md:px-4 md:py-6">
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-none border-0 bg-slate-950/95 shadow-table md:max-h-[calc(100dvh-2rem)] md:rounded-[2rem] md:border md:border-white/10">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 pb-4 pt-[calc(env(safe-area-inset-top)+1rem)] md:px-5 md:py-4">
          <div>
            <p className="text-[0.62rem] uppercase tracking-[0.3em] text-brass-300/70">
              Seat {seat.id}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-brass-200">
              {seat.state === 'PRE_FLOP_FOLD'
                ? 'Edit Folded Range'
                : 'Edit Live Range'}
            </h2>
          </div>

          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[0.62rem] uppercase tracking-[0.2em] text-slate-300">
            {modeLabel}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-5 px-4 py-5 md:px-5">
            <div>
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.24em] text-slate-400">
                Quick Presets
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map((preset) => (
                <button
                  key={`${seat.state}-${preset.label}`}
                  type="button"
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 transition hover:border-brass-300/50 hover:bg-brass-200/10"
                  onClick={() => handlePreset(preset.range)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[720px] space-y-1.5">
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: '28px repeat(13, minmax(0, 1fr))' }}
                >
                  <div />
                  {RANKS_DESC.map((rank) => (
                    <div
                      key={`col-${rank}`}
                      className="text-center text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-slate-400"
                    >
                      {rank}
                    </div>
                  ))}

                  {RANKS_DESC.map((rank, rowIndex) => (
                    <div
                      key={`row-${rank}`}
                      className="contents"
                    >
                      <div className="flex items-center justify-center text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-slate-400">
                        {rank}
                      </div>

                      {RANKS_DESC.map((_, columnIndex) => {
                        const matrixIndex = rowIndex * 13 + columnIndex
                        const cell = MATRIX_CELLS[matrixIndex]
                        const weight = draftRange.matrixBp[matrixIndex] ?? 0
                        const { liveComboCount, totalComboCount } = liveStats.perCell[matrixIndex]
                        const isBlocked = liveComboCount < totalComboCount
                        const isFullyBlocked = liveComboCount === 0

                        return (
                          <button
                            key={cell.handClass}
                            type="button"
                            className={[
                              'flex h-12 items-center justify-center rounded-xl border px-1.5 py-1 text-center text-[0.78rem] font-semibold tracking-tight transition',
                              cellTone(weight),
                              isBlocked ? 'ring-1 ring-white/10' : '',
                              isFullyBlocked && weight <= 0 ? 'opacity-45' : '',
                            ].join(' ')}
                            onClick={() => handleCellClick(matrixIndex)}
                            title={`${cell.handClass}: ${liveComboCount}/${totalComboCount} live`}
                          >
                            <span>{cell.handClass}</span>
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {deadCards.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[1.2rem] border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
                <span className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-400">
                  Blockers
                </span>
                {[...heroCards, ...boardCards]
                  .filter(Boolean)
                  .map((card) => (
                    <span
                      key={`blocker-${card}`}
                      className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-200"
                    >
                      {card}
                    </span>
                  ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-white/10 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4 md:px-5 md:py-4">
          <button
            type="button"
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            onClick={onClose}
          >
            Back
          </button>
          <button
            type="button"
            className="rounded-full border border-brass-300/40 bg-brass-200/15 px-4 py-2 text-sm font-semibold text-brass-100 transition hover:bg-brass-200/25"
            onClick={handleSave}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  )
}

export default RangeMatrixModal
