import { Component } from "react";

/** Last line of defence against a rendering error. */
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback(() => {
      location.hash = "";
      location.reload();
    });
  }
}
