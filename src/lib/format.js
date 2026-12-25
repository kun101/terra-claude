/** `$1,234.50`. Written by hand because the first use of `Intl.NumberFormat` takes 10-20 ms on its own. */
export function formatPrice(value) {
  const [dollars, cents] = value.toFixed(2).split('.');
  return `$${dollars.replace(/\B(?=(\d{3})+$)/g, ',')}.${cents}`;
}

/**
 * Reads a quantity field, limited to 1-99. The field shows the limited value straight away, also when it equals the
 * current one and nothing re-renders.
 */
export function readQuantity(input) {
  const quantity = Math.max(1, Math.min(99, Number(input.value) || 1));
  // Loose comparison on purpose: "02" is already a valid way to type 2.
  if (input.value != quantity) input.value = quantity;
  return quantity;
}

/**
 * Slugs are plain lowercase ASCII, for which this gives the same order as localeCompare, without the 6 ms that browsers
 * take to load their collation rules.
 */
export const bySlug = (a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
