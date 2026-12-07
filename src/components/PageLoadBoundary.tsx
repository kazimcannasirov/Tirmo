import {Button} from './ui/Button.jsx';
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { Component, type ReactNode } from 'react';

/** Keeps navigation available if a deferred page chunk cannot be downloaded. */
export class PageLoadBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() {
    if (this.state.failed) return (
      <section role="alert" className="sb-container py-16 space-y-5">
        <Reveal as="h1" className="sb-display text-4xl">{tx("common.mb280f56b7d")}</Reveal>
        <p className="text-sm text-[color:var(--sb-muted)]">{tx("common.m06fb80aa72")}</p>
        <Button variant="primary" type="button" className="sb-button-primary" onClick={() => window.location.reload()}>{tx("common.m73291c0332")}</Button>
        <Button variant="secondary" as={"a"} href="#" className="sb-button-outline inline-flex ml-3">{tx("common.md4b90a55c0")}</Button>
      </section>
    );
    return this.props.children;
  }
}
