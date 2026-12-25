import { Component, options } from 'preact';

// While the page is being hydrated: the components that have not had their turn yet, in page order.
let waiting = null;

// Preact keeps the server-rendered element of a component that throws a promise while it hydrates, so that the
// component can pick it up later; this is what its Suspense builds on. `then` is all it looks at.
// `__e` and `__v` below are Preact's internal names (_catchError, _vnode and _original), which its own add-ons rely on
// too. The hook receives what components throw.
const NOT_YET = { then: true };
const catchError = options.__e;
options.__e = (error, ...details) => {
  if (error !== NOT_YET) catchError(error, ...details);
};

/**
 * Wraps a component that renders the same for the same props, so that it is only rendered when one of them changes.
 * It is also hydrated separately (see hydrateInSteps), for which it has to render exactly one element.
 */
export function memo(render) {
  return class extends Component {
    shouldComponentUpdate(next) {
      return Object.keys(next).some((name) => next[name] !== this.props[name]);
    }

    render(props) {
      if (waiting && !this.hydrated) {
        waiting.add(this);
        throw NOT_YET;
      }
      return render(props);
    }
  };
}

const STEP_MS = 3;

export const nextTask = () => new Promise((resolve) => setTimeout(resolve));

/**
 * Hydrates the page in tasks of a few milliseconds instead of a single long one: first `hydrateRoot`, which leaves the
 * `memo` components out, then those, from top to bottom. `beforeStep` is called at the start of each task.
 */
export async function hydrateInSteps(hydrateRoot, beforeStep) {
  waiting = new Set();
  beforeStep();
  hydrateRoot();
  while (waiting.size) {
    await nextTask();
    beforeStep();
    const end = performance.now() + STEP_MS;
    const { debounceRendering } = options;
    options.debounceRendering = (renderQueue) => renderQueue();
    // Rendering a component adds the `memo` components inside it to the end.
    for (const component of waiting) {
      waiting.delete(component);
      component.hydrated = true;
      component.forceUpdate();
      // Throwing marked the component as never rendered, and Preact would not move its element when a list is sorted.
      if (component.__v) component.__v.__v ??= -1;
      if (performance.now() > end) break;
    }
    options.debounceRendering = debounceRendering;
  }
  waiting = null;
}
