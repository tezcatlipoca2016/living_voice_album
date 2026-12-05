export interface RecordingDraftContext {
  ownerId: number;
  projectId: number;
  chapterId?: number;
  promptText: string;
  mediaType: "audio" | "video";
  source: "portal" | "memory" | "family";
  keyword?: string;
}

export interface RecordingDraft {
  id: string;
  context: RecordingDraftContext;
  createdAt: number;
  updatedAt: number;
  durationSeconds: number;
  /** `recording` after a reload means an interrupted, possibly incomplete capture. */
  status: "recording" | "ready" | "uploading" | "saved";
  mimeType: string;
  blob: Blob;
}

export const RECORDING_DRAFTS_CHANGED = "living-voice-recording-drafts-changed";
const DATABASE_NAME = "living-voice-recording-drafts";
const DATABASE_VERSION = 1;
const DRAFTS = "drafts";
const CHUNKS = "chunks";

type DraftMetadata = Omit<RecordingDraft, "blob">;
interface StoredChunk {
  draftId: string;
  sequence: number;
  blob: Blob;
}

let connection: Promise<IDBDatabase> | undefined;
const activeDraftIds = new Set<string>();

/** Same-page live journals are not interrupted drafts. A reload naturally clears this registry. */
export function getActiveRecordingDraftIds(): Set<string> {
  return new Set(activeDraftIds);
}

export function setRecordingDraftActive(id: string, active: boolean): void {
  if (active) activeDraftIds.add(id);
  else activeDraftIds.delete(id);
  changed();
}

function openDatabase(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) {
    return Promise.reject(
      new Error("On-device storage is not available in this browser.")
    );
  }
  if (!connection) {
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        const drafts = database.createObjectStore(DRAFTS, { keyPath: "id" });
        drafts.createIndex("ownerId", "context.ownerId");
        const chunks = database.createObjectStore(CHUNKS, {
          keyPath: ["draftId", "sequence"],
        });
        chunks.createIndex("draftId", "draftId");
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          connection = undefined;
        };
        database.onclose = () => {
          connection = undefined;
        };
        resolve(database);
      };
      request.onerror = () =>
        reject(
          request.error ??
            new Error("Could not open on-device recording storage.")
        );
      request.onblocked = () =>
        reject(
          new Error(
            "On-device recording storage is blocked. Close other tabs of this app and try again."
          )
        );
    });
    connection = opening;
    void opening.catch(() => {
      if (connection === opening) connection = undefined;
    });
  }
  return connection;
}

/** Resolve only on transaction commit, never merely on an individual successful request. */
function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ??
          new Error("On-device recording storage transaction was interrupted.")
      );
    transaction.onerror = () => {
      /* onabort supplies the actual error. */
    };
  });
}

function changed() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(RECORDING_DRAFTS_CHANGED));
  }
}

function randomId(): string {
  // Never fall back to timestamps, owner IDs, or Math.random for a draft identity.
  if (typeof globalThis.crypto?.randomUUID === "function")
    return crypto.randomUUID();
  if (typeof globalThis.crypto?.getRandomValues !== "function")
    throw new Error("Secure draft IDs are unavailable in this browser.");
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

export async function createRecordingDraft(
  context: RecordingDraftContext
): Promise<string> {
  const id = randomId();
  const database = await openDatabase();
  const transaction = database.transaction(DRAFTS, "readwrite");
  const done = transactionDone(transaction);
  const now = Date.now();
  const draft: DraftMetadata = {
    id,
    context: { ...context },
    createdAt: now,
    updatedAt: now,
    durationSeconds: 0,
    status: "recording",
    mimeType: "",
  };
  transaction.objectStore(DRAFTS).add(draft);
  await done;
  changed();
  return id;
}

/** A sequence belongs to a capture, not an I/O attempt: retries cannot append twice. */
export async function appendRecordingDraftChunk(
  id: string,
  ownerId: number,
  sequence: number,
  blob: Blob,
  durationSeconds: number
): Promise<void> {
  if (!Number.isSafeInteger(sequence) || sequence < 0)
    throw new Error("Invalid recording chunk sequence.");
  if (!blob.size) return;
  const database = await openDatabase();
  const transaction = database.transaction([DRAFTS, CHUNKS], "readwrite");
  const done = transactionDone(transaction);
  const drafts = transaction.objectStore(DRAFTS);
  const chunks = transaction.objectStore(CHUNKS);
  const request = drafts.get(id);
  request.onsuccess = () => {
    const draft = request.result as DraftMetadata | undefined;
    if (
      !draft ||
      draft.context.ownerId !== ownerId ||
      draft.status !== "recording"
    )
      return;
    const existing = chunks.get([id, sequence]);
    existing.onsuccess = () => {
      if (existing.result) return;
      chunks.add({ draftId: id, sequence, blob } satisfies StoredChunk);
      drafts.put({
        ...draft,
        updatedAt: Math.max(draft.updatedAt, Date.now()),
        durationSeconds: Math.max(draft.durationSeconds, durationSeconds),
        mimeType: draft.mimeType || blob.type,
      } satisfies DraftMetadata);
    };
  };
  await done;
  // Active capture UIs already have a timer. Do not make recovery panels read full
  // Blobs every second; finalization/deactivation will emit a single refresh.
  if (!activeDraftIds.has(id)) changed();
}

/** Chunks already contain the bytes; finalization only commits full-blob metadata. */
export async function finalizeRecordingDraft(
  id: string,
  ownerId: number,
  metadata: { durationSeconds: number; mimeType: string }
): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(DRAFTS, "readwrite");
  const done = transactionDone(transaction);
  const drafts = transaction.objectStore(DRAFTS);
  const request = drafts.get(id);
  request.onsuccess = () => {
    const draft = request.result as DraftMetadata | undefined;
    if (!draft || draft.context.ownerId !== ownerId || draft.status === "saved")
      return;
    drafts.put({
      ...draft,
      ...metadata,
      updatedAt: Date.now(),
      status: "ready",
    } satisfies DraftMetadata);
  };
  await done;
  changed();
}

function reconstruct(
  draft: DraftMetadata,
  chunks: StoredChunk[]
): RecordingDraft {
  return {
    ...draft,
    blob: new Blob(
      chunks.sort((a, b) => a.sequence - b.sequence).map(chunk => chunk.blob),
      { type: draft.mimeType }
    ),
  };
}

export async function listRecordingDrafts(
  ownerId: number,
  projectId?: number
): Promise<RecordingDraft[]> {
  const database = await openDatabase();
  const transaction = database.transaction([DRAFTS, CHUNKS], "readonly");
  const done = transactionDone(transaction);
  const result: RecordingDraft[] = [];
  const request = transaction
    .objectStore(DRAFTS)
    .index("ownerId")
    .getAll(ownerId);
  request.onsuccess = () => {
    for (const draft of request.result as DraftMetadata[]) {
      if (
        draft.status === "saved" ||
        (projectId !== undefined && draft.context.projectId !== projectId)
      )
        continue;
      const chunks = transaction
        .objectStore(CHUNKS)
        .index("draftId")
        .getAll(draft.id);
      chunks.onsuccess = () => {
        const recording = reconstruct(draft, chunks.result as StoredChunk[]);
        if (recording.blob.size > 0) result.push(recording);
      };
    }
  };
  await done;
  return result.sort(
    (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)
  );
}

export async function getRecordingDraft(
  id: string,
  ownerId: number
): Promise<RecordingDraft | null> {
  const database = await openDatabase();
  const transaction = database.transaction([DRAFTS, CHUNKS], "readonly");
  const done = transactionDone(transaction);
  let result: RecordingDraft | null = null;
  const request = transaction.objectStore(DRAFTS).get(id);
  request.onsuccess = () => {
    const draft = request.result as DraftMetadata | undefined;
    if (!draft || draft.context.ownerId !== ownerId) return;
    const chunks = transaction.objectStore(CHUNKS).index("draftId").getAll(id);
    chunks.onsuccess = () => {
      result = reconstruct(draft, chunks.result as StoredChunk[]);
    };
  };
  await done;
  return result;
}

/** Delete all chunk records without loading their Blob values into memory. */
function deleteChunks(store: IDBObjectStore, id: string) {
  const request = store.index("draftId").openKeyCursor(IDBKeyRange.only(id));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    store.delete(cursor.primaryKey);
    cursor.continue();
  };
}

export async function deleteRecordingDraft(
  id: string,
  ownerId: number
): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction([DRAFTS, CHUNKS], "readwrite");
  const done = transactionDone(transaction);
  const drafts = transaction.objectStore(DRAFTS);
  const request = drafts.get(id);
  request.onsuccess = () => {
    const draft = request.result as DraftMetadata | undefined;
    if (!draft || draft.context.ownerId !== ownerId) return;
    drafts.delete(id);
    deleteChunks(transaction.objectStore(CHUNKS), id);
  };
  await done;
  changed();
}

export async function updateRecordingDraftContext(
  id: string,
  ownerId: number,
  patch: { chapterId?: number }
): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(DRAFTS, "readwrite");
  const done = transactionDone(transaction);
  const drafts = transaction.objectStore(DRAFTS);
  const request = drafts.get(id);
  request.onsuccess = () => {
    const draft = request.result as DraftMetadata | undefined;
    if (!draft || draft.context.ownerId !== ownerId) return;
    // Explicitly whitelist chapterId: runtime callers cannot change the owner/project.
    const context = { ...draft.context };
    if (Object.prototype.hasOwnProperty.call(patch, "chapterId"))
      context.chapterId = patch.chapterId;
    drafts.put({
      ...draft,
      context,
      updatedAt: Date.now(),
    } satisfies DraftMetadata);
  };
  await done;
  changed();
}

/** Only call after confirmed server save; saved bytes no longer need device space. */
export async function markRecordingDraftSaved(
  id: string,
  ownerId: number
): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction([DRAFTS, CHUNKS], "readwrite");
  const done = transactionDone(transaction);
  const drafts = transaction.objectStore(DRAFTS);
  const request = drafts.get(id);
  request.onsuccess = () => {
    const draft = request.result as DraftMetadata | undefined;
    if (!draft || draft.context.ownerId !== ownerId) return;
    drafts.put({
      ...draft,
      updatedAt: Date.now(),
      status: "saved",
    } satisfies DraftMetadata);
    deleteChunks(transaction.objectStore(CHUNKS), id);
  };
  await done;
  changed();
}
