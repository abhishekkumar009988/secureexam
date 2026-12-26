// Run with pnpm test after installing the project's development dependencies.
/* eslint-disable @typescript-eslint/no-require-imports -- This Node test entry point uses CommonJS. */
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const root = join(__dirname, "..");

// Compile just the exam rules. Unit tests need neither a running Worker nor D1.
function loadExamCore() {
  const out = mkdtempSync(join(tmpdir(), "secureexam-test-"));
  try {
    execFileSync(
      process.execPath,
      [
        require.resolve("typescript/bin/tsc"),
        join(root, "server/exam-core.ts"),
        "--target",
        "ES2022",
        "--module",
        "commonjs",
        "--skipLibCheck",
        "--outDir",
        out,
      ],
      { stdio: "inherit" },
    );
    return require(join(out, "exam-core.js"));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const core = loadExamCore();
const config = { ...core.DEFAULT_CONFIG, count: 5, marks: 4, negative: 1, pass: 50 };
function paper(size) {
  return Array.from({ length: size }, (_, i) => ({
    text: "Question " + i,
    options: ["Zero", "One", "Two", "Three"],
    correct: i % 4,
    explanation: "Example solution",
  }));
}
const questions = core.validateQuestions(paper(config.count));

test("accepts a paper with 1,000 questions", () => {
  assert.equal(core.validateQuestions(paper(1000)).length, 1000);
});

test("rejects 1,001 questions", () => {
  assert.throws(() => core.validateQuestions(paper(1001)), /1000/);
});

test("rejects duplicate questions after normalization", () => {
  const qs = paper(2);
  qs[1].text = "  QUESTION   0 ";
  assert.throws(() => core.validateQuestions(qs), /duplicate question/);
});

test("rejects duplicate options after normalization", () => {
  const qs = paper(1);
  qs[0].options[2] = " one ";
  assert.throws(() => core.validateQuestions(qs), /distinct/);
});

test("rejects out-of-range answer keys", () => {
  const qs = paper(1);
  qs[0].correct = 4;
  assert.throws(() => core.validateQuestions(qs), /answer key/);
});

test("candidate questions omit answers and explanations", () => {
  const visible = core.publicQuestions(questions);
  assert.equal(visible.length, questions.length);
  for (const q of visible) {
    assert.ok(!("correct" in q) && !("explanation" in q));
  }
});

test("100 shuffled attempts retain every question and its answer", () => {
  const originals = new Map(questions.map((q) => [q.text, q.options[q.correct]]));
  for (let i = 0; i < 100; i++) {
    const attempt = core.attemptPaper(questions, config);
    assert.equal(attempt.length, config.count);
    assert.deepEqual(new Set(attempt.map((q) => q.text)), new Set(originals.keys()));
    attempt.forEach((q, index) => {
      assert.equal(q.id, index);
      assert.equal(q.options[q.correct], originals.get(q.text));
    });
  }
});

test("applies negative marking, unanswered questions and event penalties", () => {
  const result = core.grade(questions, { 0: 0, 1: 1, 2: 0, 3: null }, config, 2);
  assert.deepEqual([result.correct, result.wrong, result.unattempted], [2, 1, 2]);
  assert.deepEqual(
    [result.rawScore, result.score, result.percent, result.passed],
    [7, 5, 25, false],
  );
});

test("caps the minimum score at zero", () => {
  assert.equal(core.grade(questions, { 0: 1 }, config, 2).score, 0);
});

test("opens at the start time and closes at the end time", () => {
  const cfg = { ...config, opensAt: 100, closesAt: 200 };
  assert.throws(() => core.examWindow(cfg, 99), /not opened/);
  core.examWindow(cfg, 100);
  core.examWindow(cfg, 199);
  assert.throws(() => core.examWindow(cfg, 200), /closed/);
});

test("a timestamp of zero is a boundary, not an unset schedule", () => {
  assert.throws(() => core.examWindow({ closesAt: 0 }, 0), /closed/);
  assert.throws(() => core.examWindow({ opensAt: 0 }, -1), /not opened/);
  assert.throws(
    () => core.validateConfig({ ...config, opensAt: 0, closesAt: 0 }, 5),
    /Closing time/,
  );
  core.examWindow({ opensAt: null, closesAt: null }, 0);
});

// Only the timing policy runs here. There is no camera or inference in these tests.
const window = {};
runInNewContext(readFileSync(join(root, "public/face-presence.js"), "utf8"), { window });
const { PresenceState, FRESH_MS, GRACE_MS } = window.SecureExamFace;

test("presence requires two consecutive single-face samples", () => {
  const state = new PresenceState();
  state.observe(1, "ok", 0);
  assert.equal(state.snapshot(0).stable, false);
  state.observe(1, "ok", 10);
  assert.equal(state.snapshot(10).stable, true);
});

test("stale samples expire and require fresh confirmation", () => {
  const state = new PresenceState();
  state.observe(1, "ok", 0);
  state.observe(1, "ok", 1);
  assert.equal(state.snapshot(FRESH_MS + 2).faceMonitor, false);
  state.observe(1, "ok", FRESH_MS + 3);
  assert.equal(state.snapshot(FRESH_MS + 3).stable, false);
});

test("distinguishes a brief missed sample from a persistent absence", () => {
  const state = new PresenceState();
  state.observe(1, "ok", 0);
  state.observe(1, "ok", 1);
  state.observe(0, "no_face", 2);
  assert.equal(state.snapshot(3, true).violation, null);
  state.observe(0, "no_face", 2 + GRACE_MS);
  assert.equal(state.snapshot(2 + GRACE_MS, true).violation, "no_face");
});

test("validates nested exam settings and custom registration fields", () => {
  const cfg = core.validateConfig(
    {
      exam: config,
      security: { camera: false },
      fields: [{ label: "Email", type: "Email", required: true }],
    },
    5,
  );
  assert.equal(cfg.security.camera, false);
  assert.deepEqual(core.validateStudent({ email: " Student@Example.org " }, cfg), {
    email: "student@example.org",
  });
  assert.throws(() => core.validateStudent({}, cfg), /required/);
  assert.throws(
    () => core.validateConfig({ ...config, fields: [null] }, 5),
    /registration fields/,
  );
});

test("server checks consent and sample age before the exam", () => {
  const cfg = { ...config, security: { camera: true } };
  const checks = {
    consent: true,
    camera: true,
    faceMonitor: true,
    facePresent: true,
    faceCount: 1,
    cameraFrameAgeMs: 4000,
    visible: true,
    focused: true,
  };
  core.verifyChecks(checks, cfg);
  assert.throws(
    () => core.verifyChecks({ ...checks, cameraFrameAgeMs: 4001 }, cfg),
    /Face check incomplete/,
  );
  assert.throws(() => core.verifyChecks({ ...checks, consent: false }, cfg), /notice/);
});
