import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getClient } from "./client";
import { createClient, getMyself } from "backlog-js";
import { findSpace, loadConfig } from "@repo/config";

vi.mock("@repo/config", async (importOriginal) => ({
  ...(await importOriginal()),
  findSpace: vi.fn(),
  loadConfig: vi.fn(),
  updateSpaceAuth: vi.fn(),
}));

vi.mock("backlog-js", async (importOriginal) => {
  const actual = await importOriginal<{ createClient: typeof createClient }>();
  return { ...actual, createClient: vi.fn(actual.createClient) };
});

vi.mock("consola", () => import("@repo/test-utils/mock-consola"));

describe("getClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("BACKLOG_AUTH_SOURCE", undefined);
    vi.stubEnv("BACKLOG_API_KEY", undefined);
    vi.stubEnv("BACKLOG_SPACE", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("creates client with API Key authentication when host is provided", async () => {
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue({
      host: "example.backlog.com",
      auth: { method: "api-key" as const, apiKey: "test-key" },
    });

    const result = await getClient("example.backlog.com");

    expect(createClient).toHaveBeenCalledWith({
      host: "example.backlog.com",
      apiKey: "test-key",
    });
    expect(result.host).toBe("example.backlog.com");
  });

  it("creates client with OAuth authentication when host is provided", async () => {
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue({
      host: "example.backlog.com",
      auth: {
        method: "oauth" as const,
        accessToken: "access-token",
        refreshToken: "refresh-token",
      },
    });

    const result = await getClient("example.backlog.com");

    expect(createClient).toHaveBeenCalledWith({
      host: "example.backlog.com",
      accessToken: "access-token",
    });
    expect(result.host).toBe("example.backlog.com");
  });

  it("uses config.defaultSpace when no host argument is provided", async () => {
    vi.mocked(loadConfig).mockReturnValue({
      defaultSpace: "default.backlog.com",
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue({
      host: "default.backlog.com",
      auth: { method: "api-key" as const, apiKey: "default-key" },
    });

    const result = await getClient();

    expect(findSpace).toHaveBeenCalledWith([], "default.backlog.com");
    expect(result.host).toBe("default.backlog.com");
  });

  it("throws error when no host argument and no defaultSpace configured", async () => {
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });

    await expect(async () => getClient()).rejects.toThrow("No space configured");
  });

  it("throws error when findSpace returns null for unknown host", async () => {
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue(null);

    await expect(async () => getClient("unknown.backlog.com")).rejects.toThrow(
      'Space "unknown.backlog.com" not found',
    );
  });

  it("authenticates with BACKLOG_API_KEY and BACKLOG_SPACE when the config file has no space", async () => {
    vi.stubEnv("BACKLOG_API_KEY", "env-key");
    vi.stubEnv("BACKLOG_SPACE", "env.backlog.com");
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue(null);

    const result = await getClient();

    expect(createClient).toHaveBeenCalledWith({
      host: "env.backlog.com",
      apiKey: "env-key",
    });
    expect(result.host).toBe("env.backlog.com");
  });

  it("authenticates with BACKLOG_API_KEY for a host given as an argument", async () => {
    vi.stubEnv("BACKLOG_API_KEY", "env-key");
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue(null);

    const result = await getClient("flag.backlog.com");

    expect(createClient).toHaveBeenCalledWith({
      host: "flag.backlog.com",
      apiKey: "env-key",
    });
    expect(result.host).toBe("flag.backlog.com");
  });

  it("prefers the config file credentials over BACKLOG_API_KEY for a configured space", async () => {
    vi.stubEnv("BACKLOG_API_KEY", "env-key");
    vi.stubEnv("BACKLOG_SPACE", "example.backlog.com");
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ id: 1 }));
    vi.stubGlobal("fetch", request);
    vi.mocked(loadConfig).mockReturnValue({
      defaultSpace: "example.backlog.com",
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue({
      host: "example.backlog.com",
      auth: { method: "api-key" as const, apiKey: "config-key" },
    });

    const result = await getClient();

    expect(createClient).toHaveBeenCalledWith({
      host: "example.backlog.com",
      apiKey: "config-key",
    });
    expect(result.host).toBe("example.backlog.com");

    await getMyself(result.client);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      "https://example.backlog.com/api/v2/users/myself",
      expect.objectContaining({ headers: { "Backlog-API-Key": "config-key" } }),
    );
  });

  it("prefers BACKLOG_SPACE over the config file defaultSpace", async () => {
    vi.stubEnv("BACKLOG_SPACE", "env.backlog.com");
    vi.mocked(loadConfig).mockReturnValue({
      defaultSpace: "default.backlog.com",
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue({
      host: "env.backlog.com",
      auth: { method: "api-key" as const, apiKey: "env-space-key" },
    });

    const result = await getClient();

    expect(findSpace).toHaveBeenCalledWith([], "env.backlog.com");
    expect(result.host).toBe("env.backlog.com");
  });

  it("throws error when BACKLOG_SPACE is set but no credentials are available", async () => {
    vi.stubEnv("BACKLOG_SPACE", "env.backlog.com");
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
    });
    vi.mocked(findSpace).mockReturnValue(null);

    await expect(async () => getClient()).rejects.toThrow('Space "env.backlog.com" not found');
  });

  describe("environment authentication", () => {
    beforeEach(() => {
      vi.stubEnv("BACKLOG_AUTH_SOURCE", "env");
      vi.stubEnv("BACKLOG_SPACE", "example.backlog.com");
      vi.stubEnv("BACKLOG_API_KEY", "env-key");
      const savedSpace = {
        host: "example.backlog.com",
        auth: { method: "api-key" as const, apiKey: "config-key" },
      };
      vi.mocked(loadConfig).mockReturnValue({ spaces: [savedSpace], aliases: {} });
      vi.mocked(findSpace).mockReturnValue(savedSpace);
    });

    it.each([undefined, "EXAMPLE.backlog.com"])(
      "sends the environment key with space argument %s",
      async (host) => {
        const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ id: 2 }));
        vi.stubGlobal("fetch", request);

        const result = await getClient(host);
        await getMyself(result.client);

        expect(result.host).toBe("example.backlog.com");
        expect(loadConfig).not.toHaveBeenCalled();
        expect(request).toHaveBeenCalledExactlyOnceWith(
          "https://example.backlog.com/api/v2/users/myself",
          expect.objectContaining({
            headers: { "Backlog-API-Key": "env-key" },
            redirect: "error",
          }),
        );
      },
    );

    it.each(["BACKLOG_SPACE", "BACKLOG_API_KEY"])(
      "requires %s before creating a client",
      async (name) => {
        vi.stubEnv(name, undefined);

        await expect(getClient("example.backlog.com")).rejects.toThrow(
          "Set both BACKLOG_SPACE and BACKLOG_API_KEY",
        );
        expect(createClient).not.toHaveBeenCalled();
      },
    );

    it.each(["example", "https://example.backlog.com"])(
      "rejects an invalid environment hostname %s",
      async (hostname) => {
        vi.stubEnv("BACKLOG_SPACE", hostname);

        await expect(getClient()).rejects.toThrow("BACKLOG_SPACE must be a full hostname");
        expect(createClient).not.toHaveBeenCalled();
      },
    );

    it.each(["other.backlog.com", "example"])(
      "rejects a space argument that does not match the hostname: %s",
      async (host) => {
        await expect(getClient(host)).rejects.toThrow("--space must match BACKLOG_SPACE");
        expect(createClient).not.toHaveBeenCalled();
      },
    );

    it("returns the API error when the environment key is rejected", async () => {
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ errors: [] }, { status: 401 }));
      vi.stubGlobal("fetch", request);

      const { client } = await getClient();
      await expect(getMyself(client)).rejects.toMatchObject({ status: 401 });

      expect(request).toHaveBeenCalledTimes(1);
      expect(loadConfig).not.toHaveBeenCalled();
    });

    it.each(["", "en"])(
      "rejects authentication source %j before loading saved credentials",
      async (source) => {
        vi.stubEnv("BACKLOG_AUTH_SOURCE", source);

        await expect(getClient()).rejects.toThrow("Set BACKLOG_AUTH_SOURCE");
        expect(loadConfig).not.toHaveBeenCalled();
        expect(createClient).not.toHaveBeenCalled();
      },
    );
  });
});
