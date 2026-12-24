import {
  COLLECTION_WIDTHS,
  HERO_WIDTHS,
  PHONE_WIDTHS,
  PRODUCT_WIDTHS,
  ROOM_WIDTHS,
} from '../lib/image-widths.js';

const PHONE = '(max-width: 480px)';
const file = (name, width) => `/images/opt/${name}-${width}.avif`;
const srcSet = (name, widths) => widths.map((width) => `${file(name, width)} ${width}w`).join(', ');

const productName = (src) => /^\/images\/products\/([a-z0-9-]+)\.png$/.exec(src || '')?.[1];

/**
 * A product render: responsive AVIF with the PNG master as fallback. All masters are 1400x1400.
 * `phone` is the kind of box it fills on phones (see PHONE_WIDTHS), or nothing for thumbnails.
 * The AVIFs decode in a few milliseconds, so cards decode synchronously and never paint an empty frame.
 */
export function ProductPicture({ src, phone, sizes, ...rest }) {
  const name = productName(src);
  const image = <img width="1400" height="1400" {...rest} src={src} />;
  if (!name) return image;
  return (
    <picture>
      {phone ? <source type="image/avif" media={PHONE} srcset={file(name, PHONE_WIDTHS[phone])} /> : null}
      <source type="image/avif" srcset={srcSet(name, PRODUCT_WIDTHS)} sizes={sizes} />
      {image}
    </picture>
  );
}

export function HeroPicture({ src, ...rest }) {
  return (
    <picture>
      <source type="image/avif" media={PHONE} srcset={file('hero-crop', PHONE_WIDTHS.hero)} />
      <source type="image/avif" srcset={srcSet('hero', HERO_WIDTHS)} sizes="max(100vw, 925px)" />
      <img width="2400" height="1350" fetchpriority="high" decoding="sync" {...rest} src={src} />
    </picture>
  );
}

export function CollectionPicture({ src, sizes, ...rest }) {
  return (
    <picture>
      <source type="image/avif" media={PHONE} srcset={file('collection-header', PHONE_WIDTHS.collection)} />
      <source type="image/avif" srcset={srcSet('collection-header', COLLECTION_WIDTHS)} sizes={sizes} />
      <img width="1400" height="1400" fetchpriority="high" decoding="sync" {...rest} src={src} />
    </picture>
  );
}

export function RoomPicture({ phone, sizes, ...rest }) {
  return (
    <picture>
      {phone ? <source type="image/avif" media={PHONE} srcset={file('room-preview', PHONE_WIDTHS[phone])} /> : null}
      <source type="image/avif" srcset={srcSet('room-preview', ROOM_WIDTHS)} sizes={sizes} />
      <img width="1600" height="1200" {...rest} src="/images/room-preview.png" />
    </picture>
  );
}
