import { LANDING_PAGE_CONTENT } from '../content/landingPageContent'
import BrandMark from './BrandMark'

function LandingPage({ isLaunching, onLaunchApp }) {
  const copy = LANDING_PAGE_CONTENT

  const handleLaunchClick = () => onLaunchApp()

  return (
    <div className="landing-page">
      <div className="landing-page__halo landing-page__halo--north" />
      <div className="landing-page__halo landing-page__halo--east" />
      <div className="landing-page__halo landing-page__halo--south" />

      <header className="landing-nav">
        <div className="landing-nav__inner">
          <a href="#top" className="landing-nav__brand">
            <BrandMark subtitle={copy.brandSubtitle} />
          </a>

          <div className="landing-nav__actions">
            <a href="#capabilities" className="landing-nav__link">
              {copy.nav.capabilities}
            </a>
            <a href="#how-it-works" className="landing-nav__link">
              {copy.nav.howItWorks}
            </a>
            <a href="#pricing" className="landing-nav__link">
              {copy.nav.pricing}
            </a>
            <button
              type="button"
              className="landing-button landing-button--nav"
              onClick={handleLaunchClick}
              disabled={isLaunching}
            >
              {copy.nav.launch}
            </button>
          </div>
        </div>
      </header>

      <main className="landing-main" id="top">
        <section className="landing-hero">
          <div className="landing-hero__copy">
            <div className="landing-hero__meta landing-reveal" style={{ '--delay': '0.06s' }}>
              <p className="landing-eyebrow">
                {copy.hero.eyebrow}
              </p>
              <span className="landing-beta-pill">{copy.beta.label}</span>
            </div>
            <h1 className="landing-hero__title landing-reveal" style={{ '--delay': '0.12s' }}>
              {copy.hero.title}
            </h1>
            <p className="landing-hero__body landing-reveal" style={{ '--delay': '0.18s' }}>
              {copy.hero.body}
            </p>

            <div className="landing-hero__actions landing-reveal" style={{ '--delay': '0.24s' }}>
              <button
                type="button"
                className="landing-button landing-button--primary"
                onClick={handleLaunchClick}
                disabled={isLaunching}
              >
                {copy.hero.launchCta}
              </button>
              <a href="#how-it-works" className="landing-button landing-button--ghost">
                {copy.hero.howItWorksCta}
              </a>
            </div>

            <div className="landing-proof-grid landing-reveal" style={{ '--delay': '0.3s' }}>
              {copy.proofPoints.map((point) => (
                <article key={point.label} className="landing-proof-card">
                  <span className="landing-proof-card__value">{point.value}</span>
                  <span className="landing-proof-card__label">{point.label}</span>
                </article>
              ))}
            </div>
          </div>

          <div className="landing-hero__visual landing-reveal" style={{ '--delay': '0.16s' }}>
            <div className="landing-visual">
              <div className="landing-visual__mesh" />
              <div className="landing-visual__beam landing-visual__beam--one" />
              <div className="landing-visual__beam landing-visual__beam--two" />
              <div className="landing-visual__beam landing-visual__beam--three" />

              <svg
                className="landing-visual__svg"
                viewBox="0 0 720 540"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="signalPrimary" x1="0%" x2="100%" y1="0%" y2="0%">
                    <stop offset="0%" stopColor="#e8dcc2" />
                    <stop offset="45%" stopColor="#70d5ae" />
                    <stop offset="100%" stopColor="#a36bff" />
                  </linearGradient>
                  <linearGradient id="signalSecondary" x1="0%" x2="100%" y1="0%" y2="0%">
                    <stop offset="0%" stopColor="rgba(232,220,194,0.1)" />
                    <stop offset="100%" stopColor="rgba(163,107,255,0.6)" />
                  </linearGradient>
                </defs>

                <g className="landing-visual__gridlines">
                  {Array.from({ length: 8 }, (_, index) => (
                    <line
                      key={`h-${index}`}
                      x1="0"
                      x2="720"
                      y1={60 + index * 58}
                      y2={60 + index * 58}
                    />
                  ))}
                  {Array.from({ length: 9 }, (_, index) => (
                    <line
                      key={`v-${index}`}
                      x1={56 + index * 76}
                      x2={56 + index * 76}
                      y1="0"
                      y2="540"
                    />
                  ))}
                </g>

                <path
                  className="landing-visual__curve landing-visual__curve--ghost"
                  d="M0 370C60 358 92 284 138 280C188 275 216 358 270 360C352 362 374 194 462 188C540 183 572 300 646 296C680 294 700 280 720 264"
                />
                <path
                  className="landing-visual__curve landing-visual__curve--secondary"
                  d="M0 404C74 394 118 212 176 208C246 203 244 320 314 320C400 320 416 126 508 120C580 115 606 210 676 210C694 210 708 204 720 194"
                />
                <path
                  className="landing-visual__curve landing-visual__curve--primary"
                  d="M0 388C68 380 108 246 162 244C228 242 244 356 308 356C404 356 408 150 510 146C598 144 618 258 684 258C698 258 710 252 720 242"
                />
                <circle className="landing-visual__node" cx="162" cy="244" r="6" />
                <circle className="landing-visual__node" cx="308" cy="356" r="6" />
                <circle className="landing-visual__node" cx="510" cy="146" r="6" />
                <circle className="landing-visual__node" cx="684" cy="258" r="6" />
              </svg>

              <article className="landing-visual-card landing-visual-card--north">
                <span className="landing-visual-card__eyebrow">{copy.visualCards.north.eyebrow}</span>
                <strong>{copy.visualCards.north.title}</strong>
                <p>{copy.visualCards.north.body}</p>
              </article>

              <article className="landing-visual-card landing-visual-card--east">
                <span className="landing-visual-card__eyebrow">{copy.visualCards.east.eyebrow}</span>
                <strong>{copy.visualCards.east.title}</strong>
                <p>{copy.visualCards.east.body}</p>
              </article>

              <article className="landing-visual-card landing-visual-card--south">
                <span className="landing-visual-card__eyebrow">{copy.visualCards.south.eyebrow}</span>
                <strong>{copy.visualCards.south.title}</strong>
                <p>{copy.visualCards.south.body}</p>
              </article>
            </div>
          </div>
        </section>

        <section className="landing-section landing-section--capabilities" id="capabilities">
          <div className="landing-section__header">
            <p className="landing-eyebrow">{copy.capabilities.eyebrow}</p>
            <h2>{copy.capabilities.title}</h2>
            <p>{copy.capabilities.body}</p>
          </div>

          <div className="landing-capability-grid">
            {copy.capabilities.items.map((capability) => (
              <article key={capability.title} className="landing-capability-card">
                <span className="landing-capability-card__tag">{capability.tag}</span>
                <h3>{capability.title}</h3>
                <p>{capability.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-section--why">
          <div className="landing-section__header">
            <p className="landing-eyebrow">{copy.whyRangeLab.eyebrow}</p>
            <h2>{copy.whyRangeLab.title}</h2>
            <p>{copy.whyRangeLab.body}</p>
          </div>

          <div className="landing-why-grid">
            {copy.whyRangeLab.points.map((point) => (
              <article key={point.title} className="landing-why-card">
                <h3>{point.title}</h3>
                <p>{point.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-section--how-it-works" id="how-it-works">
          <div className="landing-section__header">
            <p className="landing-eyebrow">{copy.howItWorks.eyebrow}</p>
            <h2>{copy.howItWorks.title}</h2>
            <p>{copy.howItWorks.body}</p>
          </div>

          <div className="landing-how-grid">
            {copy.howItWorks.sections.map((section, index) => (
              <article key={section.title} className="landing-how-card">
                <span className="landing-how-card__step">
                  Step {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{section.title}</h3>
                <div className="landing-how-card__body">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-section--pricing" id="pricing">
          <div className="landing-section__header">
            <p className="landing-eyebrow">{copy.pricing.eyebrow}</p>
            <h2>{copy.pricing.title}</h2>
          </div>

          <article className="landing-pricing-beta">
            <span className="landing-pricing-beta__label">{copy.beta.label}</span>
            <div className="landing-pricing-beta__copy">
              <p>{copy.pricing.betaBody}</p>
            </div>
          </article>
        </section>

        <section className="landing-cta">
          <div className="landing-cta__copy">
            <p className="landing-eyebrow">{copy.cta.eyebrow}</p>
            <h2>{copy.cta.title}</h2>
            <p>{copy.cta.body}</p>
          </div>

          <button
            type="button"
            className="landing-button landing-button--primary"
            onClick={handleLaunchClick}
            disabled={isLaunching}
          >
            {copy.cta.button}
          </button>
        </section>
      </main>
    </div>
  )
}

export default LandingPage
