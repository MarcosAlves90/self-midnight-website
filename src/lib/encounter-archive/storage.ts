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
 * Read the optional archive head before unrelated mutations enqueue Firestore
 * writes. The returned recorder only writes, so it is safe in all outcome
 * branches after additional character/campaign writes.
 */
export async function prepareEncounterArchiveCapture(
  db: Database,
  transaction: FirebaseFirestore.Transaction,
  current: EncounterDocument,
  author: string,
  action: string,
): Promise<(next: EncounterDocument) => void> {
  const noop = () => undefined;
  const secret = process.env.ENCOUNTER_ARCHIVE_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32 || current.adminId !== author)
    return noop;
  let previous;
  try {
    const validated = createPrivateEncounterArchive(
      current,
      author,
      new Date(),
    );
    previous = openEncounterArchive(
      sealEncounterArchive(validated, author, secret),
      author,
      secret,
    ).current;
  } catch {
    return noop;
  }

  const reference = db.collection("encounterArchives").doc(current.id);
  const existing = await transaction.get(reference);
  const archive = continuation(existing.data()?.file, current, author, secret);
  return (next) => {
    let latest;
    try {
      const pack = createPrivateEncounterArchive(next, author, new Date());
      latest = openEncounterArchive(
        sealEncounterArchive(pack, author, secret),
        author,
        secret,
      ).current;
    } catch {
      // Insufficient sharing scope or unsupported snapshot: do not retain it.
      return;
    }
    if (latest.revision !== previous.revision + 1 || latest.at < previous.at)
      return;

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
      let file;
      try {
        file = sealEncounterArchive(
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
      } catch {
        // Bounded storage; promote the oldest outcome rather than reordering.
        checkpoint = events.shift()!.frame;
        continue;
      }
      transaction.set(reference, { file });
      return;
    }
  };
}

export async function captureEncounterArchiveOutcome(
  db: Database,
  transaction: FirebaseFirestore.Transaction,
  current: EncounterDocument,
  next: EncounterDocument,
  author: string,
  action: string,
) {
  (
    await prepareEncounterArchiveCapture(
      db,
      transaction,
      current,
      author,
      action,
    )
  )(next);
}
