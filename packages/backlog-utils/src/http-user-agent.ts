import { type Dispatcher } from "undici";

type Interceptor = (dispatch: Dispatcher["dispatch"]) => Dispatcher["dispatch"];

type HeaderEntry = [string, string | string[] | undefined];

/** Converts any header shape undici accepts (object, flat array, iterable of pairs) into entries. */
const toEntries = (headers: Dispatcher.DispatchOptions["headers"]): HeaderEntry[] => {
  if (headers === null || headers === undefined) {
    return [];
  }
  if (Array.isArray(headers)) {
    return Array.from({ length: headers.length / 2 }, (_, i): HeaderEntry => [
      headers[i * 2]!,
      headers[i * 2 + 1],
    ]);
  }
  if (Symbol.iterator in headers) {
    return [...headers];
  }
  return Object.entries(headers);
};

/**
 * Creates an undici interceptor that sends the given User-Agent on every request.
 *
 * Without it, Node's fetch sends `node`, so Backlog cannot tell bee apart from
 * other scripts that use backlog-js.
 */
const createUserAgentInterceptor =
  (userAgent: string): Interceptor =>
  (dispatch) =>
  (opts, handler) => {
    const headers = toEntries(opts.headers).filter(([name]) => name.toLowerCase() !== "user-agent");
    return dispatch(
      { ...opts, headers: Object.fromEntries([...headers, ["user-agent", userAgent]]) },
      handler,
    );
  };

export { createUserAgentInterceptor };
