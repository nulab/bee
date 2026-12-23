import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getClient } from "./client";
import { createClient } from "backlog-js";
import { findSpace, loadConfig } from "@repo/config";

vi.mock(import("@repo/config"), async (importOriginal) => ({
  ...(await importOriginal()),
  findSpace: vi.fn(),
  loadConfig: vi.fn(),
  updateSpaceAuth: vi.fn(),
}));

vi.mock("backlog-js", () => ({
  createClient: vi.fn(() => ({ getMyself: vi.fn() })),
  Error: {
    BacklogApiError: class extends globalThis.Error {
      status = 0;
    },
    BacklogAuthError: class extends globalThis.Error {
      status = 0;
    },
  },
}));

vi.mock("consola", () => import("@repo/test-utils/mock-consola"));

describe("getClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("BACKLOG_API_KEY", undefined);
    vi.stubEnv("BACKLOG_SPACE", undefined);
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

  it.each([
    ["argument", "space.example.com/path"],
    ["environment", "https://space.example.com"],
    ["defaultSpace", "user@space.example.com"],
  ])("rejects an invalid %s host before creating an API key client", async (source, host) => {
    vi.stubEnv("BACKLOG_API_KEY", "env-key");
    if (source === "environment") {
      vi.stubEnv("BACKLOG_SPACE", host);
    }
    vi.mocked(loadConfig).mockReturnValue({
      spaces: [],
      aliases: {},
      defaultSpace: source === "defaultSpace" ? host : undefined,
    });
    vi.mocked(findSpace).mockReturnValue(null);

    await expect(getClient(source === "argument" ? host : undefined)).rejects.toThrow(
      "Invalid space hostname",
    );
    expect(createClient).not.toHaveBeenCalled();
  });

  it("normalizes a self-hosted domain before using the environment API key", async () => {
    vi.stubEnv("BACKLOG_API_KEY", "env-key");
    vi.mocked(loadConfig).mockReturnValue({ spaces: [], aliases: {} });
    vi.mocked(findSpace).mockReturnValue(null);

    const result = await getClient("Space.Example.COM");

    expect(createClient).toHaveBeenCalledWith({ host: "space.example.com", apiKey: "env-key" });
    expect(result.host).toBe("space.example.com");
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
});
