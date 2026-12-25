import { formatPrice } from '../lib/format.js';
import { memo } from '../lib/memo.js';
import { Link } from '../lib/router.jsx';
import { ProductPicture } from './Picture.jsx';
import Stars from './Stars.jsx';

function ProductCard({ product, loading = 'lazy' }) {
  return (
    <Link
      to={`/product/${product.slug}`}
      className="product-card reveal"
      data-testid="product-card"
      data-slug={product.slug}
    >
      <div className="product-card-media">
        <ProductPicture
          data-testid="product-image"
          src={product.image}
          phone="card"
          sizes="(min-width: 1180px) 272px, (min-width: 1000px) calc(25vw - 24px), (min-width: 700px) calc(33vw - 25px), calc(50vw - 31px)"
          alt={product.name}
          loading={loading}
          decoding="sync"
        />
      </div>
      <div className="product-card-body">
        <p className="product-card-badge">{product.badge}</p>
        <h3>{product.name}</h3>
        <div className="product-card-meta">
          <span>{product.categoryLabel}</span>
          <Stars rating={product.rating} />
        </div>
        <p className="product-card-price">
          {formatPrice(product.price)}
          {product.compareAtPrice ? <s>{formatPrice(product.compareAtPrice)}</s> : null}
        </p>
      </div>
    </Link>
  );
}

export default memo(ProductCard);
