/**
 * Class names for a section below the fold. In server-rendered HTML it also gets `later`, which leaves the section out
 * of the first layout; `layOutLater` brings the sections in once the page has been painted and hydrated.
 */
export function later(className) {
  return import.meta.env.SSR ? `${className} later` : className;
}

/** One section per frame, so that no single task gets long. */
export async function layOutLater() {
  for (const section of document.querySelectorAll('.later')) {
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    section.classList.remove('later');
  }
}
