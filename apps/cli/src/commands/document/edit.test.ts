import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import { itOutputsJson, mockGetClient, parseCommand, setupCommandTest } from "@repo/test-utils";
import consola from "consola";
import { describe, expect, it, vi } from "vite-plus/test";

const { mockClient, host } = setupCommandTest({
  updateDocument: vi.fn().mockResolvedValue({ id: "1", title: "Notes" }),
  updateDocumentContent: vi.fn().mockResolvedValue({ id: "1", title: "Notes" }),
});

vi.mock("@repo/backlog-utils", async (importOriginal) => ({
  ...(await importOriginal()),
  ...mockGetClient(mockClient, host),
}));
vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));
vi.mock("node:stream/consumers", () => ({ text: vi.fn() }));
vi.mock("backlog-js", () => import("@repo/test-utils/mock-backlog-js").then((m) => m.default));
vi.mock("consola", () => import("@repo/test-utils/mock-consola"));

const edit = (args: string[]) => parseCommand(() => import("./edit"), ["1", ...args]);

describe("document edit", () => {
  it("clears an emoji without replacing the body or title", async () => {
    await edit(["--emoji", ""]);

    expect(mockClient.updateDocument).toHaveBeenCalledWith("1", { title: undefined, emoji: "" });
    expect(mockClient.updateDocumentContent).not.toHaveBeenCalled();
  });

  it("reports the updated document by title and ID", async () => {
    await edit(["--title", "Notes"]);

    expect(consola.success).toHaveBeenCalledWith("Updated document Notes (ID: 1)");
  });

  it("reports a replaced body as an update when Backlog gives no reason code", async () => {
    mockClient.updateDocumentContent.mockResolvedValueOnce({ id: "1", title: "Notes", code: null });

    await edit(["--body", "Body"]);

    expect(consola.success).toHaveBeenCalledWith("Updated document Notes (ID: 1)");
    expect(consola.warn).not.toHaveBeenCalled();
  });

  it(
    "outputs the updated document as JSON when --json flag is set",
    itOutputsJson(() => import("./edit"), ["1", "--title", "Notes", "--json"], '"title":"Notes"'),
  );

  it("passes an explicitly empty Markdown body through", async () => {
    await edit(["--body", ""]);

    expect(mockClient.updateDocumentContent).toHaveBeenCalledWith("1", "");
    expect(mockClient.updateDocument).not.toHaveBeenCalled();
  });

  it("preserves the Markdown from a file or stdin", async () => {
    const markdown = "    code\n\n";
    vi.mocked(readFile).mockResolvedValueOnce(markdown);
    vi.mocked(text).mockResolvedValueOnce(markdown);

    await edit(["--body-file", "notes.md"]);
    await edit(["--body-file", "-"]);

    expect(readFile).toHaveBeenCalledWith("notes.md", "utf8");
    expect(text).toHaveBeenCalledWith(process.stdin);
    expect(mockClient.updateDocumentContent.mock.calls).toEqual([
      ["1", markdown],
      ["1", markdown],
    ]);
  });

  it("names the --body-file path when the file does not exist", async () => {
    vi.mocked(readFile).mockRejectedValueOnce(
      Object.assign(new Error("ENOENT"), { code: "ENOENT" }),
    );

    await expect(edit(["--body-file", "notes.md"])).rejects.toThrow("File not found: notes.md");
    expect(mockClient.updateDocumentContent).not.toHaveBeenCalled();
  });

  it.each([
    [[]],
    [["--title", "Notes", "--body", "Body"]],
    [["--body", "Body", "--body-file", "-"]],
  ])("rejects missing or conflicting edit flags (%j)", async (args) => {
    await expect(edit(args)).rejects.toThrow(/Provide --title|Use either --body/);
    expect(mockClient.updateDocument).not.toHaveBeenCalled();
    expect(mockClient.updateDocumentContent).not.toHaveBeenCalled();
  });

  it("reports an unchanged body and warns when Markdown generation falls back", async () => {
    mockClient.updateDocumentContent.mockResolvedValueOnce({
      id: "1",
      title: "Notes",
      code: "NO_CHANGE",
      markdownIsFallback: true,
    });

    await edit(["--body", "Same"]);

    expect(consola.info).toHaveBeenCalledWith("Document 1 already has this content");
    expect(consola.warn).toHaveBeenCalledWith(expect.stringContaining("fallback text"));
    expect(consola.success).not.toHaveBeenCalled();
  });

  it("reports other no-update reasons from Backlog", async () => {
    mockClient.updateDocumentContent.mockResolvedValueOnce({
      id: "1",
      title: "Notes",
      code: "OTHER_REASON",
      markdownIsFallback: false,
    });

    await edit(["--body", "Body"]);

    expect(consola.warn).toHaveBeenCalledWith("Backlog left document 1 unchanged (OTHER_REASON)");
    expect(consola.success).not.toHaveBeenCalled();
  });
});
