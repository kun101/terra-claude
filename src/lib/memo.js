import { Component } from 'preact';

/** Wraps a component that renders the same for the same props, so that it is only rendered when one of them changes. */
export function memo(render) {
  return class extends Component {
    shouldComponentUpdate(next) {
      return Object.keys(next).some((name) => next[name] !== this.props[name]);
    }

    render(props) {
      return render(props);
    }
  };
}
