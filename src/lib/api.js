export async function apiGet(path, options) {
  const response = await fetch(path, {
    headers: { Accept: 'application/json' },
    ...options,
  });
  if (!response.ok) {
    const error = new Error(`Request failed: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function apiPost(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }
    const failure = new Error(payload?.error || `Request failed: ${response.status}`);
    failure.status = response.status;
    failure.payload = payload;
    throw failure;
  }
  if (response.status === 204) return null;
  return response.json();
}

/** `$1,234.50`. Written by hand because the first use of `Intl.NumberFormat` takes 10-20 ms on its own. */
export function formatPrice(value) {
  const [dollars, cents] = value.toFixed(2).split('.');
  return `$${dollars.replace(/\B(?=(\d{3})+$)/g, ',')}.${cents}`;
}
