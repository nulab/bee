import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import { UserError } from "./user-error";

const readFileOrStdin = async (path: string): Promise<string> => {
  if (path === "-") {
    return text(process.stdin);
  }

  try {
    return await readFile(path, "utf8");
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

export { readFileOrStdin };
