export const MAX_QUESTIONS = 1000;
export const MAX_PAPER_BYTES = 8 * 1024 * 1024;
export type Question = {
  id: number;
  text: string;
  options: string[];
  correct: number;
  explanation: string;
  category: string;
  code?: string;
  difficulty?: string;
};
export type Config = {
  examId?: string;
  opensAt?: number | null;
  closesAt?: number | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  name: string;
  description: string;
  duration: number;
  count: number;
  marks: number;
  negative: number;
  pass: number;
  result: string;
  mobileAllowed?: boolean;
  security: Record<string, boolean>;
  limit: number;
  limitAction: string;
  penaltyPerEvent: number;
  fields: Array<{
    id: string;
    label: string;
    type: string;
    required: boolean;
    unique: boolean;
  }>;
  preset: string;
};
export const DEFAULT_CONFIG: Config = {
  name: "CSE Placement Test",
  description: "Aptitude and programming assessment.",
  duration: 60,
  count: 50,
  marks: 2,
  negative: 1 / 3,
  pass: 40,
  result: "After Submit",
  mobileAllowed: false,
  security: {
    fullscreen: true,
    visibility: true,
    focus: true,
    resize: true,
    camera: true,
    microphone: false,
    screenShare: true,
    displays: false,
    escapeCapture: true,
  },
  limit: 3,
  limitAction: "Block exam",
  penaltyPerEvent: 0,
  preset: "Strict",
  fields: [
    { id: "f0", label: "Full Name", type: "Text", required: true, unique: false },
    { id: "f1", label: "Roll Number", type: "Text", required: true, unique: true },
    { id: "f9", label: "Email", type: "Email", required: true, unique: true },
  ],
};
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function requireThat(v: unknown, message: string, status = 400): asserts v {
  if (!v) throw new ApiError(status, message);
}

export function numberIn(value: unknown, min: number, max: number, label: string) {
  const n = Number(value);
  requireThat(
    Number.isFinite(n) && n >= min && n <= max,
    `${label} must be between ${min} and ${max}.`,
  );
  return n;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateConfig(body: unknown, questionCount: number): Config {
  requireThat(isRecord(body), "Invalid exam configuration.");
  const base = isRecord(body.exam) ? body.exam : body,
    name = String(base.name || "").trim();
  requireThat(name.length > 0 && name.length <= 120, "Exam name is required.");
  const security = { ...DEFAULT_CONFIG.security };
  if (isRecord(body.security)) {
    for (const key of Object.keys(security)) {
      if (body.security[key] !== undefined) security[key] = Boolean(body.security[key]);
    }
  }
  const limitAction =
    typeof body.limitAction === "string" &&
    ["Warn only", "Pause for review", "Block exam"].includes(body.limitAction)
      ? body.limitAction
      : "Block exam";
  requireThat(
    body.fields === undefined ||
      (Array.isArray(body.fields) && body.fields.length <= 30 && body.fields.every(isRecord)),
    "Provide at most 30 valid registration fields.",
  );
  const fields: Config["fields"] = Array.isArray(body.fields)
    ? body.fields.slice(0, 30).map((f: Record<string, unknown>, i: number) => ({
        id: "f" + i,
        label: String(f.label || "")
          .trim()
          .slice(0, 60),
        type:
          typeof f.type === "string" && ["Text", "Email", "Number"].includes(f.type)
            ? f.type
            : "Text",
        required: !!f.required,
        unique: !!f.unique,
      }))
    : DEFAULT_CONFIG.fields;
  requireThat(
    fields.every((f) => f.label.length > 0),
    "Registration fields need labels.",
  );
  const fieldKeys = fields.map((f) => fieldKey(f.label));
  requireThat(
    fieldKeys.every((k: string) => /[a-z0-9]/.test(k)) &&
      new Set(fieldKeys).size === fieldKeys.length,
    "Registration labels must have distinct keys and include an English letter or number.",
  );
  const count = numberIn(base.count, 1, questionCount, "Question count");
  requireThat(Number.isInteger(count), "Question count must be an integer.");
  const opensAt = base.opensAt == null || base.opensAt === "" ? null : Number(base.opensAt),
    closesAt = base.closesAt == null || base.closesAt === "" ? null : Number(base.closesAt);
  requireThat(
    (opensAt === null || Number.isSafeInteger(opensAt)) &&
      (closesAt === null || Number.isSafeInteger(closesAt)),
    "Invalid exam schedule.",
  );
  requireThat(
    opensAt === null || closesAt === null || closesAt > opensAt,
    "Closing time must be after opening time.",
  );
  requireThat(
    base.result !== "After Exam" || closesAt !== null,
    "Set a closing time to release results after the exam.",
  );
  return {
    examId: typeof base.examId === "string" ? base.examId : undefined,
    opensAt,
    closesAt,
    shuffleQuestions: base.shuffleQuestions !== false,
    shuffleOptions: base.shuffleOptions !== false,
    name,
    description: String(base.description || "").slice(0, 2000),
    duration: numberIn(base.duration, 1, 240, "Duration"),
    count,
    marks: numberIn(base.marks, 0.25, 20, "Marks"),
    negative: numberIn(base.negative, 0, 20, "Negative marking"),
    pass: numberIn(base.pass, 0, 100, "Pass percentage"),
    result:
      typeof base.result === "string" &&
      ["After Submit", "After Exam", "Manual release"].includes(base.result)
        ? base.result
        : "After Submit",
    mobileAllowed: body.mobileAllowed === true,
    security,
    limit: Math.floor(numberIn(body.limit ?? 3, 1, 10, "Event limit")),
    limitAction,
    penaltyPerEvent: numberIn(body.penaltyPerEvent ?? 0, 0, 20, "Event penalty"),
    fields,
    preset: String(body.preset || "Custom").slice(0, 20),
  };
}

export function validateQuestions(value: unknown): Question[] {
  requireThat(
    Array.isArray(value) && value.length > 0 && value.length <= MAX_QUESTIONS,
    `Provide between 1 and ${MAX_QUESTIONS} questions.`,
  );
  requireThat(
    new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_PAPER_BYTES,
    "The reviewed paper exceeds 8 MB. Shorten passages or split the test.",
    413,
  );
  const seen = new Set<string>(),
    normalize = (v: string) => v.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  return value.map((q: unknown, i: number) => {
    const label = `Question ${i + 1}: `;
    requireThat(
      isRecord(q) &&
        typeof q.text === "string" &&
        q.text.trim().length > 0 &&
        q.text.length <= 3000,
      label + "text is missing or too long (maximum 3000 characters).",
    );
    requireThat(
      Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every(
          (v: unknown) => typeof v === "string" && v.trim().length > 0 && v.length <= 1000,
        ),
      label + "provide four non-empty options, at most 1000 characters each.",
    );
    requireThat(
      new Set(q.options.map(normalize)).size === 4,
      label + "answer options must be distinct.",
    );
    const key = normalize(q.text) + "|" + normalize(String(q.code || ""));
    requireThat(!seen.has(key), label + "duplicate question text.");
    seen.add(key);
    requireThat(
      typeof q.correct === "number" &&
        Number.isInteger(q.correct) &&
        q.correct >= 0 &&
        q.correct < 4,
      label + "invalid answer key.",
    );
    return {
      id: i,
      text: q.text.trim(),
      options: q.options.map((v: string) => v.trim()),
      correct: q.correct,
      explanation: String(q.explanation || "").slice(0, 3000),
      category: String(q.category || "General").slice(0, 80),
      code: String(q.code || "").slice(0, 5000),
      difficulty: String(q.difficulty || "Medium").slice(0, 20),
    };
  });
}

export function publicQuestions(qs: Question[]) {
  return qs.map(({ id, text, options, category, code, difficulty }) => ({
    id,
    text,
    options,
    category,
    code,
    difficulty,
  }));
}

export function fieldKey(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

export function validateStudent(value: unknown, cfg: Config) {
  requireThat(isRecord(value), "Candidate details are required.");
  const student: Record<string, string> = {};
  for (const f of cfg.fields) {
    const key = fieldKey(f.label),
      v = String(value[key] ?? "").trim();
    requireThat(v.length <= 150, `${f.label} is too long.`);
    if (f.required) requireThat(v.length > 0, `${f.label} is required.`);
    if (v && f.type === "Email")
      requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), `Enter a valid ${f.label}.`);
    if (v && f.type === "Number")
      requireThat(Number.isFinite(Number(v)), `${f.label} must be a number.`);
    if (v && key === "phone_number")
      requireThat(
        /^\+?[0-9 ()-]{7,22}$/.test(v) &&
          v.replace(/\D/g, "").length >= 7 &&
          v.replace(/\D/g, "").length <= 15,
        "Enter a valid phone number (7–15 digits).",
      );
    student[key] = key === "email" ? v.toLowerCase() : v;
  }
  return student;
}

export function verifyChecks(checks: unknown, config: Config) {
  requireThat(
    isRecord(checks) && checks.consent === true,
    "Accept the device and event-logging notice first.",
  );
  const s = { ...config.security };
  if (
    config.preset === "Browser guarded" &&
    config.mobileAllowed &&
    checks.deviceClass === "mobile"
  ) {
    s.screenShare = false;
    s.displays = false;
    s.fullscreen = checks.fullscreenSupported === true;
  }
  requireThat(
    config.mobileAllowed || checks.deviceClass !== "mobile",
    "This exam requires a desktop browser. Ask the administrator about the mobile classroom mode.",
    409,
  );
  for (const key of ["camera", "microphone", "fullscreen", "screenShare", "displays"])
    if (s[key]) requireThat(checks[key] === true, `Required check is incomplete: ${key}.`, 409);
  if (s.camera)
    requireThat(
      checks.faceMonitor === true &&
        checks.facePresent === true &&
        checks.faceCount === 1 &&
        typeof checks.cameraFrameAgeMs === "number" &&
        Number.isFinite(checks.cameraFrameAgeMs) &&
        checks.cameraFrameAgeMs >= 0 &&
        checks.cameraFrameAgeMs <= 4000,
      "Face check incomplete: keep one face visible in good lighting, then retry.",
      409,
    );
  if (s.screenShare)
    requireThat(
      checks.displaySurface === "monitor",
      "Select your entire screen, not a tab or window.",
      409,
    );
  if (s.displays)
    requireThat(
      checks.displayCount === 1,
      "Disconnect additional monitors before starting.",
      409,
    );
  requireThat(
    checks.visible === true && checks.focused === true,
    "Return to the exam tab before continuing.",
    409,
  );
  if (s.fullscreen)
    requireThat(
      checks.viewportFits === true,
      "The exam does not fill the selected display. Exit split view and try again.",
      409,
    );
}

export function grade(
  qs: Question[],
  answers: Record<string, number | null>,
  config: Config,
  penalty = 0,
) {
  let correct = 0,
    wrong = 0;
  qs.forEach((q, i) => {
    const a = answers[i];
    if (a !== undefined && a !== null) {
      if (a === q.correct) correct++;
      else wrong++;
    }
  });
  const total = qs.length * config.marks,
    raw = Math.max(0, correct * config.marks - wrong * config.negative),
    score = Math.round(Math.max(0, raw - penalty) * 100) / 100,
    percent = Math.round((score / total) * 10000) / 100;
  return {
    correct,
    wrong,
    unattempted: qs.length - correct - wrong,
    rawScore: Math.round(raw * 100) / 100,
    penalty,
    score,
    total,
    percent,
    passed: percent >= config.pass,
    serverGraded: true,
    sample: false,
  };
}
export const EVENT_TYPES = new Set([
  "TAB_HIDDEN",
  "WINDOW_BLUR",
  "FULLSCREEN_EXIT",
  "VIEWPORT_CHANGED",
  "CAMERA_STOPPED",
  "FACE_NOT_VISIBLE",
  "MULTIPLE_FACES",
  "CAMERA_OBSCURED",
  "FACE_CHECK_UNAVAILABLE",
  "MICROPHONE_STOPPED",
  "SCREEN_SHARE_STOPPED",
  "DISPLAY_CHANGED",
  "CONNECTION_LOST",
  "PAGE_LEFT",
  "SESSION_RECONNECTED",
  "ESCAPE_PRESSED",
]);
export function eventEnabled(type: string, c: Config) {
  if (type === "TAB_HIDDEN") return c.security.visibility;
  if (type === "WINDOW_BLUR") return c.security.focus;
  if (type === "ESCAPE_PRESSED") return c.security.fullscreen;
  if (type === "FULLSCREEN_EXIT") return c.security.fullscreen;
  if (type === "VIEWPORT_CHANGED") return c.security.resize;
  if (
    [
      "FACE_NOT_VISIBLE",
      "MULTIPLE_FACES",
      "CAMERA_OBSCURED",
      "FACE_CHECK_UNAVAILABLE",
    ].includes(type)
  )
    return c.security.camera;
  if (type === "CAMERA_STOPPED") return c.security.camera;
  if (type === "MICROPHONE_STOPPED") return c.security.microphone;
  if (type === "SCREEN_SHARE_STOPPED") return c.security.screenShare;
  if (type === "DISPLAY_CHANGED") return c.security.displays;
  return true;
}

export function examWindow(cfg: Config, now: number) {
  requireThat(cfg.opensAt == null || now >= cfg.opensAt, "This test has not opened yet.", 409);
  requireThat(
    cfg.closesAt == null || now < cfg.closesAt,
    "This test has closed. Contact the invigilator.",
    409,
  );
}

export function attemptPaper(qs: Question[], cfg: Config): Question[] {
  const shuffle = <T>(values: T[]) => {
    const a = [...values];
    for (let i = a.length - 1; i > 0; i--) {
      const n = new Uint32Array(1);
      crypto.getRandomValues(n);
      const j = n[0] % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  let paper = qs.slice(0, cfg.count).map((q) => ({ ...q, options: [...q.options] }));
  if (cfg.shuffleQuestions !== false) paper = shuffle(paper);
  return paper.map((q, i) => {
    if (
      cfg.shuffleOptions !== false &&
      !/\b(above|below|both\s+[a-d]|option[s]?\s+[a-d]|[a-d]\s*(?:and|or|&)\s*[a-d]|(?:only|either|neither)\s+[a-d])\b/i.test(
        q.text + " " + q.options.join(" "),
      )
    ) {
      const order = shuffle([0, 1, 2, 3]);
      return {
        ...q,
        id: i,
        options: order.map((n) => q.options[n]),
        correct: order.indexOf(q.correct),
      };
    }
    return { ...q, id: i };
  });
}
