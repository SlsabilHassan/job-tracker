import { useCallback, useEffect, useState } from 'react';
import { fetchState } from './data';
import type { Application, StoredFile } from './types';

export interface Store {
  applications: Application[] | undefined;
  files: StoredFile[] | undefined;
  /** Set when the API can't be reached — almost always "the server isn't running". */
  error: string | null;
  refresh: () => void;
}

/**
 * Holds the whole dataset in memory and refetches whenever the server says
 * something changed. The server pushes a revision over SSE on every write, so
 * a second tab (or a second window) stays in sync without polling, and this
 * tab's own edits round-trip through the same path — one source of truth.
 */
export function useStore(): Store {
  const [applications, setApplications] = useState<Application[] | undefined>();
  const [files, setFiles] = useState<StoredFile[] | undefined>();
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const state = await fetchState();
      setApplications(state.applications);
      setFiles(state.files);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the server.');
    }
  }, []);

  useEffect(() => {
    void refresh();

    const source = new EventSource('/api/stream');
    let lastRevision = -1;
    source.onmessage = (ev) => {
      try {
        const { revision } = JSON.parse(ev.data) as { revision: number };
        // The stream opens with the current revision; only refetch on changes
        // after that, so connecting doesn't cause a redundant round trip.
        if (lastRevision !== -1 && revision !== lastRevision) void refresh();
        lastRevision = revision;
      } catch {
        void refresh();
      }
    };
    source.onerror = () => {
      // EventSource reconnects on its own; surface nothing unless a fetch fails.
    };
    return () => source.close();
  }, [refresh]);

  return { applications, files, error, refresh: () => void refresh() };
}
