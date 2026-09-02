import { describe, expect, it } from "vitest";
import { noteService } from "./local-note-service";

describe("local note service", () => {
  it("stores notes and notifies listeners without Firebase", async () => {
    const userId = `local-notes-${Date.now()}`;
    const characterId = "character-1";
    const snapshots: string[][] = [];
    const unsubscribe = noteService.listenToNotes(
      userId,
      characterId,
      (notes) => snapshots.push(notes.map((note) => note.title)),
    );

    await noteService.createNote(userId, characterId, {
      title: "Investigação local",
      content: "Sem conexão",
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    unsubscribe();

    expect(snapshots.at(-1)).toEqual(["Investigação local"]);
  });
});
