const DATA_REQUEST_TIMEOUT_MS = 40_000;

export const fetchData = (url: string, options: RequestInit = {}) => {
  const timeout = AbortSignal.timeout(DATA_REQUEST_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  return fetch(url, { ...options, signal });
};
