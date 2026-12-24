export function watchRun(id: string, refresh: () => void, setLost?: (lost: boolean) => void) {
  let update: ReturnType<typeof setTimeout> | undefined;
  let gap: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let source: EventSource;
  function open() {
    retry = undefined;
    source = new EventSource(`/api/runs/${id}/live`);
    source.onmessage = () => {
      update ??= setTimeout(() => {
        update = undefined;
        refresh();
      }, 400);
    };
    source.onerror = () => {
      if (setLost) gap ??= setTimeout(() => setLost(true), 5000);
      if (source.readyState === EventSource.CLOSED) retry ??= setTimeout(open, 5000);
    };
    source.onopen = () => {
      clearTimeout(gap);
      gap = undefined;
      setLost?.(false);
    };
  }
  open();
  return () => {
    source.close();
    clearTimeout(update);
    clearTimeout(gap);
    clearTimeout(retry);
  };
}
