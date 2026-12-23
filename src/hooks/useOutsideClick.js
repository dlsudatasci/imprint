import { useEffect } from "react";

/**
 * Runs `callback` when a click lands outside `ref`. An inline callback adds the
 * listener again on every render, so wrap it in useCallback in a component that
 * renders often.
 */
export function useOutsideClick(ref, callback) {
    useEffect(() => {
        function handleClickOutside(event) {
            if (ref.current && !ref.current.contains(event.target)) {
                callback();
            }
        }

        // mousedown rather than click: closing on press means the menu is gone
        // before the click can reach whatever sits underneath it
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [ref, callback]);
}