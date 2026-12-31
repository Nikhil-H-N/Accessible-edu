import React, { useState, useEffect } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  useApp,
  api,
  Read,
  Source,
  Select,
  MaterialSelect,
  MicButton,
  date,
  modes,
  percent,
} from "./common";
import { Topics, Graph } from "./Study";
import { Plan } from "./Library";
function Timer({ minutes, done }) {
  let [s, S] = useState(minutes * 60);
  useEffect(() => {
    if (s === 0) {
      done();
      return;
    }
    let h = setTimeout(() => S(s - 1), 1000);
    return () => clearTimeout(h);
  }, [s]);
  return (
    <b>
      {Math.floor(s / 60)}m {s % 60}s left
    </b>
  );
}
export function Assessment() {
  let { d, user, t, go, run, act, mode, M, busy } = useApp(),
    [config, C] = useState({
      scope: location.search ? "Topic" : "Document",
      count: 3,
      difficulty: "Adaptive",
      minutes: 0,
      kind: "Concept",
    }),
    [quiz, Q] = useState(),
    [answers, A] = useState({}),
    [i, I] = useState(0),
    [flags, F] = useState({}),
    [confirming, CF] = useState(false),
    [result, R] = useState();
  function start(topic, kind, language) {
    run(async () => {
      let x = await act(
        "quiz",
        {
          ...config,
          mode,
          ...(kind
            ? {
                kind,
                mode: language,
                count: 1,
                reference: result.info.rows.find((a) => !a.ok).question,
              }
            : {}),
          ...(topic ? { topic, scope: "Topic" } : {}),
        },
        false,
      );
      Q(x);
      A({});
      I(0);
      F({});
      CF(false);
      R(null);
    });
  }
  function submit() {
    CF(false);
    run(async () => {
      let x = await act("submit", { id: quiz.id, answers });
      R(x);
      Q(null);
    });
  }
  if (result) {
    let { score, rows } = result.info,
      previous = d.results.filter((x) => x.id < result.id).at(-1),
      miss = rows.find((x) => !x.ok);
    return (
      <>
        <section className="welcome">
          <div>
            <small>YOUR RESULTS</small>
            <h2>
              {score}% · {rows.filter((x) => x.ok).length} of {rows.length}{" "}
              correct
            </h2>
            {previous && <p>Previous assessment · {previous.info.score}%</p>}
            <div className="row">
              <Read text={"Score " + score + " percent"} />
              <button onClick={() => R(null)}>New assessment</button>
            </div>
          </div>
          <div
            className="ring"
            style={{
              background: "conic-gradient(#2956d6 " + score + "%,white 0)",
            }}
          >
            <b>{score}%</b>
          </div>
        </section>
        {user.ai && miss && (
          <article className="yellow">
            <h3>What made this difficult?</h3>
            <p>
              Try the same idea in another form. One mistake alone does not
              establish a gap.
            </p>
            <div className="row">
              {[
                "Simpler equivalent",
                "Kannada",
                "Different example",
                "Prerequisite",
              ].map((k) => (
                <button
                  key={k}
                  onClick={() =>
                    start(
                      miss.topic,
                      k === "Kannada" ? "Equivalent" : k,
                      k === "Kannada" ? k : "Simple English",
                    )
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          </article>
        )}
        <div className="row">
          {miss && (
            <button onClick={() => start(miss.topic)}>
              Retry missed topic
            </button>
          )}
          <button
            className="primary"
            onClick={() =>
              go(
                "study",
                d.concepts.find((a) => a.id === (miss || rows[0]).topic),
              )
            }
          >
            Start learning path
          </button>
          <button onClick={() => go("gaps")}>Investigate gaps</button>
        </div>
        {rows.map((x, k) => (
          <article key={k}>
            <small>
              {x.ok ? "✓ Correct" : "Needs practice"} · {x.title}
            </small>
            <h3>{x.question}</h3>
            <p>Your answer · {x.options[x.choice] || "Skipped"}</p>
            <p>Correct · {x.options[x.correct]}</p>
            <p>{x.reason}</p>
            <Source n={x.page} /> · {percent(x.p)} estimated mastery
          </article>
        ))}
        <Plan />
      </>
    );
  }
  if (quiz) {
    let a = quiz.items[i],
      count = quiz.items.length;
    return (
      <article className="paper">
        <div className="row spread">
          <small>
            QUESTION {i + 1} OF {count}
          </small>
          {+config.minutes > 0 && (
            <Timer minutes={+config.minutes} done={submit} />
          )}
        </div>
        <progress value={Object.keys(answers).length} max={count} />
        <div className="row">
          {quiz.items.map((x, k) => (
            <button
              className={i === k ? "active" : ""}
              key={k}
              onClick={() => I(k)}
            >
              {k + 1}
              {flags[k] ? " ⚑" : answers[x.id] != null ? " ✓" : ""}
            </button>
          ))}
        </div>
        <h3>{a.question}</h3>
        <div className="row">
          <Read text={[a.question, ...a.options].join(". ")} />
          <Source n={a.page} />
        </div>
        {a.options.map((o, k) => (
          <button
            key={k}
            className={"option " + (answers[a.id] === k ? "active" : "")}
            aria-pressed={answers[a.id] === k}
            onClick={() => A({ ...answers, [a.id]: k })}
          >
            {"ABCD"[k]}. {o}
          </button>
        ))}
        <div className="row">
          <button disabled={!i} onClick={() => I(i - 1)}>
            Previous
          </button>
          <button onClick={() => F({ ...flags, [i]: !flags[i] })}>
            {flags[i] ? "Unmark" : "Mark for review"}
          </button>
          {i < count - 1 && (
            <button onClick={() => I(i + 1)}>Next question</button>
          )}
          {confirming ? (
            <>
              <span role="alert">
                {count - Object.keys(answers).length} unanswered — submit anyway?
              </span>
              <button disabled={busy} className="primary" onClick={submit}>
                Confirm submit
              </button>
              <button onClick={() => CF(false)}>Keep answering</button>
            </>
          ) : (
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                Object.keys(answers).length < count ? CF(true) : submit()
              }
            >
              Submit assessment
            </button>
          )}
        </div>
      </article>
    );
  }
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <Topics />
        </div>
      </div>
      <article className="paper">
        <small>{d.subject}</small>
        <h3>{user.ai ? "Diagnostic assessment" : "Keyword practice"}</h3>
        {!user.ai && (
          <p>
            Fill in missing words from the English source. AI diagnostics need a
            Gemini key.
          </p>
        )}
        <div className="pair">
        {[
          ["scope", "Coverage", ["Document", "Chapter", "Topic"]],
          ["count", "Questions", [1, 3, 5, 10]],
          ["minutes", "Minutes (0 for untimed)", [0, 5, 10, 20]],
          ...(user.ai
            ? [
                [
                  "difficulty",
                  "Difficulty",
                  ["Adaptive", "Easy", "Medium", "Hard"],
                ],
                [
                  "kind",
                  "Question type",
                  [
                    "Concept",
                    "Application",
                    "Simpler equivalent",
                    "Prerequisite",
                    "Different example",
                  ],
                ],
              ]
            : []),
        ].map(([k, label, options]) => (
          <Select
            key={k}
            {...{ label, options }}
            value={config[k]}
            set={(v) => C({ ...config, [k]: v })}
          />
        ))}
        {user.ai && (
          <Select label="Language" value={mode} set={M} options={modes} />
        )}
      </div>
      <button className="primary" disabled={busy} onClick={() => start()}>
        Start assessment
      </button>
      {d.results.map((r) => (
        <button key={r.id} onClick={() => R(r)}>
          {date(r.at)} · {r.info.score}%
        </button>
      ))}
    </article>
    </>
  );
}
export function Coach() {
  let { d, t, run, act, busy, mode, notify } = useApp(),
    [marks, B] = useState(5),
    [kind, K] = useState("Descriptive"),
    [a, A] = useState(""),
    [question, Q] = useState(),
    [res, R] = useState(),
    [minutes, N] = useState(0);
  let x = res?.info,
    prev = d.exams
      .filter((e) => e.info.prompt === question?.id && e.id < res?.id)
      .at(-1);
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <Topics />
          <Select label="Marks" value={marks} set={B} options={[2, 5, 10]} />
          <Select
            label="Question type"
            value={kind}
            set={K}
            options={["Descriptive", "Numerical", "Scenario"]}
          />
          <Select
            label="Practice minutes"
            value={minutes}
            set={N}
            options={[0, 5, 10, 20]}
          />
        </div>
        <div className="toolbar-actions">
          <button
            disabled={busy}
            className="primary"
            onClick={() =>
              run(async () => {
                Q(await act("prompt", { marks: +marks, kind }));
                A("");
                R(null);
              })
            }
          >
            Generate question
          </button>
        </div>
      </div>
      <article>
      {!question && (
        <section className="note">
          <h3>Write in your own words</h3>
          <p>
            Answer in English, Kannada or Kanglish. Upload handwriting or
            dictate a draft. Your conceptual score is separate from English
            expression.
          </p>
        </section>
      )}
      {question && (
        <>
          <h3>{question.info.question}</h3>
          {!x ? (
            <>
              {+minutes > 0 && (
                <Timer
                  key={question.id}
                  minutes={minutes}
                  done={() => notify("Time is up. Review and submit.")}
                />
              )}
              <textarea
                rows="10"
                aria-label="Your answer"
                value={a}
                onChange={(e) => A(e.target.value)}
              />
              <div className="row">
                {a.trim() ? a.trim().split(/\s+/).length : 0} words
                <MicButton set={A} kn={mode === "Kannada"} />
                <label>
                  Handwritten answer
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      let f = new FormData();
                      f.append("file", e.target.files[0]);
                      run(async () => A((await api("read", f)).text));
                    }}
                  />
                </label>
                <button
                  disabled={!a.trim() || busy}
                  onClick={() =>
                    run(async () =>
                      R(await act("grade", { prompt: question.id, answer: a })),
                    )
                  }
                >
                  Evaluate answer
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>
                Estimated {x.score}/{x.marks}
              </h2>
              {prev && (
                <p>
                  Change since last draft ·{" "}
                  {(x.score - prev.info.score).toFixed(2)} marks
                </p>
              )}
              {[
                "concept",
                "terminology",
                "completeness",
                "structure",
                "english",
                "relevance",
              ].map((k) => (
                <div key={k}>
                  {k} · {x[k] ?? "Unassessed"}
                  {x[k] != null && <progress value={x[k]} max="100" />}
                </div>
              ))}
              <div className="pair">
                <article>
                  <b>Your answer</b>
                  <p>{x.answer}</p>
                  {x.incorrect_phrases.map((v) => (
                    <mark key={v}>{v} </mark>
                  ))}
                </article>
                <article>
                  <b>Model answer</b>
                  <p>{x.model_answer}</p>
                </article>
              </div>
              <p>{x.strengths}</p>
              <p>Missing · {x.missing.join(", ")}</p>
              <p>{x.improvement}</p>
              <p>{x.outline}</p>
              {x.pages.map((n) => (
                <Source key={n} n={n} />
              ))}
              <button onClick={() => R(null)}>Rewrite answer</button>
            </>
          )}
        </>
      )}
    </article>
    </>
  );
}
export function Insights({ type }) {
  let { d, t, act, run, go } = useApp(),
    m = (a) => d.mastery.find((x) => x.topic === a.id)?.info,
    topic = (id) => d.concepts.find((a) => a.id === +id);
  let action = (role) =>
    run(async () => {
      await act(role, { question: t.next });
      go("tutor");
    });
  if (type === "gaps")
    return (
      <>
        <div className="toolbar-card">
          <div className="toolbar-fields">
            <MaterialSelect />
          </div>
        </div>
        <article>
          <h3>Concept dependencies</h3>
          <p>
            Mint · strong estimate　 Coral · needs review　 White · unassessed
          </p>
          <Graph
            nodes={d.concepts.map((a) => [
              a.id,
              a.title,
              !m(a) ? "white" : m(a).p > 0.75 ? "#bdebd6" : "#ffd6c7",
            ])}
            edges={d.prerequisites.map((e) => [
              e.src,
              e.dst,
              "requires study before",
            ])}
            select={(id) => go("study", topic(id))}
          />
          {!d.prerequisites.length && <p>No prerequisite links confirmed.</p>}
        </article>
        {d.gaps.length ? (
          d.gaps.map((g) => (
            <article key={g.id}>
              <h3>
                {topic(g.topic).title} · {g.info.kind}
              </h3>
              <p>
                {g.info.resolved
                  ? "Improved"
                  : g.info.confidence + " confidence"}{" "}
                · {g.info.evidence}
              </p>
              <button
                onClick={() =>
                  run(async () => {
                    await act("gap", {
                      topic: g.topic,
                      question: g.info.evidence,
                    });
                    go("tutor", topic(g.topic));
                  })
                }
              >
                Bridge lesson
              </button>
            </article>
          ))
        ) : (
          <p>Repeated checks provide evidence for a possible learning gap.</p>
        )}
        <button onClick={() => go("quiz")}>Check understanding</button>
      </>
    );
  if (type === "revision")
    return (
      <>
        <div className="toolbar-card">
          <div className="toolbar-fields">
            <MaterialSelect />
          </div>
        </div>
        <article>
          <h3>Recall queue</h3>
        {!d.revision.length && (
          <p>Take a quiz to schedule your first review.</p>
        )}
        {[...d.revision]
          .sort((a, b) => a.info.due - b.info.due)
          .map((x) => (
            <div className="line" key={x.id}>
              <small>
                {x.info.due < Date.now() / 1000 ? "DUE NOW" : date(x.info.due)}
              </small>
              <h3>{topic(x.topic).title}</h3>
              <p>{percent(m(topic(x.topic)).p)} estimated mastery</p>
              <button onClick={() => go("quiz", topic(x.topic))}>
                Recall check
              </button>
            </div>
          ))}
        <div className="row">
          <button onClick={() => go("quiz")}>Take assessment</button>
          <button onClick={() => go("glossary")}>Flashcards</button>
          <button onClick={() => action("revision")}>
            Ask for revision plan
          </button>
        </div>
      </article>
      </>
    );
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
        </div>
      </div>
      {!d.results.length ? (
        <article>
          <h3>Start tracking your learning</h3>
          <button onClick={() => go("quiz")}>Take an assessment</button>
        </article>
      ) : (
        <>
          <article>
            <h3>Assessment scores</h3>
            <section className="welcome">
              <div>
                <small>Latest attempt · {date(d.results.at(-1).at)}</small>
                <h2>{d.results.at(-1).info.score}%</h2>
                <p>{t.next}</p>
                <button onClick={() => go("quiz")}>Practise again</button>
              </div>
              <div>
                <h3>Activity by day</h3>
                {[...new Set(d.results.map((r) => date(r.at)))]
                  .slice(-7)
                  .map((day) => (
                    <div key={day}>
                      {day} ·{" "}
                      {d.results.filter((r) => date(r.at) === day).length}{" "}
                      assessments
                    </div>
                  ))}
              </div>
            </section>
            {d.results.length > 1 && (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart
                  data={d.results.map((r, i) => ({
                    attempt: i + 1,
                    score: r.info.score,
                  }))}
                >
                  <XAxis dataKey="attempt" />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Line dataKey="score" stroke="#3155d9" strokeWidth={3} />
                </LineChart>
              </ResponsiveContainer>
            )}
            <Read
              text={
                "Latest score " +
                d.results.at(-1).info.score +
                " percent. " +
                t.next
              }
            />
          </article>
          <article>
            <h3>Topic accuracy</h3>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart
                data={d.concepts.filter(m).map((a) => ({
                  title: a.title,
                  accuracy: Math.round(100 * (1 - m(a).wrong / m(a).n)),
                }))}
              >
                <XAxis dataKey="title" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar
                  isAnimationActive={false}
                  maxBarSize={80}
                  dataKey="accuracy"
                  fill="#284ed1"
                />
              </BarChart>
            </ResponsiveContainer>
            <p>
              {d.vocabulary.filter((v) => v.info.Mastered).length} terms
              understood · {d.gaps.filter((g) => g.info.resolved).length} gaps
              improved
            </p>
          </article>
        </>
      )}
      <Plan />
    </>
  );
}
