import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { readFileOrStdin } from "./file";

const stdinWith = (content: string) =>
  ({
    [Symbol.asyncIterator]: async function* generate() {
      yield Buffer.from(content);
    },
  }) as unknown as typeof process.stdin;

describe("readFileOrStdin", () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "bee-file-"));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns the file content without trimming it", async () => {
    const path = join(dir, "body.md");
    await writeFile(path, "    code\n\n");

    await expect(readFileOrStdin(path)).resolves.toBe("    code\n\n");
  });

  it("reads standard input when the path is -", async () => {
    const spy = vi.spyOn(process, "stdin", "get").mockReturnValue(stdinWith("from stdin\n"));

    await expect(readFileOrStdin("-")).resolves.toBe("from stdin\n");

    spy.mockRestore();
  });

  it("names the path when the file does not exist", async () => {
    const path = join(dir, "missing.md");

    await expect(readFileOrStdin(path)).rejects.toThrow(`File not found: ${path}`);
  });

  it("names the path when it is a directory", async () => {
    await expect(readFileOrStdin(dir)).rejects.toThrow(
      `Expected a file but got a directory: ${dir}`,
    );
  });
});
