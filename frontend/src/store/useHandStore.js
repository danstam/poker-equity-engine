import { create } from 'zustand'

import {
  createAnyTwoRange,
  createEmptyRange,
  createPercentileRange,
  createRangeFromMatrix,
} from '../lib/preflopRange'

export const REQUEST_SCHEMA_VERSION = 'equity_request_v1'
export const DEFAULT_TRIALS = 100000
export const DEFAULT_SEED = '1311953615448471124'

const DEFAULT_FOLD_PERCENTILE = 50

const rangeForState = (state, percentile) => {
  if (state === 'ACTIVE') {
    return percentile >= 100 ? createAnyTwoRange() : createPercentileRange({
      percentile: percentile > 0 ? percentile : 100,
      direction: 'top',
    })
  }

  if (state === 'PRE_FLOP_FOLD') {
    return createPercentileRange({
      percentile:
        percentile > 0 ? percentile : DEFAULT_FOLD_PERCENTILE,
      direction: 'bottom',
    })
  }

  return createEmptyRange()
}

const createSeat = (id) => ({
  id,
  state: 'ABSENT',
  range: createEmptyRange(),
})

const nextSeatRange = (seat, nextState) => {
  if (nextState === 'ABSENT') {
    return seat.range
  }

  if (seat.range.mode === 'custom' && seat.range.approxCombos > 0) {
    return createRangeFromMatrix({
      matrixBp: seat.range.matrixBp,
      label: 'Custom',
    })
  }

  return rangeForState(
    nextState,
    seat.range.percentile ||
      (nextState === 'PRE_FLOP_FOLD'
        ? DEFAULT_FOLD_PERCENTILE
        : 100),
  )
}

const createInitialState = () => ({
  schemaVersion: REQUEST_SCHEMA_VERSION,
  requestId: 'frontend-bootstrap',
  trials: DEFAULT_TRIALS,
  seed: DEFAULT_SEED,
  heroCards: ['', ''],
  boardCards: ['', '', '', '', ''],
  seats: Array.from({ length: 8 }, (_, index) => createSeat(index + 1)),
})

export const useHandStore = create((set, get) => ({
  ...createInitialState(),

  setHeroCard: (slotIndex, card) =>
    set((state) => ({
      heroCards: state.heroCards.map((value, index) =>
        index === slotIndex ? card : value,
      ),
    })),

  setBoardCard: (slotIndex, card) =>
    set((state) => ({
      boardCards: state.boardCards.map((value, index) =>
        index === slotIndex ? card : value,
      ),
    })),

  setSeatState: (seatId, nextState) =>
    set((state) => ({
      seats: state.seats.map((seat) =>
        seat.id === seatId
          ? {
              ...seat,
              state: nextState,
              range: nextSeatRange(seat, nextState),
            }
          : seat,
      ),
    })),

  setSeatPercentile: (seatId, nextPercentile) =>
    set((state) => ({
      seats: state.seats.map((seat) =>
        seat.id === seatId
          ? {
              ...seat,
              range: rangeForState(seat.state, nextPercentile),
            }
          : seat,
      ),
    })),

  setSeatRange: (seatId, nextRange) =>
    set((state) => ({
      seats: state.seats.map((seat) =>
        seat.id === seatId ? { ...seat, range: nextRange } : seat,
      ),
    })),

  resetHandState: () => set(createInitialState()),

  buildRequestPayload: (requestIdOverride) => {
    const state = get()

    return {
      schema_version: state.schemaVersion,
      request_id: requestIdOverride ?? state.requestId,
      trials: state.trials,
      seed: state.seed,
      hero_cards: state.heroCards.filter(Boolean),
      board_cards: state.boardCards.filter(Boolean),
      seats: state.seats.map((seat) => {
        if (seat.state === 'ABSENT') {
          return {
            seat_index: seat.id,
            state: seat.state,
          }
        }

        return {
          seat_index: seat.id,
          state: seat.state,
          range: {
            encoding: seat.range.encoding,
            weights_bp: seat.range.weightsBp,
          },
        }
      }),
    }
  },
}))
