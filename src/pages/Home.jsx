import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HeroPicture, ProductPicture } from '../components/Picture.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Stars from '../components/Stars.jsx';
import { useCarousel, useNewsletterDraft } from '../context/StoreContext.jsx';
import { apiPost } from '../lib/api.js';
import { formatPrice } from '../lib/format.js';
import { later } from '../lib/later.js';
import { loadSearch } from '../lib/loaders.js';
import { memo } from '../lib/memo.js';
import { Link } from '../lib/router.jsx';
import { useSearch } from '../lib/use-search.js';

// Each interactive part is a component of its own, so that using it does not render the rest of the page.

const Slide = memo(({ slide }) => (
  <article className="carousel-slide" data-testid="carousel-slide">
    <div className="carousel-slide-media">
      <ProductPicture
        src={slide.image}
        phone="large"
        sizes="(max-width: 640px) max(100vw - 42px, 250px), min(52vw, 597px)"
        alt={slide.name}
        loading="lazy"
      />
    </div>
    <div className="carousel-copy">
      <p className="eyebrow">{slide.badge}</p>
      <h3>{slide.name}</h3>
      <p>{slide.shortDescription}</p>
      <div className="carousel-meta">
        <Stars rating={slide.rating} />
        <span>{slide.reviewCount} reviews</span>
      </div>
      <Link className="text-link" to={`/product/${slide.slug}`}>
        View piece <i className="fa-solid fa-arrow-right" aria-hidden="true" />
      </Link>
    </div>
  </article>
));

const Carousel = memo(function Carousel({ slides }) {
  const [carouselIndex, setCarouselIndex] = useCarousel();
  const carouselRef = useRef(null);

  // Slides are lazy, but once the carousel is on screen all of them load, so that moving it never shows a gap.
  useEffect(() => {
    const loadAll = () => {
      for (const image of carouselRef.current.querySelectorAll('img')) image.loading = 'eager';
    };
    if (typeof IntersectionObserver === 'undefined') return loadAll();
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadAll();
        observer.disconnect();
      }
    });
    observer.observe(carouselRef.current);
    return () => observer.disconnect();
  }, []);

  const safeIndex = carouselIndex % slides.length;
  const activeSlide = slides[safeIndex];

  const goNext = () => {
    setCarouselIndex((index) => (index + 1) % slides.length);
  };

  const goPrev = () => {
    setCarouselIndex((index) => (index - 1 + slides.length) % slides.length);
  };

  return (
    <section className="section carousel-section">
      <div className="container">
        <div className="section-heading">
          <div>
            <p className="eyebrow">The autumn collection</p>
            <h2>Featured pieces</h2>
          </div>
          <div className="carousel-controls">
            <button type="button" data-testid="carousel-prev" className="round-button" onClick={goPrev} aria-label="Previous featured piece">
              <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            </button>
            <button type="button" data-testid="carousel-next" className="round-button" onClick={goNext} aria-label="Next featured piece">
              <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className={later('featured-carousel')} data-testid="featured-carousel" ref={carouselRef}>
          <div className="carousel-track" style={{ transform: `translateX(-${safeIndex * 100}%)` }}>
            {slides.map((slide) => (
              <Slide key={slide.slug} slide={slide} />
            ))}
          </div>
          <div className="carousel-dots" aria-hidden="true">
            {slides.map((slide, index) => (
              <span key={slide.slug} className={index === safeIndex ? 'dot active' : 'dot'} />
            ))}
          </div>
        </div>

        <p className="featured-caption">
          Now showing <strong>{activeSlide.name}</strong> — {activeSlide.categoryLabel.toLowerCase()} from batch{' '}
          {activeSlide.batch}
        </p>
      </div>
    </section>
  );
});

/** The pairings follow whatever is typed into the newsletter field. */
const Pairings = memo(function Pairings({ initial }) {
  const [emailDraft] = useNewsletterDraft();
  const [search] = useSearch(emailDraft !== '');
  const pairings = useMemo(
    () => (emailDraft && search ? search.rankPairings(emailDraft).slice(0, 3) : initial),
    [emailDraft, search, initial],
  );

  return (
    <section className={later('section pairing-section')}>
      <div className="container pairing-inner">
        <div>
          <p className="eyebrow">Studio pairings</p>
          <h2>Chosen for your shelf</h2>
          <p className="muted">
            A quiet recommendation pulled from glaze families, forms, and the way pieces tend to leave the studio
            together.
          </p>
        </div>
        <ul className="pairing-list">
          {pairings.map((pair) => (
            <li key={pair.slug}>
              <Link to={`/product/${pair.slug}`}>
                <span>{pair.name}</span>
                <span className="pairing-price">{formatPrice(pair.price)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
});

const Newsletter = memo(function Newsletter() {
  const [emailDraft, setEmailDraft] = useNewsletterDraft();
  const [newsletterState, setNewsletterState] = useState('idle');
  const [newsletterMessage, setNewsletterMessage] = useState('');

  const handleNewsletter = (event) => {
    event.preventDefault();
    if (!emailDraft.trim()) {
      setNewsletterState('error');
      setNewsletterMessage('Please enter your email address.');
      return;
    }
    setNewsletterState('loading');
    apiPost('/api/newsletter', { email: emailDraft })
      .then(() => {
        setNewsletterState('done');
        setNewsletterMessage('You are on the list. Studio notes arrive once a month, never more.');
        setEmailDraft('');
      })
      .catch((error) => {
        setNewsletterState('error');
        setNewsletterMessage(error.payload?.error || 'Something went wrong. Please try again.');
      });
  };

  return (
    <section className={later('newsletter-section')} id="newsletter">
      <div className="container newsletter-inner">
        <div>
          <p className="eyebrow">Studio notes</p>
          <h2>First look at each glaze run</h2>
          <p className="muted">
            One short letter a month: what came out of the kiln, what is nearly gone, and occasional seconds at
            studio prices.
          </p>
        </div>
        <form className="newsletter-form" onSubmit={handleNewsletter}>
          <label htmlFor="newsletter-email">Email address</label>
          <div className="newsletter-row">
            <input
              id="newsletter-email"
              data-testid="newsletter-email"
              type="email"
              name="email"
              placeholder="you@example.com"
              autocomplete="email"
              value={emailDraft}
              onFocus={() => loadSearch().catch(() => {})}
              onInput={(event) => setEmailDraft(event.target.value)}
            />
            <button type="submit" className="btn btn-clay" data-testid="newsletter-submit" disabled={newsletterState === 'loading'}>
              {newsletterState === 'loading' ? 'Joining…' : 'Join the list'}
            </button>
          </div>
          <p className="newsletter-message" data-testid="newsletter-message" role="status">
            {newsletterMessage || 'No spam. Unsubscribe whenever you like.'}
          </p>
        </form>
      </div>
    </section>
  );
});

export default function Home({ data }) {
  const { slides, newArrivals, testimonials } = data;

  return (
    <div className="home">
      <section className="hero" data-testid="hero">
        <HeroPicture
          className="hero-image"
          src="/images/hero.png"
          alt="A row of hand-thrown stoneware vessels on a studio shelf"
        />
        <div className="hero-scrim" aria-hidden="true" />
        <div className="hero-copy">
          <p className="eyebrow">Small-batch ceramics · Mendocino Coast</p>
          <h1>Objects for slow mornings and long tables.</h1>
          <p className="hero-lede">
            Stoneware thrown by hand, glazed in small runs, and fired slowly in the studio kiln. Made to be used,
            not just admired.
          </p>
          <div className="hero-actions">
            <Link to="/shop" className="btn btn-clay">
              Shop the collection
            </Link>
            <a href="#new-arrivals" className="btn btn-ghost">
              See what&apos;s new
            </a>
          </div>
        </div>
      </section>

      <Carousel slides={slides} />

      <section className={later('section arrivals-section')} id="new-arrivals">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Fresh from the kiln</p>
              <h2>New arrivals</h2>
            </div>
            <Link className="text-link" to="/shop">
              Shop all 48 pieces <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </Link>
          </div>
          <div className="product-grid arrivals-grid" data-testid="new-arrivals">
            {newArrivals.map((product) => (
              <ProductCard key={product.slug} product={product} loading="lazy" />
            ))}
          </div>
        </div>
      </section>

      <Pairings initial={data.pairings} />

      <section className={later('section testimonials-section')} id="testimonials">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow">From the people who use them</p>
              <h2>Kind words</h2>
            </div>
          </div>
          <div className="testimonials" data-testid="testimonials">
            {testimonials.map((testimonial) => (
              <figure key={testimonial.id}>
                <div className="testimonial-stars">
                  <Stars rating={testimonial.rating} />
                </div>
                <blockquote>{testimonial.quote}</blockquote>
                <figcaption>
                  <strong>{testimonial.name}</strong>
                  <span>{testimonial.location}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <Newsletter />
    </div>
  );
}
