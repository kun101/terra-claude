import {
  COLLECTION_WIDTHS,
  HERO_CROP_WIDTHS,
  HERO_WIDTHS,
  PRODUCT_WIDTHS,
  ROOM_WIDTHS,
} from '../lib/image-widths.js';

const srcSet = (name, widths) => widths.map((width) => `/images/opt/${name}-${width}.avif ${width}w`).join(', ');

const productName = (src) => /^\/images\/products\/([a-z0-9-]+)\.png$/.exec(src || '')?.[1];

/**
 * A product render: responsive AVIF with the PNG master as fallback. All masters are 1400x1400.
 * The AVIFs decode in a few milliseconds, so cards decode synchronously and never paint an empty frame.
 */
export function ProductPicture({ src, sizes, ...rest }) {
  const name = productName(src);
  const image = <img width="1400" height="1400" {...rest} src={src} />;
  if (!name) return image;
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet(name, PRODUCT_WIDTHS)} sizes={sizes} />
      {image}
    </picture>
  );
}

export function HeroPicture({ src, ...rest }) {
  return (
    <picture>
      <source
        type="image/avif"
        media="(max-width: 480px)"
        srcSet={srcSet('hero-crop', HERO_CROP_WIDTHS)}
        sizes="480px"
      />
      <source type="image/avif" srcSet={srcSet('hero', HERO_WIDTHS)} sizes="max(100vw, 925px)" />
      <img width="2400" height="1350" fetchPriority="high" {...rest} src={src} />
    </picture>
  );
}

export function CollectionPicture({ src, sizes, ...rest }) {
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet('collection-header', COLLECTION_WIDTHS)} sizes={sizes} />
      <img width="1400" height="1400" fetchPriority="high" {...rest} src={src} />
    </picture>
  );
}

export function RoomPicture({ sizes, ...rest }) {
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet('room-preview', ROOM_WIDTHS)} sizes={sizes} />
      <img width="1600" height="1200" {...rest} src="/images/room-preview.png" />
    </picture>
  );
}
