import React, { useState } from "react";
import {
  ArrowRight,
  UploadCloud,
  Star,
  Trash2,
  Pencil,
  BookOpen,
  CheckCircle,
} from "lucide-react";
import { useApp, api, date, percent } from "./common";
import { Art } from "./Public";
export function Upload() {
  let { run, refresh, d, go, busy } = useApp(),
    [file, F] = useState(),
    [subject, S] = useState(""),
    [progress, P] = useState(0);
  let pending = d && !d.concepts,
    stages = [
      "Uploaded",
      "Extracting content",
      "Identifying concepts",
      "Checking visual pages",
      "Building knowledge graph",
      "Preparing assessment index",
      "Ready",
    ];
  function start() {
    run(async () => {
      let form = new FormData();
      form.append("file", file);
      let x = await new Promise((resolve, reject) => {
        let r = new XMLHttpRequest();
        r.open(
          "POST",
          "/api/upload?subject=" + encodeURIComponent(subject || "General"),
        );
        r.setRequestHeader("X-Study", "1");
        r.upload.onprogress = (e) => P(Math.round((100 * e.loaded) / e.total));
        r.onerror = () => reject(Error("Upload interrupted"));
        r.onload = () =>
          r.status === 200
            ? resolve(JSON.parse(r.responseText))
            : reject(Error("Check file type and size."));
        r.send(form);
      });
      await refresh(x.id);
      go("overview");
    });
  }
  if (pending && !d.stage.startsWith("Error"))
    return (
      <article aria-live="polite">
        <h3>{d.title}</h3>
        {stages.map((a, i) => (
          <p
            className={i === stages.indexOf(d.stage) ? "focusline" : ""}
            key={a}
          >
            {i < stages.indexOf(d.stage) ? "✓ " : ""}
            {a}
          </p>
        ))}
      </article>
    );
  return (
    <article>
      {pending && <p role="alert">{d.stage}</p>}
      <div
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          F(e.dataTransfer.files[0]);
        }}
      >
        <UploadCloud size={48} />
        <h3>{file ? file.name : "Drop your study material here"}</h3>
        <p>PDF, PPTX, PNG or JPEG · up to 25 MB</p>
        <input
          aria-label="Choose material"
          type="file"
          accept=".pdf,.pptx,.png,.jpg,.jpeg"
          onChange={(e) => F(e.target.files[0])}
        />
        {file && <p>{Math.ceil(file.size / 1024)} KB</p>}
      </div>
      <label>
        Subject
        <input
          value={subject}
          onChange={(e) => S(e.target.value)}
          placeholder="e.g. Computer networks"
        />
      </label>
      {progress > 0 && <progress value={progress} max={100} />}
      <button disabled={!file || busy} className="primary" onClick={start}>
        Upload and analyse <ArrowRight />
      </button>
    </article>
  );
}
export function Home({ library }) {
  let { user, d, t, go, run, load, refresh } = useApp(),
    [q, Q] = useState(""),
    [list, L] = useState(false),
    [filter, F] = useState("All subjects");
  let docs = user.docs.filter(
    (x) =>
      x.title.toLowerCase().includes(q.toLowerCase()) &&
      (filter === "All subjects" ||
        filter === x.subject ||
        (filter === "Bookmarks" && x.star)),
  );
  function open(x, k) {
    run(async () => {
      await load(x.id);
      go(k);
    });
  }
  function edit(x, b) {
    run(async () => {
      await api("doc/" + x.id + "/" + (b ? "edit" : "delete"), b || {});
      await refresh(
        x.id === d?.id && !b
          ? user.docs.find((a) => a.id !== x.id)?.id || -1
          : d?.id,
      );
    });
  }
  return (
    <>
      {!library && (
        <section className="welcome">
          <div>
            <small>YOUR STUDY SPACE</small>
            <h2>Hello, {user.name.split(" ")[0]}!</h2>
            <p>
              {user.profile["Learning goal"] ||
                "What would you like to learn today?"}
            </p>
            {t ? (
              <>
                <h3>{t.title}</h3>
                <p>{t.next}</p>
                <button className="primary" onClick={() => go("study", t)}>
                  Continue learning <ArrowRight />
                </button>
              </>
            ) : (
              <p>1. Upload notes → 2. Take a quiz → 3. Get your study plan</p>
            )}
          </div>
          <Art />
        </section>
      )}
      {!user.docs.length ? (
        <Upload />
      ) : (
        <>
          <div className="row spread">
            <h3>{library ? "Bookshelf" : "Recent material"}</h3>
            <button className="primary" onClick={() => go("upload")}>
              Upload material
            </button>
          </div>
          {library && (
            <div className="row">
              <input
                aria-label="Search library"
                placeholder="Search library"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              <select
                aria-label="Filter subjects"
                value={filter}
                onChange={(e) => F(e.target.value)}
              >
                {[
                  "All subjects",
                  "Bookmarks",
                  ...new Set(user.docs.map((a) => a.subject)),
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <button onClick={() => L(!list)}>
                {list ? "Grid" : "List"} view
              </button>
            </div>
          )}
          <div className={list ? "" : "gridbooks"}>
            {docs.map((x) => (
              <article
                key={x.id}
                className={list || docs.length === 1 ? "row" : ""}
              >
                {x.stage === "Ready" && (
                  <div className="cover">
                    <img
                      alt=""
                      onError={(e) => (e.target.hidden = true)}
                      src={"/api/doc/" + x.id + "/file/1"}
                    />
                  </div>
                )}
                <div>
                  <small>
                    {x.subject} · {date(x.at)}
                  </small>
                  <h3>{x.title}</h3>
                  <p>{x.stage}</p>
                  <div className="row">
                    <button onClick={() => open(x, "overview")}>
                      Overview
                    </button>
                    {x.stage === "Ready" && (
                      <>
                        <button onClick={() => open(x, "study")}>Study</button>
                        <button onClick={() => open(x, "quiz")}>Quiz</button>
                      </>
                    )}
                    <button
                      aria-label="Bookmark"
                      onClick={() => edit(x, { star: !x.star })}
                    >
                      <Star fill={x.star ? "gold" : "none"} />
                    </button>
                    <button
                      aria-label="Rename"
                      onClick={() => {
                        let title = prompt("New title", x.title);
                        if (title) edit(x, { title });
                      }}
                    >
                      <Pencil />
                    </button>
                    <button
                      aria-label="Delete"
                      onClick={() =>
                        confirm("Delete " + x.title + " and its history?") &&
                        edit(x)
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {!docs.length && <p>No matching materials.</p>}
        </>
      )}
      {d?.saved?.length > 0 && (
        <article>
          <h3>Saved in {d.title}</h3>
          {d.saved.map((a) => (
            <button
              key={a.id}
              onClick={() =>
                go(
                  a.info.message ? "tutor" : a.info.video ? "videos" : "study",
                  d.concepts.find((c) => c.id === a.topic),
                )
              }
            >
              {a.info.message
                ? "Explanation"
                : a.info.video
                  ? "Video"
                  : "Page " + a.info.page}{" "}
              · {d.concepts.find((c) => c.id === a.topic)?.title}
            </button>
          ))}
        </article>
      )}
      {!library && t && (
        <article>
          <h3>Today’s study plan · {d.title}</h3>
          <Plan />
          {d.results.length > 0 && (
            <button onClick={() => go("progress")}>
              Last score · {d.results.at(-1).info.score}% →
            </button>
          )}
        </article>
      )}
    </>
  );
}
export function Plan() {
  let { d, go } = useApp();
  return d.concepts
    .map((a) => ({
      ...a,
      m: d.mastery.find((x) => x.topic === a.id)?.info,
      r: d.revision.find((x) => x.topic === a.id)?.info,
    }))
    .sort(
      (a, b) =>
        (a.r?.due || Infinity) - (b.r?.due || Infinity) ||
        (a.m?.p || 0) - (b.m?.p || 0),
    )
    .map((a) => (
      <div key={a.id} className="line">
        <button onClick={() => go("study", a)}>
          <BookOpen />
          {a.title}
        </button>{" "}
        {a.m ? percent(a.m.p) + " mastery · Review " + date(a.r.due) : "New"}
        <p>{a.next}</p>
      </div>
    ));
}
export function Overview() {
  let { d, go, user, run, act, busy } = useApp();
  return (
    <>
      <section className="welcome">
        <div>
          <small>{d.subject}</small>
          <h2>{d.title}</h2>
          <p>
            {d.pages.length} pages · {d.concepts.length} topics ·{" "}
            {d.diagrams.length} confirmed diagrams · ~
            {Math.ceil(
              d.pages.reduce((n, p) => n + p.body.split(/\s+/).length, 0) / 200,
            )}{" "}
            min
          </p>
          <div className="row">
            <button className="primary" onClick={() => go("quiz")}>
              {user.ai ? "Start diagnostic" : "Keyword practice"}
            </button>
            <button onClick={() => go("study")}>Start learning</button>
          </div>
        </div>
        {d.pages[0].visual && (
          <img
            width="150"
            alt="First page"
            src={"/api/doc/" + d.id + "/file/1"}
          />
        )}
      </section>
      {d.needs_index && (
        <article className="yellow">
          <h3>Enable Gemini search for this document</h3>
          <p>Keyword search is available. Indexing sends the extracted text to Gemini and keeps your learning history.</p>
          <button disabled={busy} onClick={() => run(() => act("reindex"))}>
            Index with Gemini
          </button>
        </article>
      )}
      {!user.ai && (
        <p>
          Text extraction only. Add a Gemini key for semantic analysis, vision
          and AI lessons.
        </p>
      )}
      <article>
        <h3>Chapters and topics</h3>
        {d.chapters.map((c) => (
          <details open key={c.id}>
            <summary>{c.title}</summary>
            {d.concepts
              .filter((a) => a.chapter === c.id)
              .map((a) => (
                <button key={a.id} onClick={() => go("study", a)}>
                  p. {a.page} · {a.title}
                </button>
              ))}
          </details>
        ))}
        <h3>Key terms</h3>
        {d.terms.map((a) => (
          <button key={a.id} onClick={() => go("glossary")}>
            {a.word}
          </button>
        ))}
      </article>
    </>
  );
}
