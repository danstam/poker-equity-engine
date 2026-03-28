export const LANDING_PAGE_CONTENT = {
  metadata: {
    title: 'RangeLab | Precision Equity Simulation',
    description:
      "RangeLab is a Hold'em equity simulator for weighted ranges, dead-card handling, bunching effects, and realistic multi-way poker spots.",
  },
  brandSubtitle: 'Poker Equity Simulator',
  beta: {
    label: 'Public Beta',
  },
  nav: {
    capabilities: 'What It Does',
    howItWorks: 'How It Works',
    pricing: 'Pricing',
    launch: 'Launch App',
  },
  hero: {
    eyebrow: 'Poker Equity Simulator',
    title: 'Analyze poker equity in realistic multi-way spots.',
    body:
      "RangeLab is a professional Hold'em simulator built for weighted ranges, dead-card handling, bunching effects, and multi-way equity.",
    launchCta: 'Launch App',
    howItWorksCta: 'How It Works',
  },
  proofPoints: [
    {
      label: 'Live Monte Carlo recalculation as the spot changes',
      value: '100,000',
    },
    {
      label: '7-card evals/sec in the local native benchmark',
      value: '510M+',
    },
    {
      label: 'Folded-seat card removal is modeled directly in the simulation',
      value: 'Bunching-aware',
    },
  ],
  visualCards: {
    north: {
      eyebrow: 'Inputs',
      title: 'Hero cards, board, and seat states',
      body: 'Start from the exact poker situation you want to analyze.',
    },
    east: {
      eyebrow: 'Ranges',
      title: 'Active and folded pre-flop distributions',
      body: 'Model realistic opponent ranges instead of guessing one exact hand.',
    },
    south: {
      eyebrow: 'Outputs',
      title: 'Win, tie, loss, and equity by seat',
      body: 'Get table-level results from repeated legal runouts of the hand.',
    },
  },
  capabilities: {
    eyebrow: 'What It Does',
    title: 'A poker simulator for the parts of the hand that usually get ignored.',
    body:
      'This tool is built for poker players who want more than a basic equity calculator. It is designed to evaluate realistic table states with meaningful range input and card-removal effects.',
    items: [
      {
        tag: 'Ranges',
        title: 'Assign weighted pre-flop ranges instead of freezing villains to one hand.',
        body:
          'Each active opponent can be modeled with a real starting-hand distribution, so the output reflects a range-vs-range poker spot rather than a single forced combo.',
      },
      {
        tag: 'Card Removal',
        title: 'Account for dead cards and bunching in the same simulation.',
        body:
          'Known hero and board cards are removed up front, while folded ranges still take cards out of the deck during each trial so the model preserves bunching effects correctly.',
      },
      {
        tag: 'Multi-Way',
        title: 'Measure equity across the full table, not a simplified toy version.',
        body:
          'The final result aggregates wins, losses, and ties across repeated legal runouts for the entire poker hand state you built.',
      },
    ],
  },
  whyRangeLab: {
    eyebrow: 'Why RangeLab',
    title: 'Built around the actual spot, not a generic calculator shell.',
    body:
      'RangeLab owns the core simulation stack end to end. Weighted ranges, folded-seat card removal, dead-card validation, and live Monte Carlo reruns are handled inside the same engine, so the model stays tied to the poker situation you actually built.',
    points: [
      {
        title: 'Seat-level equity, not just hero equity',
        body:
          'Every active seat is scored across the full simulation, so villain equities reflect the actual weighted range that was assigned rather than a simplified side calculation.',
      },
      {
        title: 'One engine for sampling and evaluation',
        body:
          'Range selection, dead-card handling, folded-seat removal, board completion, and showdown evaluation all run through the same simulation stack.',
      },
      {
        title: 'Designed for realistic table context',
        body:
          'The output is meant to preserve full-table context instead of flattening the hand into a cleaner but less faithful toy model.',
      },
    ],
  },
  howItWorks: {
    eyebrow: 'How It Works',
    title: 'The engine simulates the poker spot you build directly.',
    body:
      'Once the spot is valid, RangeLab reruns a fresh 100,000-trial Monte Carlo simulation. The engine samples legal holdings from the weighted ranges, completes the board from the live deck, and evaluates every sampled showdown with the native 7-card evaluator.',
    sections: [
      {
        title: 'Assign weighted active ranges',
        paragraphs: [
          'When an active opponent is assigned a pre-flop range, the engine converts that range into a probability matrix over the 1,326 possible two-card starting combinations.',
          'During the simulation, it draws two hole cards for that opponent on every iteration according to the weighted probabilities of the assigned range.',
        ],
      },
      {
        title: 'Remove dead cards and preserve bunching',
        paragraphs: [
          'Known hero cards and visible board cards are marked dead and removed before the engine starts dealing.',
          'To preserve bunching effects, the engine also deals two cards to folded ranges during each iteration and removes those cards from that trial-specific deck before active hands and board runouts are completed.',
        ],
      },
      {
        title: 'Sample legal runouts',
        paragraphs: [
          'After dead cards and folded cards are accounted for, the engine draws the unknown community cards and active opponents from the remaining live deck.',
          'This produces 100,000 legal table runouts for the exact spot you built.',
        ],
      },
      {
        title: 'Aggregate final multi-way equity',
        paragraphs: [
          'Each iteration is scored by the native 7-card evaluator, and the engine records wins, losses, and ties for the hero and each active seat.',
          'Those totals are then converted into final multi-way equity percentages for the full table state.',
        ],
      },
    ],
  },
  pricing: {
    eyebrow: 'Pricing',
    title: 'Currently in beta.',
    betaBody:
      'For now, RangeLab is open with free public access while the project is in beta.',
  },
  cta: {
    eyebrow: 'Open The Tool',
    title: 'Go straight into the simulator and build the exact poker hand you want to test.',
    body: 'Set the cards, assign the ranges, and let the engine calculate the equity.',
    button: 'Launch App',
  },
  transition: {
    eyebrow: '',
    label: 'Entering The Lab',
  },
}
