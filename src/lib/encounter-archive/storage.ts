import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  createPrivateEncounterArchive,
  encounterArchiveFrameDigest,
  openEncounterArchive,
  sealEncounterArchive,
} from "@/lib/encounter-archive/archive";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Database = ReturnType<typeof getAdminDb>;

function continuation(
  file: unknown,
  source: EncounterDocument,
  owner: string,
  secret: string,
) {
  const baseline = createPrivateEncounterArchive(source, owner, new Date());
  if (typeof file === "string") {
    try {
      const saved = openEncounterArchive(file, owner, secret);
      if (
        saved.archive.encounterId === source.id &&
        saved.archive.createdAt === baseline.createdAt &&
        encounterArchiveFrameDigest(saved.current) ===
          encounterArchiveFrameDigest(baseline.checkpoint)
      ) {
        return {
          ...saved.archive,
          title: baseline.title,
          status: baseline.status,
          exportedAt: baseline.exportedAt,
        };
      }
    } catch {
      // Legacy or invalidly retained history is not synthesized or applied.
    }
  }
  return openEncounterArchive(
    sealEncounterArchive(baseline, owner, secret),
    owner,
    secret,
  ).archive;
}

export async function exportCurrentEncounterArchive(
  db: Database,
  source: EncounterDocument,
  owner: string,
  secret: string,
) {
  const reference = db.collection("encounterArchives").doc(source.id);
  const history = await reference.get();
  const archive = continuation(history.data()?.file, source, owner, secret);
  return sealEncounterArchive(archive, owner, secret);
}

/**
 * Retain contiguous authoritative outcomes, not the client commands/roll inputs.
 * The ordinary encounter mutation remains its own authority.
 */
export async function captureEncounterArchiveOutcome(
  db: Database,
  transaction: FirebaseFirestore.Transaction,
  current: EncounterDocument,
  next: EncounterDocument,
  author: string,
  action: string,
) {
  const secret = process.env.ENCOUNTER_ARCHIVE_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32 || current.adminId !== author)
    return;
  let previous;
  let latest;
  try {
    const time = new Date();
    const validated = createPrivateEncounterArchive(current, author, time);
    const pack = createPrivateEncounterArchive(next, author, time);
    previous = openEncounterArchive(
      sealEncounterArchive(validated, author, secret),
      author,
      secret,
    ).current;
    latest = openEncounterArchive(
      sealEncounterArchive(pack, author, secret),
      author,
      secret,
    ).current;
  } catch {
    // Insufficient sharing scope or an unsupported snapshot: leave gameplay unchanged.
    return;
  }

  const reference = db.collection("encounterArchives").doc(current.id);
  const existing = await transaction.get(reference);
  const archive = continuation(existing.data()?.file, current, author, secret);
  const events = [
    ...archive.events,
    {
      previous: encounterArchiveFrameDigest(previous),
      action,
      frame: latest,
    },
  ];
  let checkpoint = archive.checkpoint;
  while (events.length) {
    try {
      const file = sealEncounterArchive(
        {
          ...archive,
          checkpoint,
          events,
          status: next.status,
          exportedAt: new Date().toISOString(),
        },
        author,
        secret,
      );
      transaction.set(reference, { file });
      return;
    } catch {
      // Bounded storage; promote the oldest outcome rather than reordering.
      checkpoint = events.shift()!.frame;
    }
  }
}
