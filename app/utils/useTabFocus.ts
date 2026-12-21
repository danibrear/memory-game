import { useCallback, useEffect, useRef } from "react";

const CONTROLS = "a[href], button, input, select, textarea, [role='button']";

/**
 * For games with page-wide keyboard shortcuts: tells whether a key press belongs to the
 * link or button the player reached with Tab, so Enter and Space should press that and
 * not run the shortcut. A button that is only focused because it was clicked doesn't
 * count, or the shortcut would stop working after every click.
 */
export function useTabFocus(): (e: KeyboardEvent) => boolean {
  const tabbing = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") tabbing.current = true;
    };
    const onPointer = () => {
      tabbing.current = false;
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);

  return useCallback(
    (e: KeyboardEvent) => tabbing.current && e.target instanceof Element && e.target.closest(CONTROLS) !== null,
    [],
  );
}
