// Widths of the AVIF files in public/images/opt/ (see tools/generate-derivatives.mjs).
export const PRODUCT_WIDTHS = [240, 360, 640, 1400];
export const HERO_WIDTHS = [1280, 1800, 2400];
export const COLLECTION_WIDTHS = [960, 1400];
export const ROOM_WIDTHS = [240, 660, 1240];

// Phones get one file with twice the CSS width of the image. More pixels than that cost bytes and decoding time but
// cannot be seen, and with a `srcset` browsers would pick a file for their full pixel ratio of 2.6 to 3.
export const PHONE_WIDTHS = { card: 360, large: 760, hero: 960, collection: 960, room: 660 };
