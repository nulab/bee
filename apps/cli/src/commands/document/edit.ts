import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import { updateDocument, updateDocumentContent } from "backlog-js";
import { getClient } from "@repo/backlog-utils";
import { outputResult, UserError } from "@repo/cli-utils";
import consola from "consola";
import { BeeCommand, ENV_AUTH } from "../../lib/bee-command";
import * as opt from "../../lib/common-options";

const edit = new BeeCommand("edit")
  .summary("Edit a document")
  .description(
    `Update the title or emoji, or replace the entire document body. Pass an empty value to clear a field. Use \`--body-file -\` to read the body from stdin.

The body is the Pandoc Markdown that \`bee document view --json plain\` returns, which keeps the document structure in attributes such as \`{#H-1}\`. Edit that Markdown and send it back, keeping the attributes you do not mean to change: a heading sent without its ID loses it, which breaks links to it. Backlog applies only the difference, so untouched parts and people editing in the browser are not disturbed.`,
  )
  .argument("<document>", "Document ID")
  .option("-t, --title <text>", "New title of the document")
  .option("--emoji <emoji>", "New emoji for the document")
  .option("-b, --body <text>", "New Markdown body of the document")
  .option("--body-file <path>", "Read the new Markdown body from a file or stdin")
  .addOption(opt.json())
  .addOption(opt.space())
  .envVars([...ENV_AUTH])
  .examples([
    { description: "Update the title", command: 'bee document edit 12345 -t "Meeting Notes"' },
    { description: "Remove the emoji", command: 'bee document edit 12345 --emoji ""' },
    {
      description: "Save the body as Markdown to edit locally",
      command: "bee document view 12345 --json plain | jq -r .plain > notes.md",
    },
    {
      description: "Replace the body with the edited file",
      command: "bee document edit 12345 --body-file notes.md",
    },
  ])
  .action(async (documentId, opts) => {
    const { title, emoji, body, bodyFile } = opts;
    const hasMetadata = title !== undefined || emoji !== undefined;
    const hasBody = body !== undefined || bodyFile !== undefined;

    if (body !== undefined && bodyFile !== undefined) {
      throw new UserError("Use either --body or --body-file.");
    }
    if (hasMetadata === hasBody) {
      throw new UserError(
        "Provide --title or --emoji for a metadata edit, or --body or --body-file for a body edit.",
      );
    }

    let content = body;
    if (bodyFile !== undefined) {
      content = bodyFile === "-" ? await text(process.stdin) : await readFile(bodyFile, "utf8");
    }
    const { client } = await getClient(opts.space);
    const result =
      content === undefined
        ? await updateDocument(client, documentId, { title, emoji })
        : await updateDocumentContent(client, documentId, content);

    outputResult(result, opts, (data) => {
      if ("code" in data && typeof data.code === "string") {
        if (data.code === "NO_CHANGE") {
          consola.info(`Document ${data.id} already has this content`);
        } else {
          consola.warn(`Backlog left document ${data.id} unchanged (${data.code})`);
        }
      } else {
        consola.success(`Updated document ${data.title} (ID: ${data.id})`);
      }
      if ("markdownIsFallback" in data && data.markdownIsFallback) {
        consola.warn(
          "Backlog returned fallback text. Open the document in Backlog before editing its body again.",
        );
      }
    });
  });

export default edit;
