import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CollectionPicture, ProductPicture, RoomPicture } from '../components/Picture.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Stars from '../components/Stars.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { formatPrice, readQuantity } from '../lib/format.js';
import { daysBetween, formatDay, parseDay, timeAgo } from '../lib/dates.js';
import { fetchOnce } from '../lib/loaders.js';
import { later } from '../lib/later.js';
import { Link } from '../lib/router.jsx';

/** Calls `callback` once, when the element is within `margin` of the viewport. */
function useNearViewport(ref, margin, callback) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return callback();
    let cleanup;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        cleanup = callback();
      },
      { rootMargin: `${margin}px 0px` },
    );
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cleanup?.();
    };
  }, []);
}

export default function Product({ data }) {
  if (!data) {
    return (
      <div className="container product-loading">
        <p className="eyebrow">Terra &amp; Kiln</p>
        <h1>Bringing the piece down from the shelf…</h1>
      </div>
    );
  }
  if (data.error) {
    return (
      <div className="container product-missing">
        <p className="eyebrow">Missing from the shelf</p>
        <h1>{data.error === 404 ? 'That piece has left the studio.' : 'We could not load this piece.'}</h1>
        <p>
          It may have sold out, or the link may be a little off. The rest of the collection is still warm from the
          kiln.
        </p>
        <Link className="btn btn-clay" to="/shop">
          Back to the collection
        </Link>
      </div>
    );
  }
  return <ProductDetail detail={data} />;
}

/** The page data only carries the first reviews; the rest come from the product API. */
function useReviews(detail) {
  const [now, setNow] = useState(null);
  const [all, setAll] = useState(null);

  // The server's ages use its own clock and time zone, so they are refreshed with the visitor's.
  useEffect(() => setNow(new Date()), []);

  const loadAll = useCallback(() => {
    fetchOnce(`/api/products/${encodeURIComponent(detail.slug)}`).then(
      (product) => setAll(product.reviews),
      () => {},
    );
  }, [detail]);

  const reviews = useMemo(() => {
    if (!now) return detail.reviews;
    return (all || detail.reviews).map((review) => {
      const date = parseDay(review.date);
      return {
        ...review,
        formattedDate: formatDay(date),
        age: timeAgo(date, now),
        daysOwned: daysBetween(date, now),
      };
    });
  }, [detail, all, now]);

  return [reviews, loadAll];
}

function ProductDetail({ detail }) {
  const { addToCart } = useStore();
  const [selectedSize, setSelectedSize] = useState('S');
  const [quantity, setQuantity] = useState(1);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [flash, setFlash] = useState('');
  const [reviews, loadAllReviews] = useReviews(detail);
  const canvasRef = useRef(null);
  const reviewsRef = useRef(null);

  // The chart sits far below the fold, so its code is only fetched when it is about to be seen.
  useNearViewport(canvasRef, 400, () => {
    let active = true;
    let unmount = null;
    import('../lib/price-chart-mount.js').then(({ mountPriceChart }) => {
      if (active) unmount = mountPriceChart(canvasRef.current, detail.priceHistory);
    });
    return () => {
      active = false;
      unmount?.();
    };
  });
  useNearViewport(reviewsRef, 800, loadAllReviews);

  const sizeInfo = detail.sizes.find((size) => size.code === selectedSize) || detail.sizes[0];
  const unitPrice = detail.price + sizeInfo.priceDelta;
  const visibleReviews = showAllReviews ? reviews : reviews.slice(0, 5);
  const historyPrices = detail.priceHistory.map((point) => point.price);
  const lowPrice = Math.min(...historyPrices);
  const highPrice = Math.max(...historyPrices);

  const handleSize = (code) => {
    setSelectedSize(code);
    const nextSize = detail.sizes.find((size) => size.code === code);
    setFlash(nextSize ? `${nextSize.label} selected — ready to add.` : '');
  };

  const handleAddToCart = () => {
    addToCart({
      id: `${detail.slug}-${selectedSize}`,
      slug: detail.slug,
      name: detail.name,
      image: detail.image,
      size: selectedSize,
      price: unitPrice,
      quantity,
    });

    if (window.__tkAnalytics) {
      window.__tkAnalytics.track('add_to_cart', {
        slug: detail.slug,
        name: detail.name,
        size: selectedSize,
        quantity,
        price: unitPrice,
      });
    }
    setFlash(`Added ${quantity} × ${detail.name} (${selectedSize}) to your basket.`);
  };

  const handleShowAll = () => {
    loadAllReviews();
    setShowAllReviews(true);
  };

  return (
    <div className="product-page">
      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/shop">Shop</Link>
          <span>/</span>
          <Link to={`/shop?category=${detail.category}`}>{detail.categoryLabel}</Link>
          <span>/</span>
          <span aria-current="page">{detail.name}</span>
        </nav>

        <div className="studio-note">
          <CollectionPicture
            className="studio-note-image"
            src="/images/collection-header.png"
            sizes="(max-width: 640px) max(100vw - 40px, 440px), min(100vw - 40px, 1140px)"
            alt=""
          />
          <div className="studio-note-scrim" aria-hidden="true" />
          <div className="container studio-note-copy">
            <p className="eyebrow">Small batch · Mendocino Coast</p>
            <p className="studio-note-title">
              A quiet object, thrown slowly, trimmed by hand, and fired twice in the coastal studio kiln.
            </p>
            <p className="studio-note-lede">
              Each piece is weighed, trimmed, and signed at the wheel. No two are identical, and that is the point.
            </p>
            <p className="studio-note-meta">
              {detail.materials.clay} · {detail.materials.glaze} · {detail.materials.finish}
            </p>
          </div>
        </div>

        <div className="product-layout">
          <div className="product-visual">
            <div className="product-media">
              <ProductPicture
                className="product-main-image"
                data-testid="product-image"
                src={detail.image}
                phone="large"
                sizes="(max-width: 980px) calc(100vw - 40px), 556px"
                loading="lazy"
                alt={detail.name}
              />
            </div>
            <div className={later('product-thumbs')} aria-hidden="true">
              <div className="thumb active">
                <ProductPicture src={detail.image} sizes="76px" alt="" loading="lazy" />
              </div>
              <div className="thumb">
                <RoomPicture sizes="100px" alt="" loading="lazy" />
              </div>
              <div className="thumb">
                <ProductPicture src={detail.image} sizes="76px" alt="" loading="lazy" />
              </div>
            </div>
          </div>

          <div className={later('product-info')}>
            <p className="eyebrow">
              {detail.badge} · {detail.sku}
            </p>
            <h1 data-testid="product-title">{detail.name}</h1>
            <div className="rating-row">
              <span className="rating-value" data-testid="rating-average">
                {detail.rating.toFixed(1)}
              </span>
              <Stars rating={detail.rating} />
              <span className="rating-count">{detail.reviewCount} reviews</span>
            </div>
            <p className="product-price" data-testid="product-price">
              {formatPrice(unitPrice)}
              {detail.compareAtPrice ? <s>{formatPrice(detail.compareAtPrice)}</s> : null}
            </p>
            <p className="edition-line" data-testid="edition-sold">
              Batch {detail.edition.batch} · {detail.edition.sold} of {detail.edition.total} sold
            </p>
            <div className="edition-meter" aria-hidden="true">
              <span style={{ width: `${Math.round((detail.edition.sold / detail.edition.total) * 100)}%` }} />
            </div>

            <p className="product-description">{detail.description}</p>
            <p className="product-materials">
              {detail.materials.clay} · {detail.materials.glaze} · {detail.materials.finish}
            </p>

            <div className="size-selector">
              <div className="size-label-row">
                <span>Size</span>
                <span className="muted">{sizeInfo.label}</span>
              </div>
              <div className="size-options">
                {detail.sizes.map((size) => (
                  <button
                    key={size.code}
                    type="button"
                    className={`size-option${selectedSize === size.code ? ' selected' : ''}`}
                    data-testid={`size-${size.code}`}
                    aria-pressed={selectedSize === size.code}
                    onClick={() => handleSize(size.code)}
                  >
                    <strong>{size.code}</strong>
                    <span>{size.priceDelta ? `+${formatPrice(size.priceDelta)}` : 'base'}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="buy-row">
              <label className="quantity-field" htmlFor="quantity">
                Qty
                <input
                  id="quantity"
                  data-testid="quantity-input"
                  type="number"
                  min="1"
                  max="99"
                  value={quantity}
                  onInput={(event) => setQuantity(readQuantity(event.currentTarget))}
                />
              </label>
              <button type="button" className="btn btn-clay add-to-cart" data-testid="add-to-cart" onClick={handleAddToCart}>
                Add to basket — {formatPrice(unitPrice * quantity)}
              </button>
            </div>
            <p className="buy-note" role="status">
              {flash || 'Ships within 3–5 days · Free studio shipping over $75'}
            </p>

            <dl className="spec-list">
              <div>
                <dt>Dimensions</dt>
                <dd>
                  {detail.attributes.heightCm} × {detail.attributes.widthCm} cm
                </dd>
              </div>
              <div>
                <dt>Weight</dt>
                <dd>{detail.attributes.weightKg} kg</dd>
              </div>
              <div>
                <dt>Care</dt>
                <dd>{detail.attributes.dishwasherSafe ? 'Dishwasher safe' : 'Hand wash'}</dd>
              </div>
              <div>
                <dt>Edition</dt>
                <dd>Batch of {detail.edition.total}</dd>
              </div>
            </dl>
          </div>
        </div>

        <section className={later('chart-section')}>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Past twelve months</p>
              <h2>Price &amp; demand history</h2>
            </div>
            <p className="chart-note">
              Range {formatPrice(lowPrice)} – {formatPrice(highPrice)}
            </p>
          </div>
          <div className="chart-card" data-testid="price-chart">
            <canvas ref={canvasRef} height="280" />
          </div>
        </section>

        <section className={later('room-section')}>
          <div className="room-copy">
            <p className="eyebrow">In the studio</p>
            <h2>Scale, in a real room</h2>
            <p className="muted">
              Photographed on the studio table beside a large moon jar. The {detail.name.toLowerCase()} reads as a
              quiet anchor on a console or a generous presence on a dining table.
            </p>
            <p className="muted">
              Room preview shows the piece at {detail.attributes.heightCm} cm tall next to a 42 cm vessel.
            </p>
          </div>
          <RoomPicture
            className="room-preview"
            data-testid="room-preview"
            phone="room"
            sizes="(max-width: 980px) calc(100vw - 88px), 620px"
            alt={`${detail.name} shown at scale in a studio room`}
            loading="lazy"
          />
        </section>

        <section className={later('reviews-section')} ref={reviewsRef}>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Studio notes from owners</p>
              <h2>
                Reviews <span className="review-total">({detail.reviewTotal})</span>
              </h2>
            </div>
            <div className="review-summary">
              <Stars rating={detail.rating} />
              <span>{detail.rating.toFixed(1)} average</span>
            </div>
          </div>

          <div className="review-list">
            {visibleReviews.map((review) => (
              <article key={review.id} className="review-item" data-testid="review-item">
                <header>
                  <h3 className="review-title">{review.title}</h3>
                  <Stars rating={review.rating} label={false} />
                </header>
                <p className="review-body">{review.body}</p>
                <footer>
                  <strong>{review.author}</strong>
                  <span>{review.location}</span>
                  <span>{review.formattedDate}</span>
                  <span>{review.age}</span>
                  <span>{review.size}</span>
                  <span>used for {review.daysOwned} days</span>
                  <span>{review.helpful} found this helpful</span>
                </footer>
              </article>
            ))}
          </div>

          {!showAllReviews ? (
            <button type="button" className="btn btn-outline" data-testid="show-all-reviews" onClick={handleShowAll}>
              Show all {detail.reviewTotal} reviews
            </button>
          ) : (
            <p className="reviews-expanded">Showing all {detail.reviewTotal} reviews for this piece.</p>
          )}
        </section>

        <section className={later('related-section')} data-testid="related-products">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Same shelf, different mood</p>
              <h2>Related pieces</h2>
            </div>
          </div>
          <div className="product-grid related-grid">
            {detail.related.map((item) => (
              <ProductCard key={item.slug} product={item} loading="lazy" />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
