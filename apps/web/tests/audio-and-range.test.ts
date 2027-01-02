import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite";
import { consumeAudioPlay, getAudioPlayCounts } from "../src/lib/exam/audioPlays";
import { parseDslToGroups, serializeGroupsToDsl } from "../src/lib/exam/dsl";
import { buildMediaEtag, parseHttpByteRange } from "../src/lib/media/rangeStream";

test("parseHttpByteRange handles standard, open-ended, suffix, clamped, and invalid ranges", () => {
  assert.equal(parseHttpByteRange(null, 100), null);
  assert.deepEqual(parseHttpByteRange("bytes=0-43", 1000), {
    invalid: false,
    start: 0,
    end: 43,
    chunkSize: 44,
  });
  assert.deepEqual(parseHttpByteRange("bytes=900-", 1000), {
    invalid: false,
    start: 900,
    end: 999,
    chunkSize: 100,
  });
  assert.deepEqual(parseHttpByteRange("bytes=-200", 1000), {
    invalid: false,
    start: 800,
    end: 999,
    chunkSize: 200,
  });
  assert.deepEqual(parseHttpByteRange("bytes=50-5000", 100), {
    invalid: false,
    start: 50,
    end: 99,
    chunkSize: 50,
  });
  assert.deepEqual(parseHttpByteRange("bytes=100-120", 100), { invalid: true });
  assert.deepEqual(parseHttpByteRange("bytes=50-10", 100), { invalid: true });
  assert.deepEqual(parseHttpByteRange("bytes=-0", 100), { invalid: true });
  assert.deepEqual(parseHttpByteRange("items=0-5", 100), { invalid: true });
  assert.deepEqual(parseHttpByteRange("bytes=0-1", 0), { invalid: true });

  assert.equal(buildMediaEtag(44100, 1700000000.9), '"44100-1700000000"');
});

test("DSL parses and round-trips audio tokens and single/multi-line transcripts", () => {
  const manifest = {
    aud_u_abc123: "/api/media/exam_1/aud_u_abc123.mp3",
    aud_u_def456: "/api/media/exam_1/aud_u_def456.wav",
  };
  const dsl = `[!b:$PART 1. LISTENING:$]
[!sub:$Listen and choose the best answer.$]
[audio:$aud_u_abc123$|max=2|title=Section 1]
[!transcript:$Line 1: Hello class.
Line 2: Welcome to the lab.$]
Câu 1: Where does the talk happen?
  [audio:$aud_u_def456$|max=1]
  *A. In the lab
  B. In the gym
  [!transcript:$Speaker confirms lab location.$]`;

  const groups = parseDslToGroups(dsl, manifest);
  assert.equal(groups.length, 1);
  const g = groups[0];
  assert.equal(
    g.transcript,
    "Line 1: Hello class.\nLine 2: Welcome to the lab."
  );
  const gAudio = g.passage_segments.find((s) => s.kind === "audio");
  assert.ok(gAudio);
  assert.equal(gAudio.audio_id, "aud_u_abc123");
  assert.equal(gAudio.audio_url, manifest.aud_u_abc123);
  assert.equal(gAudio.audio_max_plays, 2);
  assert.equal(gAudio.audio_title, "Section 1");

  const q = g.questions[0];
  assert.equal(q.transcript, "Speaker confirms lab location.");
  const qAudio = q.stem_segments.find((s) => s.kind === "audio");
  assert.ok(qAudio);
  assert.equal(qAudio.audio_id, "aud_u_def456");
  assert.equal(qAudio.audio_max_plays, 1);

  const ser = serializeGroupsToDsl(groups);
  assert.ok(ser.dsl.includes("[audio:$aud_u_abc123$|max=2|title=Section 1]"));
  assert.ok(ser.dsl.includes("[!transcript:$Line 1: Hello class."));
  assert.ok(ser.dsl.includes("[audio:$aud_u_def456$|max=1]"));
  assert.ok(ser.dsl.includes("[!transcript:$Speaker confirms lab location.$]"));
});

test("consumeAudioPlay enforces server-side play limits, isolates actor/seed, and allows unlimited", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epio-audio-"));
  const prevDb = process.env.DATABASE_PATH;
  const prevData = process.env.EPIOZOTA_DATA_DIR;
  try {
    process.env.EPIOZOTA_DATA_DIR = tmpDir;
    process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
    resetDbForTesting();
    const db = getDb();

    const admin = db.prepare("SELECT id FROM users LIMIT 1").get() as { id: string };
    const examId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode,
                          grading_config_json, config_json, total_questions, created_at, updated_at)
       VALUES (?, ?, ?, 'Listening QA', 'Tiếng Anh', 30, 'published', 'link', '{}', '{}', 1, ?, ?)`
    ).run(examId, "audtst", admin.id, now, now);

    const p1 = consumeAudioPlay({
      examId,
      actorKey: "guest:g1",
      attemptSeed: 111,
      audioId: "aud_1",
      maxPlays: 2,
    });
    assert.deepEqual(p1, { allowed: true, play_count: 1, max_plays: 2, remaining: 1 });

    const p2 = consumeAudioPlay({
      examId,
      actorKey: "guest:g1",
      attemptSeed: 111,
      audioId: "aud_1",
      maxPlays: 2,
    });
    assert.deepEqual(p2, { allowed: true, play_count: 2, max_plays: 2, remaining: 0 });

    const p3 = consumeAudioPlay({
      examId,
      actorKey: "guest:g1",
      attemptSeed: 111,
      audioId: "aud_1",
      maxPlays: 2,
    });
    assert.deepEqual(p3, { allowed: false, play_count: 2, max_plays: 2, remaining: 0 });

    // Different actor is isolated
    const otherActor = consumeAudioPlay({
      examId,
      actorKey: "guest:g2",
      attemptSeed: 111,
      audioId: "aud_1",
      maxPlays: 2,
    });
    assert.equal(otherActor.allowed, true);
    assert.equal(otherActor.play_count, 1);

    // Persisted counts read back after reload
    const counts = getAudioPlayCounts(examId, "guest:g1", 111);
    assert.equal(counts.aud_1, 2);

    // Unlimited maxPlays = 0 always allowed
    for (let i = 1; i <= 4; i++) {
      const u = consumeAudioPlay({
        examId,
        actorKey: "guest:g1",
        attemptSeed: 222,
        audioId: "aud_unlim",
        maxPlays: 0,
      });
      assert.equal(u.allowed, true);
      assert.equal(u.play_count, i);
      assert.equal(u.remaining, null);
    }
  } finally {
    resetDbForTesting();
    if (prevDb === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDb;
    if (prevData === undefined) delete process.env.EPIOZOTA_DATA_DIR;
    else process.env.EPIOZOTA_DATA_DIR = prevData;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
