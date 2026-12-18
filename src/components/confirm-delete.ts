import { choose } from "@/components/ask-dialog";

/**
 * Asks before a record is deleted. An archived record is deleted forever or kept; an active
 * one can be archived instead, which hides it from lists and new use but keeps its history.
 * Resolves what was picked, or null for Cancel.
 */
export async function confirmDelete(
  name: string,
  archived: boolean,
  uses: string,
  detail: string,
): Promise<"delete" | "archive" | null> {
  if (archived) {
    const picked = await choose({
      title: `Delete “${name}” forever?`,
      description: detail || undefined,
      answers: [{ value: "delete", label: "Delete Forever", main: true }],
    });
    return picked === "delete" ? "delete" : null;
  }
  const picked = await choose({
    title: `Delete “${name}”?`,
    description:
      (uses ? `It is used by ${uses}. ` : "") +
      "Archive it to hide it from lists and new use while keeping its history." +
      (detail ? ` ${detail}` : ""),
    answers: [
      { value: "delete", label: "Delete", destructive: true },
      { value: "archive", label: "Archive", main: true },
    ],
  });
  return picked === "delete" || picked === "archive" ? picked : null;
}
