import { describe, expect, it, vi } from "vite-plus/test";
import { createUserAgentInterceptor } from "./http-user-agent";

const dispatchWith = (headers: unknown) => {
  const mockDispatch = vi.fn().mockReturnValue(true);
  const handler = {};
  createUserAgentInterceptor("bee/1.2.3")(mockDispatch)(
    { method: "GET", path: "/api/v2/space", headers } as never,
    handler as never,
  );
  return { opts: mockDispatch.mock.calls[0]![0], handler: mockDispatch.mock.calls[0]![1] };
};

describe("createUserAgentInterceptor", () => {
  it("replaces the default user-agent sent by fetch", () => {
    const { opts } = dispatchWith({ accept: "*/*", "user-agent": "node" });

    expect(opts.headers).toEqual({ accept: "*/*", "user-agent": "bee/1.2.3" });
  });

  it("replaces a user-agent header regardless of its case", () => {
    const { opts } = dispatchWith({ "User-Agent": "custom/1.0.0" });

    expect(opts.headers).toEqual({ "user-agent": "bee/1.2.3" });
  });

  it("adds a user-agent when the request has no headers", () => {
    const { opts } = dispatchWith(undefined);

    expect(opts.headers).toEqual({ "user-agent": "bee/1.2.3" });
  });

  it("keeps other headers given as a flat array", () => {
    const { opts } = dispatchWith(["accept", "*/*", "user-agent", "node"]);

    expect(opts.headers).toEqual({ accept: "*/*", "user-agent": "bee/1.2.3" });
  });

  it("passes the other options and the handler through", () => {
    const { opts, handler } = dispatchWith({});

    expect(opts).toMatchObject({ method: "GET", path: "/api/v2/space" });
    expect(handler).toEqual({});
  });
});
