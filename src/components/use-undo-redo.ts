import { useCallback, useRef, useState } from "react";

/**
 * A minimal undo/redo history hook for editing the transcription text.
 *
 * The history stores snapshots of a serializable value (array of page blocks).
 * Pushing a new snapshot truncates any redo stack ahead of it.
 * Undo/redo move a pointer through the stored snapshots.
 */
export function useUndoRedo<T>(initial: T) {
  const [present, setPresent] = useState<T>(initial);
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);

  const set = useCallback(
    (updater: (prev: T) => T) => {
      setPresent((prev) => {
        // Skip the initial push on first render
        pastRef.current.push(prev);
        // Cap history depth
        if (pastRef.current.length > 100) {
          pastRef.current.shift();
        }
        futureRef.current = [];
        return updater(prev);
      });
    },
    []
  );

  // Commit an external value (e.g. server data refresh or initial load)
  // without recording history. Keeps present in sync with server data.
  const replace = useCallback((value: T) => {
    setPresent(value);
  }, []);

  const undo = useCallback(() => {
    setPresent((current) => {
      const previous = pastRef.current.pop();
      if (previous === undefined) return current;
      futureRef.current.push(current);
      return previous;
    });
  }, []);

  const redo = useCallback(() => {
    setPresent((current) => {
      const next = futureRef.current.pop();
      if (next === undefined) return current;
      pastRef.current.push(current);
      return next;
    });
  }, []);

  const canUndo = pastRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;

  return {
    present,
    set,
    replace,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}
