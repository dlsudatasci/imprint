import { useCallback, useEffect, useState } from "react";
import { Button, Card } from "@/ui";

async function getJson(path) {
  const res = await fetch(path);
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.message || json?.error || `Request failed (${res.status}).`);
  return json;
}

/**
 * Loads an admin tab's data: one path, or a list of them for an array of answers. The
 * list must keep the same identity between renders.
 *
 * Gives { data, error, retry }, with `data` null until everything has loaded.
 */
export function useAdminData(paths) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    setError(null);
    Promise.all([paths].flat().map(getJson))
      .then((answers) => { if (!left) setData(Array.isArray(paths) ? answers : answers[0]); })
      .catch((err) => { if (!left) setError(err.message); });
    return () => { left = true; };
  }, [paths, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, error, retry };
}

/** Shown in place of a tab that could not load. */
export function LoadError({ message, onRetry }) {
  return (
    <Card padding="md">
      <p className="mb-4 text-sm font-medium text-danger" role="alert">This could not be loaded: {message}</p>
      <Button size="sm" variant="neutral" onClick={onRetry}>Try again</Button>
    </Card>
  );
}
