const SUITS = ['d', 'c', 'h', 's']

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

export const RANKS_DESC = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2']
export const MATRIX_SIZE = 13
export const TOTAL_HAND_CLASSES = 169
export const TOTAL_COMBOS = 1326
export const FULL_WEIGHT_BP = 10000
export const HALF_WEIGHT_BP = 5000

// Source ordering: preFlop-rank.csv from the researched preflophands.com ranking scrape.
const PRE_FLOP_HAND_RANKING = [
  'AA',
  'KK',
  'QQ',
  'AKs',
  'JJ',
  'AQs',
  'KQs',
  'AJs',
  'KJs',
  'TT',
  'AKo',
  'ATs',
  'QJs',
  'KTs',
  'QTs',
  'JTs',
  '99',
  'AQo',
  'A9s',
  'KQo',
  '88',
  'K9s',
  'T9s',
  'A8s',
  'Q9s',
  'J9s',
  'AJo',
  'A5s',
  '77',
  'A7s',
  'KJo',
  'A4s',
  'A3s',
  'A6s',
  'QJo',
  '66',
  'K8s',
  'T8s',
  'A2s',
  '98s',
  'J8s',
  'ATo',
  'Q8s',
  'K7s',
  'KTo',
  '55',
  'JTo',
  '87s',
  'QTo',
  '44',
  '33',
  '22',
  'K6s',
  '97s',
  'K5s',
  '76s',
  'T7s',
  'K4s',
  'K3s',
  'K2s',
  'Q7s',
  '86s',
  '65s',
  'J7s',
  '54s',
  'Q6s',
  '75s',
  '96s',
  'Q5s',
  '64s',
  'Q4s',
  'Q3s',
  'T9o',
  'T6s',
  'Q2s',
  'A9o',
  '53s',
  '85s',
  'J6s',
  'J9o',
  'K9o',
  'J5s',
  'Q9o',
  '43s',
  '74s',
  'J4s',
  'J3s',
  '95s',
  'J2s',
  '63s',
  'A8o',
  '52s',
  'T5s',
  '84s',
  'T4s',
  'T3s',
  '42s',
  'T2s',
  '98o',
  'T8o',
  'A5o',
  'A7o',
  '73s',
  'A4o',
  '32s',
  '94s',
  '93s',
  'J8o',
  'A3o',
  '62s',
  '92s',
  'K8o',
  'A6o',
  '87o',
  'Q8o',
  '83s',
  'A2o',
  '82s',
  '97o',
  '72s',
  '76o',
  'K7o',
  '65o',
  'T7o',
  'K6o',
  '86o',
  '54o',
  'K5o',
  'J7o',
  '75o',
  'Q7o',
  'K4o',
  'K3o',
  '96o',
  'K2o',
  '64o',
  'Q6o',
  '53o',
  '85o',
  'T6o',
  'Q5o',
  '43o',
  'Q4o',
  'Q3o',
  '74o',
  'Q2o',
  'J6o',
  '63o',
  'J5o',
  '95o',
  '52o',
  'J4o',
  'J3o',
  '42o',
  'J2o',
  '84o',
  'T5o',
  'T4o',
  '32o',
  'T3o',
  '73o',
  'T2o',
  '62o',
  '94o',
  '93o',
  '92o',
  '83o',
  '82o',
  '72o',
]

const cardId = (rank, suit) => (RANK_TO_INDEX[rank] << 2) | SUITS.indexOf(suit)

export const parseCardCode = (card) => {
  if (!card || card.length !== 2) {
    return null
  }

  const rank = card[0]?.toUpperCase()
  const suit = card[1]?.toLowerCase()

  if (!(rank in RANK_TO_INDEX) || !SUITS.includes(suit)) {
    return null
  }

  return cardId(rank, suit)
}

const comboIndex = (cardA, cardB) => {
  const low = Math.min(cardA, cardB)
  const high = Math.max(cardA, cardB)
  let index = 0

  for (let card = 0; card < low; card += 1) {
    index += 52 - card - 1
  }

  return index + (high - low - 1)
}

const handClassForCell = (rowIndex, columnIndex) => {
  const firstRank = RANKS_DESC[rowIndex]
  const secondRank = RANKS_DESC[columnIndex]

  if (rowIndex === columnIndex) {
    return `${firstRank}${secondRank}`
  }

  if (rowIndex < columnIndex) {
    return `${firstRank}${secondRank}s`
  }

  return `${secondRank}${firstRank}o`
}

const expandHandClassCombos = (handClass) => {
  if (handClass.length === 2) {
    const [rank] = handClass
    const combos = []

    for (let first = 0; first < SUITS.length; first += 1) {
      for (let second = first + 1; second < SUITS.length; second += 1) {
        combos.push(
          comboIndex(cardId(rank, SUITS[first]), cardId(rank, SUITS[second])),
        )
      }
    }

    return combos
  }

  const [highRank, lowRank, suitedFlag] = handClass
  const combos = []

  for (let first = 0; first < SUITS.length; first += 1) {
    for (let second = 0; second < SUITS.length; second += 1) {
      const isSuited = first === second

      if (suitedFlag === 's' && !isSuited) {
        continue
      }

      if (suitedFlag === 'o' && isSuited) {
        continue
      }

      combos.push(
        comboIndex(
          cardId(highRank, SUITS[first]),
          cardId(lowRank, SUITS[second]),
        ),
      )
    }
  }

  return combos
}

const expandHandClassCardPairs = (handClass) => {
  if (handClass.length === 2) {
    const [rank] = handClass
    const pairs = []

    for (let first = 0; first < SUITS.length; first += 1) {
      for (let second = first + 1; second < SUITS.length; second += 1) {
        pairs.push([cardId(rank, SUITS[first]), cardId(rank, SUITS[second])])
      }
    }

    return pairs
  }

  const [highRank, lowRank, suitedFlag] = handClass
  const pairs = []

  for (let first = 0; first < SUITS.length; first += 1) {
    for (let second = 0; second < SUITS.length; second += 1) {
      const isSuited = first === second

      if (suitedFlag === 's' && !isSuited) {
        continue
      }

      if (suitedFlag === 'o' && isSuited) {
        continue
      }

      pairs.push([cardId(highRank, SUITS[first]), cardId(lowRank, SUITS[second])])
    }
  }

  return pairs
}

export const MATRIX_CELLS = Array.from(
  { length: TOTAL_HAND_CLASSES },
  (_, index) => {
    const row = Math.floor(index / MATRIX_SIZE)
    const column = index % MATRIX_SIZE
    const handClass = handClassForCell(row, column)

    return {
      index,
      row,
      column,
      handClass,
      combos: expandHandClassCombos(handClass),
      comboCards: expandHandClassCardPairs(handClass),
    }
  },
)

const COMBO_CARD_PAIRS = Array.from({ length: TOTAL_COMBOS }, () => null)

MATRIX_CELLS.forEach((cell) => {
  cell.combos.forEach((combo, comboOffset) => {
    COMBO_CARD_PAIRS[combo] = cell.comboCards[comboOffset]
  })
})

const HAND_CLASS_TO_INDEX = Object.fromEntries(
  MATRIX_CELLS.map((cell) => [cell.handClass, cell.index]),
)

const normalizePercentile = (percentile) =>
  Math.max(0, Math.min(100, Math.round(percentile)))

const weightedComboCount = (weightsBp) =>
  weightsBp.reduce((sum, weight) => sum + weight, 0) / FULL_WEIGHT_BP

const createEmptyWeights = () => Array.from({ length: TOTAL_COMBOS }, () => 0)

export const createEmptyMatrix = () =>
  Array.from({ length: TOTAL_HAND_CLASSES }, () => 0)

const buildRange = ({
  mode,
  percentile = 0,
  direction = 'top',
  source,
  label,
  matrixBp,
  weightsBp,
}) => {
  const approxCombos = Number(weightedComboCount(weightsBp).toFixed(2))

  return {
    mode,
    percentile,
    direction,
    source,
    label,
    encoding: 'dense_bp_v1',
    approxCombos,
    widthPct: Number(((approxCombos / TOTAL_COMBOS) * 100).toFixed(1)),
    matrixBp,
    weightsBp,
  }
}

export const createEmptyRange = () =>
  buildRange({
    mode: 'empty',
    percentile: 0,
    direction: 'top',
    source: 'matrix-v1',
    label: 'No Range',
    matrixBp: createEmptyMatrix(),
    weightsBp: createEmptyWeights(),
  })

export const createAnyTwoRange = () =>
  buildRange({
    mode: 'preset',
    percentile: 100,
    direction: 'top',
    source: 'preflop-ranking-v1',
    label: 'Any Two',
    matrixBp: Array.from({ length: TOTAL_HAND_CLASSES }, () => FULL_WEIGHT_BP),
    weightsBp: Array.from({ length: TOTAL_COMBOS }, () => FULL_WEIGHT_BP),
  })

export const createRangeFromMatrix = ({
  matrixBp,
  label = 'Custom',
  mode = 'custom',
  source = 'matrix-v1',
}) => {
  const safeMatrix = Array.isArray(matrixBp) && matrixBp.length === TOTAL_HAND_CLASSES
    ? [...matrixBp]
    : createEmptyMatrix()
  const weightsBp = createEmptyWeights()

  safeMatrix.forEach((weight, index) => {
    if (weight <= 0) {
      return
    }

    MATRIX_CELLS[index].combos.forEach((combo) => {
      weightsBp[combo] = weight
    })
  })

  return buildRange({
    mode,
    source,
    label,
    matrixBp: safeMatrix,
    weightsBp,
  })
}

export const createPercentileRange = ({
  percentile,
  direction = 'top',
}) => {
  const safePercentile = normalizePercentile(percentile)

  if (safePercentile === 100 && direction === 'top') {
    return createAnyTwoRange()
  }

  if (safePercentile === 0) {
    return buildRange({
      mode: 'preset',
      percentile: 0,
      direction,
      source: 'preflop-ranking-v1',
      label: `${direction === 'bottom' ? 'Bottom' : 'Top'} 0%`,
      matrixBp: createEmptyMatrix(),
      weightsBp: createEmptyWeights(),
    })
  }

  const weightsBp = createEmptyWeights()
  const matrixBp = createEmptyMatrix()
  const ranking =
    direction === 'bottom'
      ? [...PRE_FLOP_HAND_RANKING].reverse()
      : PRE_FLOP_HAND_RANKING

  let remainingUnits = Math.round(
    (safePercentile / 100) * TOTAL_COMBOS * FULL_WEIGHT_BP,
  )

  ranking.forEach((handClass) => {
    if (remainingUnits <= 0) {
      return
    }

    const combos = expandHandClassCombos(handClass)
    const fullClassUnits = combos.length * FULL_WEIGHT_BP
    const matrixIndex = HAND_CLASS_TO_INDEX[handClass]

    if (remainingUnits >= fullClassUnits) {
      combos.forEach((index) => {
        weightsBp[index] = FULL_WEIGHT_BP
      })
      matrixBp[matrixIndex] = FULL_WEIGHT_BP
      remainingUnits -= fullClassUnits
      return
    }

    const partialWeight = Math.max(
      0,
      Math.min(FULL_WEIGHT_BP, Math.round(remainingUnits / combos.length)),
    )

    combos.forEach((index) => {
      weightsBp[index] = partialWeight
    })
    matrixBp[matrixIndex] = partialWeight
    remainingUnits = 0
  })

  return buildRange({
    mode: 'preset',
    percentile: safePercentile,
    direction,
    source: 'preflop-ranking-v1',
    label: `${direction === 'bottom' ? 'Bottom' : 'Top'} ${safePercentile}%`,
    matrixBp,
    weightsBp,
  })
}

export const rangeHasLiveCombo = (weightsBp, deadCards) => {
  if (!Array.isArray(weightsBp) || weightsBp.length !== TOTAL_COMBOS) {
    return false
  }

  const deadCardSet = deadCards instanceof Set ? deadCards : new Set(deadCards)

  for (let combo = 0; combo < TOTAL_COMBOS; combo += 1) {
    if ((weightsBp[combo] ?? 0) <= 0) {
      continue
    }

    const [cardA, cardB] = COMBO_CARD_PAIRS[combo]

    if (!deadCardSet.has(cardA) && !deadCardSet.has(cardB)) {
      return true
    }
  }

  return false
}
