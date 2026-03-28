import { useId } from 'react'

function BrandMark({ compact = false, subtitle = 'Poker Equity Simulator' }) {
  const sigmaGradientId = useId()
  const shouldShowSubtitle = !compact && Boolean(subtitle)

  return (
    <span className={`brand-mark ${compact ? 'brand-mark--compact' : ''}`}>
      <svg
        className="brand-mark__glyph"
        viewBox="0 0 100 100"
        aria-hidden="true"
        role="presentation"
      >
        <defs>
          <linearGradient
            id={sigmaGradientId}
            x1="14"
            y1="16"
            x2="84"
            y2="84"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#d7bc7d" />
            <stop offset="24%" stopColor="#f8f3e8" />
            <stop offset="66%" stopColor="#70d5ae" />
            <stop offset="100%" stopColor="#8f63e4" />
          </linearGradient>
        </defs>

        <path
          className="brand-mark__sigma"
          d="M15 16H84V40H71V28H37L58 50L37 72H71V60H84V84H15L44 50L15 16Z"
          style={{ fill: `url(#${sigmaGradientId})` }}
        />
      </svg>

      <span className="brand-mark__copy">
        <span className="brand-mark__title">RangeLab</span>
        {shouldShowSubtitle ? (
          <span className="brand-mark__subtitle">{subtitle}</span>
        ) : null}
      </span>
    </span>
  )
}

export default BrandMark
