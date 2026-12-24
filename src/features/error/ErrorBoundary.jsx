import { Component } from "react";
import ErrorScreen from "./ErrorScreen";

/** Shows ErrorScreen in place of a page that fails while it is on screen. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <ErrorScreen /> : this.props.children;
  }
}
