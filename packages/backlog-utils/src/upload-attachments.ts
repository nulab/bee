import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { UserError } from "@repo/cli-utils";
import { type Client, postSpaceAttachment } from "backlog-js";

const readLocalFile = async (path: string): Promise<File> => {
  try {
    return new File([await readFile(path)], basename(path));
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT") {
      throw new UserError(`File not found: ${path}`);
    }
    if (code === "EISDIR") {
      throw new UserError(`Expected a file but got a directory: ${path}`);
    }
    throw error;
  }
};

/**
 * Uploads local files to the space and returns their attachment IDs.
 *
 * Every file is read before the first upload, so a missing path fails the
 * command without leaving orphaned uploads behind. The returned IDs can be
 * passed as `attachmentId` when creating or updating an issue or a comment.
 */
export const uploadAttachments = async (client: Client, paths: string[]): Promise<number[]> => {
  const files = await Promise.all(paths.map(readLocalFile));

  const ids: number[] = [];
  for (const file of files) {
    const form = new FormData();
    form.append("file", file);
    // oxlint-disable-next-line no-await-in-loop -- upload one file at a time to stay within rate limits
    const { id } = await postSpaceAttachment(client, form);
    ids.push(id);
  }
  return ids;
};
