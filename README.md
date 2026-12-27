# SecureExam

SecureExam lets an instructor prepare a multiple-choice exam, assign it to candidates and review attempts. Candidates receive a timed paper. The server grades each attempt using its own question order and answer key.

**Stack** · TypeScript, Next.js 16, React 19, Vite, vinext, Cloudflare Workers, D1 and Drizzle ORM. TensorFlow.js runs a pretrained BlazeFace model locally in a browser worker.

## Follow one attempt

```mermaid
flowchart TD
    A[Instructor reviews questions and settings] --> B[Validate the paper and exam window]
    B --> C[Create a shuffled copy for the attempt]
    C --> D[Keep the key and explanations on the server]
    C --> E[Show the candidate questions and options]
    E --> F[Submit answers]
    D --> G[Grade the attempt on the server]
    F --> G
    G --> H[Apply the result release policy]
```

| Engineering decision | Behavior | Implementation |
| --- | --- | --- |
| Validate before the exam | Reject duplicate text and code combinations, repeated options and invalid keys. Limits are 1,000 questions and 8 MiB of serialized question data. | [Paper validation](server/exam-core.ts) |
| Keep answers aligned | Recalculate the answer index after shuffling options. Leave options in place when their wording depends on order. | [Attempt generation](server/exam-core.ts) |
| Grade consistently | Count correct, incorrect and unanswered items separately. Apply negative marks and event penalties with a minimum score of zero. | [API routes](server/api.ts) and [grading rules](server/exam-core.ts) |
| Persist the attempt | Store configuration, questions and candidate activity using D1 and Drizzle. | [Schema](db/schema.ts) and [migrations](drizzle/) |

For example, with five questions worth four marks each, two correct answers, one wrong answer worth −1 and two unanswered questions yield seven marks. An event penalty of two gives a final score of 5/20, or 25%.

## Face presence and review

The [Web Worker](public/face-worker.js) loads [local model assets](public/vendor/face/README.md). It evaluates frames off the UI thread and reports a face count and a reason. The [presence monitor](public/face-presence.js) requires two consecutive good observations to establish stability. Samples expire after four seconds. During an active attempt, a brief miss has an eight-second grace period.

These checks measure face presence. They do not establish identity, liveness or misconduct. Lighting and camera interruptions can affect the result. Review incidents in context. Use synthetic candidate details for a local demo.

## Run the tests first

Use Node.js 22.13 or newer and pnpm 11.25.0. Run from the repository root with development dependencies installed.

```bash
pnpm install --frozen-lockfile
pnpm test
```

The [17 tests](tests/run.cjs) compile the exam rules and exercise the browser timing policy with simulated observations. They require no live camera or D1 service.

- Check the 1,000-question boundary and rejection of the next question.
- Shuffle an example paper 100 times and check that each answer still maps to its question.
- Check negative marking, score limits, registration fields, consent, stale samples and exam opening and closing times.

The test count describes the local suite. Camera inference, simultaneous candidate capacity and deployed infrastructure require separate checks.

## Grading benchmark

A shuffled paper can display the right options and still grade the wrong one. The [benchmark in the test suite](tests/run.cjs) checks the link between the option a candidate sees and the mark the server awards. It uses the actual [TypeScript exam rules](server/exam-core.ts).

| Local correctness check | Observed result |
| --- | ---: |
| Distinct question orders | 100 |
| Arithmetic questions per paper | 1,000 |
| Answer positions matching the independently solved answer | 100,000 / 100,000 |
| Final grades matching the expected marks and pass decision | 100 / 100 |

After installing the dependencies above, run the benchmark on its own.

```bash
node --test --test-name-pattern="grading benchmark" tests/run.cjs
```

1. Generate one bank of 1,000 distinct addition problems with four options each. Shuffle questions and options for every attempt.
2. Solve each problem from the candidate view. Check the options, the server key and the absence of answers and explanations from that view.
3. Submit a different mix of right, wrong and blank responses per paper. Check the counts, the score with +4 for a correct answer and −1 for a wrong answer, the zero floor and the 50% pass threshold.

The test stops at the first mismatch. A passing run prints the checked totals. The recorded run used Node.js 24.24.0 and TypeScript 5.9.3. Shuffles vary on each run. These are sequential checks of the grading logic. They do not measure concurrent users, database performance or camera accuracy.

## Run the application

Run `pnpm dev` for development. For the local container workflow, install Docker and use the following commands.

```bash
docker build -t secureexam .
docker run --rm -p 127.0.0.1:8080:8080 -v secureexam-data:/data secureexam
```

The [entrypoint](scripts/blitz-entry.mjs) applies local D1 migrations and starts the Worker. The [proxy](scripts/blitz-proxy.mjs) exposes the application at [localhost:8080](http://localhost:8080). The named volume retains local data between runs.

For a manual check, create a short paper with different correct options, enable shuffling and compare the submitted grade with the worked example. Check the [admin route](app/admin/route.ts) and candidate screens separately. If the camera cannot start, check site permissions, available devices and lighting before retrying.
