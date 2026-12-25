import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Client } from "backlog-js";
import { type Mock, afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { uploadAttachments } from "./upload-attachments";

vi.mock("backlog-js", () => import("@repo/test-utils/mock-backlog-js").then((m) => m.default));

const createMockClient = () =>
  ({
    postSpaceAttachment: vi
      .fn()
      .mockResolvedValueOnce({ id: 11 })
      .mockResolvedValueOnce({ id: 12 }),
  }) as unknown as Client & { postSpaceAttachment: Mock };

describe("uploadAttachments", () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "bee-upload-"));
    await writeFile(join(dir, "screenshot.png"), "png-bytes");
    await writeFile(join(dir, "log.txt"), "log-bytes");
    await mkdir(join(dir, "folder"));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns an empty list without calling the API when no paths are given", async () => {
    const client = createMockClient();

    await expect(uploadAttachments(client, [])).resolves.toEqual([]);
    expect(client.postSpaceAttachment).not.toHaveBeenCalled();
  });

  it("uploads each file under its base name and returns the attachment IDs in order", async () => {
    const client = createMockClient();

    const ids = await uploadAttachments(client, [
      join(dir, "screenshot.png"),
      join(dir, "log.txt"),
    ]);

    expect(ids).toEqual([11, 12]);
    const uploaded = client.postSpaceAttachment.mock.calls.map(([form]) => {
      const file = (form as FormData).get("file") as File;
      return file.name;
    });
    expect(uploaded).toEqual(["screenshot.png", "log.txt"]);
    const first = (client.postSpaceAttachment.mock.calls[0][0] as FormData).get("file") as File;
    await expect(first.text()).resolves.toBe("png-bytes");
  });

  it("names the path and uploads nothing when a file does not exist", async () => {
    const client = createMockClient();

    await expect(
      uploadAttachments(client, [join(dir, "screenshot.png"), join(dir, "missing.png")]),
    ).rejects.toThrow(`File not found: ${join(dir, "missing.png")}`);
    expect(client.postSpaceAttachment).not.toHaveBeenCalled();
  });

  it("names the path when it is a directory", async () => {
    const client = createMockClient();

    await expect(uploadAttachments(client, [join(dir, "folder")])).rejects.toThrow(
      `Expected a file but got a directory: ${join(dir, "folder")}`,
    );
  });
});
