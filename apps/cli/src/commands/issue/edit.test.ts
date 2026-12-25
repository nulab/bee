import consola from "consola";
import { describe, expect, it, vi } from "vite-plus/test";
import { itOutputsJson, mockGetClient, parseCommand, setupCommandTest } from "@repo/test-utils";

const { mockClient, host } = setupCommandTest({ patchIssue: vi.fn() });

const mockUploadAttachments = vi.hoisted(() => vi.fn().mockResolvedValue([]));

vi.mock("@repo/backlog-utils", async (importOriginal) => ({
  ...(await importOriginal()),
  ...mockGetClient(mockClient, host),
  uploadAttachments: mockUploadAttachments,
}));

vi.mock("backlog-js", () => import("@repo/test-utils/mock-backlog-js").then((m) => m.default));
vi.mock("consola", () => import("@repo/test-utils/mock-consola"));

describe("issue edit", () => {
  it("updates issue summary", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "New title" });

    await parseCommand(() => import("./edit"), ["TEST-1", "--title", "New title"]);

    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({ summary: "New title" }),
    );
    expect(consola.success).toHaveBeenCalledWith("Updated issue TEST-1: New title");
  });

  it("updates assignee and priority", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" });

    await parseCommand(
      () => import("./edit"),
      ["TEST-1", "--assignee", "12345", "--priority", "high"],
    );

    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({ assigneeId: 12_345, priorityId: 2 }),
    );
  });

  it("resolves @me to current user ID for assignee", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" });

    await parseCommand(() => import("./edit"), ["TEST-1", "--assignee", "@me"]);

    expect(mockClient.getMyself).toHaveBeenCalled();
    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({ assigneeId: 99 }),
    );
  });

  it("passes comment with the update", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" });

    await parseCommand(
      () => import("./edit"),
      ["TEST-1", "--title", "New title", "--comment", "Updated"],
    );

    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({ summary: "New title", comment: "Updated" }),
    );
  });

  it("passes notifiedUserId and attachmentId to API", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" });

    await parseCommand(
      () => import("./edit"),
      [
        "TEST-1",
        "--title",
        "Title",
        "--notify",
        "111",
        "--notify",
        "222",
        "--attachment",
        "1",
        "--attachment",
        "2",
      ],
    );

    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({
        notifiedUserId: [111, 222],
        attachmentId: [1, 2],
      }),
    );
  });

  it("passes categoryId, versionId, and milestoneId to API", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" });

    await parseCommand(
      () => import("./edit"),
      [
        "TEST-1",
        "--title",
        "Title",
        "--category",
        "10",
        "--category",
        "20",
        "--version",
        "30",
        "--milestone",
        "40",
        "--milestone",
        "50",
      ],
    );

    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({
        categoryId: [10, 20],
        versionId: [30],
        milestoneId: [40, 50],
      }),
    );
  });

  it(
    "outputs JSON when --json flag is set",
    itOutputsJson(
      () => import("./edit"),
      ["TEST-1", "--title", "Title", "--json"],
      "TEST-1",
      () => mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" }),
    ),
  );

  it("sends only specified fields in PATCH payload", async () => {
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "New title" });

    await parseCommand(() => import("./edit"), ["TEST-1", "--title", "New title"]);

    const [[issueKey, payload]] = mockClient.patchIssue.mock.calls;
    expect(issueKey).toBe("TEST-1");
    expect(payload).toEqual({
      summary: "New title",
      description: undefined,
      statusId: undefined,
      priorityId: undefined,
      issueTypeId: undefined,
      assigneeId: undefined,
      categoryId: [],
      versionId: [],
      milestoneId: [],
      resolutionId: undefined,
      parentIssueId: undefined,
      startDate: undefined,
      dueDate: undefined,
      estimatedHours: undefined,
      actualHours: undefined,
      comment: undefined,
      notifiedUserId: [],
      attachmentId: [],
    });
  });

  it("uploads files given with --file and attaches them with the --attachment IDs", async () => {
    mockUploadAttachments.mockResolvedValueOnce([10, 11]);
    mockClient.patchIssue.mockResolvedValue({ issueKey: "TEST-1", summary: "Title" });

    await parseCommand(
      () => import("./edit"),
      ["TEST-1", "--attachment", "1", "--file", "a.log", "--file", "b.png"],
    );

    expect(mockUploadAttachments).toHaveBeenCalledWith(mockClient, ["a.log", "b.png"]);
    expect(mockClient.patchIssue).toHaveBeenCalledWith(
      "TEST-1",
      expect.objectContaining({ attachmentId: [1, 10, 11] }),
    );
  });

  it("does not upload files when the priority is unknown", async () => {
    await expect(
      parseCommand(() => import("./edit"), ["TEST-1", "--priority", "invalid", "--file", "a.png"]),
    ).rejects.toThrow('Unknown priority "invalid"');
    expect(mockUploadAttachments).not.toHaveBeenCalled();
  });

  it("does not upload files when a numeric option is invalid", async () => {
    await expect(
      parseCommand(() => import("./edit"), ["TEST-1", "--status", "abc", "--file", "a.png"]),
    ).rejects.toThrow("--status");
    expect(mockUploadAttachments).not.toHaveBeenCalled();
  });

  it("throws error for unknown priority name", async () => {
    const { default: edit } = await import("./edit");
    await expect(
      edit.parseAsync(["TEST-1", "--priority", "invalid"], { from: "user" }),
    ).rejects.toThrow('Unknown priority "invalid". Valid values: high, normal, low');
  });
});
