import { useState } from 'react';

/** Full-viewport wrapper for the user's supplied Canvas 2D orbital animation.
 * The HTML source is kept intact in public/ so its original canvas motion and
 * composition remain independent from the React interface.
 */
export default function SmartQOrbitScene() {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="smartq-orbit-scene" aria-hidden="true">
      {!loaded && <div className="smartq-orbit-scene__fallback" />}
      <iframe
        className="smartq-orbit-scene__frame"
        src="/smart-q-orbit-animation.html"
        title=""
        tabIndex={-1}
        loading="eager"
        onLoad={() => setLoaded(true)}
      />
    </div>
  );
}
