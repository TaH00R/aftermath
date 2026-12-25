// The place a 3D scene goes. While its code loads, or if it cannot be loaded, the drawing stands there instead:
// the controls around it do not depend on it.
import { Component, Suspense, type ReactNode } from "react";

interface Props {
  fallback: ReactNode;
  children: ReactNode;
}
export class SceneSlot extends Component<Props, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    const { fallback, children } = this.props;
    if (!this.state.failed) return <Suspense fallback={fallback}>{children}</Suspense>;
    return (
      <div className="scene-slot">
        <p className="scene-slot__note">The 3D scene could not be loaded. You can go on without it, or reload the page to try again. Your progress is kept.</p>
        {fallback}
      </div>
    );
  }
}
