import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  LayoutDashboard,
  Library,
  CloudUpload,
  BookOpen,
  MessagesSquare,
  Workflow,
  Languages,
  Video,
  ListChecks,
  PenLine,
  History,
  ChartNoAxesCombined,
  User,
  Accessibility,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { motion, MotionConfig } from "framer-motion";
import { Context, api, MicButton, speak, MaterialSelect } from "./common";
import { Logo, Landing, PublicNav, Auth, Profile, Controls } from "./Public";
import { Home, Upload, Overview } from "./Library";
import { Study, Glossary, Visual, Videos } from "./Study";
import { Assessment, Coach, Revision } from "./Practice";
import { Progress } from "./Progress";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/newsreader";
import "@fontsource/noto-sans-kannada";
import "./styles.css";
import "./study.css";
import "./progress.css";
import "./account.css";
let links = [
  ["dashboard", "Dashboard", LayoutDashboard, "Workspace"],
  ["library", "My library", Library],
  ["upload", "Upload material", CloudUpload],
  ["study", "Study space", BookOpen, "Learn"],
  ["tutor", "AI tutor", MessagesSquare],
  ["diagram", "Diagram explorer", Workflow],
  ["glossary", "Technical glossary", Languages],
  ["videos", "Video learning", Video],
  ["quiz", "Assessments", ListChecks, "Practice"],
  ["coach", "Exam coach", PenLine],
  ["revision", "Revision", History],
  ["progress", "Progress and analytics", ChartNoAxesCombined, "Insights"],
  ["profile", "Profile", User, "Account"],
  ["accessibility", "Accessibility", Accessibility],
  ["settings", "Settings", Settings],
];
function App() {
  let nav = useNavigate(),
    loc = useLocation(),
    page = loc.pathname.slice(1),
    [user, U] = useState(undefined),
    [d, D] = useState(null),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [open, O] = useState(innerWidth > 900),
    [prefs, P] = useState(JSON.parse(localStorage.prefs || "{}")),
    modal = useRef(),
    [tid, T] = useState(),
    [tutorMessage, setTutorMessage] = useState(null),
    [mode, M] = useState("Simple English"),
    [clearModal, setClearModal] = useState(false);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 900px)");
    const collapse = () => {
      if (narrow.matches) O(false);
    };
    narrow.addEventListener("change", collapse);
    return () => narrow.removeEventListener("change", collapse);
  }, []);
  useEffect(() => {
    if (!clearModal) return;
    let onKey = (e) => e.key === "Escape" && setClearModal(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clearModal]);
  let t =
    d?.concepts?.find((a) => a.id === tid) ||
    d?.concepts?.find((a) => a.id === d.current) ||
    d?.concepts?.[0];
  async function run(fn) {
    B(true);
    E("");
    try {
      return await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function load(id) {
    let x = id > 0 ? await api("doc/" + id) : null;
    D(x);
    return x;
  }
  async function refresh(id) {
    let u = await api("me");
    let targetId =
      id || u.docs.find((a) => a.id === d?.id)?.id || u.docs[0]?.id;
    try {
      await load(targetId);
    } catch {
      D(null);
    }
    U(u);
    return u;
  }
  useEffect(() => {
    refresh()
      .then((u) => {
        if (u.access.size || Object.keys(u.access).length) P(u.access);
      })
      .catch(() => U(null));
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = (prefs.size || 16) + "px";
    document.body.style.lineHeight = prefs.space || 1.65;
    document.body.className = prefs.high ? "high" : "";
    document.body.dataset.speed = prefs.speed || 1;
    localStorage.prefs = JSON.stringify(prefs);
  }, [prefs]);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (page !== "study" && page !== "tutor") setTutorMessage(null);
    if (innerWidth <= 900) O(false);
    E("");
    if (loc.hash)
      setTimeout(() => document.querySelector(loc.hash)?.scrollIntoView(), 80);
  }, [loc]);
  useEffect(() => {
    if (d && !d.concepts && !d.stage.startsWith("Error")) {
      let id = setTimeout(() => refresh(d.id).catch((e) => E(e.message)), 1200);
      return () => clearTimeout(id);
    }
  }, [d]);
  let act = async (action, b = {}, reload = true) => {
    let x = await api("doc/" + d.id + "/" + action, {
      topic: t?.id,
      mode,
      ...b,
    });
    if (reload) await load(d.id);
    if (["teach", "gap", "revision"].includes(action)) setTutorMessage(x.id);
    return x;
  };
  function go(path, a) {
    if (a) {
      T(a.id);
      run(() => act("visit", { topic: a.id }));
    }
    // The sidebar opens the source chooser. Topic links open the reader directly.
    if (path === "study") return nav("/study?read=1");
    nav("/" + path + (a && path === "quiz" ? "?topic=1" : ""));
  }
  const paragraph = useRef(0);
  useEffect(() => {
    paragraph.current = 0;
  }, [t?.id]);
  function voice(text) {
    let cmd = text.toLowerCase().replace(/[.?!]/g, "").trim(),
      target = links.find(
        ([k, n]) => cmd === "open " + n.toLowerCase() || cmd === "open " + k,
      );
    if (target) return go(target[0]);
    if (cmd === "open study workspace") return go("study");
    if (cmd === "upload document") return go("upload");
    if (cmd === "pause reading") return speechSynthesis.pause();
    if (cmd === "resume reading") return speechSynthesis.resume();
    if (!t) return speak(document.querySelector("main").innerText);
    let body = d.pages.find((p) => p.num === t.page).body;
    if (cmd === "read this chapter") return speak(body);
    if (cmd === "read next paragraph") {
      let parts = body.split(/\n+/);
      return speak(parts[paragraph.current++ % parts.length]);
    }
    if (cmd === "read my score")
      return speak(
        d.results.length
          ? "Latest score " + d.results.at(-1).info.score + " percent"
          : "No score yet",
      );
    if (cmd === "repeat explanation")
      return speak(
        d.messages.filter((x) => x.topic === t.id).at(-1)?.info.explanation ||
          "No explanation yet",
      );
    if (cmd === "explain diagram" || cmd === "explain this concept") {
      go("tutor");
      return run(() =>
        act("teach", { question: cmd, visual: cmd.includes("diagram") }),
      );
    }
    if (cmd === "explain in kannada") {
      M("Kannada");
      go("tutor");
      return run(() =>
        act("teach", { mode: "Kannada", question: "Explain this concept" }),
      );
    }
    let name =
      {
        "start quiz": "start assessment",
        "select option one": "A.",
        "repeat explanation": "read aloud",
        "explain diagram": "analyse diagram",
      }[cmd] || cmd;
    let btn = [...document.querySelectorAll("main button")].find((b) =>
      b.innerText.toLowerCase().startsWith(name.toLowerCase()),
    );
    if (btn) btn.click();
    else speak(document.querySelector("main").innerText);
  }
  let access = () => modal.current.showModal(),
    ctx = {
      user,
      d,
      t,
      go,
      run,
      act,
      tutorMessage,
      setTutorMessage,
      nav,
      refresh,
      load,
      busy,
      access,
      prefs,
      change: P,
      mode,
      M,
      notify: E,
    };
  let logout = () =>
    run(async () => {
      await api("logout", {});
      U(null);
      D(null);
      T(null);
      M("Simple English");
      nav("/");
    });
  let title = links.find((a) => a[0] === page)?.[1] || "Material overview";
  let views = {
    gaps: <Navigate replace to="/progress" />,
    dashboard: <Home />,
    library: <Home library />,
    upload: <Upload />,
    profile: <Profile />,
    accessibility: (
      <article>
        <Controls />
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              await api("profile", { access: prefs });
              go("dashboard");
            })
          }
        >
          Save preferences
        </button>
      </article>
    ),
    settings: (
      <article>
        <h2>Learning memory</h2>
        <p>{user?.email}</p>
        <p>
          Clear conversation history, results, vocabulary and activity for the
          selected material. Personal chat is separate. Use Clear chat in Study
          space to erase it across all materials.
        </p>
        <div className="row">
          {d && (
            <button onClick={() => setClearModal(true)}>
              Clear learning history
            </button>
          )}
          <button onClick={logout}>Sign out</button>
        </div>
      </article>
    ),
  };
  let tools = {
    overview: <Overview />,
    study: <Study />,
    tutor: <Study tutor />,
    diagram: <Visual key={t?.id} />,
    glossary: <Glossary />,
    videos: <Videos key={t?.id} />,
    quiz: <Assessment />,
    coach: <Coach key={t?.id} />,
    revision: <Revision />,
    progress: <Progress />,
  };
  return (
    <Context.Provider value={ctx}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      {user === undefined ? (
        <p>Opening workspace…</p>
      ) : !user ? (
        <>
          {!page && <PublicNav />}
          <main id="main">
            {!page ? (
              <Landing />
            ) : (
              <Auth key={page} signup={page === "signup"} />
            )}
          </main>
        </>
      ) : !user.profile.done ? (
        <main id="main" className="wrap">
          <header>
            <Logo />
            <button onClick={access}>Accessibility</button>
          </header>
          <Profile wizard />
        </main>
      ) : (
        <div className={"shell " + (open ? "shown" : "")}>
          {open && (
            <aside>
              <div className="row">
                <Logo />
                <button aria-label="Close sidebar" onClick={() => O(false)}>
                  <X />
                </button>
              </div>
              {links.map(([k, n, I, g]) => (
                <React.Fragment key={k}>
                  {g && <small>{g}</small>}
                  <Link
                    aria-current={
                      (page || "dashboard") === k ? "page" : undefined
                    }
                    to={"/" + k}
                  >
                    <I />
                    {n}
                  </Link>
                </React.Fragment>
              ))}
              <button onClick={logout}>
                <LogOut />
                Sign out
              </button>
            </aside>
          )}
          <div className="body">
            <header>
              <button aria-label="Toggle navigation" onClick={() => O(!open)}>
                <Menu />
              </button>
              <strong>{page ? title : "Dashboard"}</strong>
              <div className="row">
                <MicButton title="Voice commands" set={voice} />
                <button aria-label="Accessibility settings" onClick={access}>
                  <Accessibility />
                </button>
                <Link className="avatar" to="/profile">
                  {user.name[0]}
                </Link>
              </div>
            </header>
            <motion.main
              key={page + "-" + (d?.id || 0)}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              id="main"
              className="workspace"
            >
              {page && page !== "dashboard" && !tools[page] && <h2>{title}</h2>}
              {page === "settings" && d && (
                <div className="toolbar-card">
                  <div className="toolbar-fields">
                    <MaterialSelect />
                  </div>
                </div>
              )}
              {views[page] ||
                (tools[page] ? (
                  page === "study" && (!t || !loc.search) ? (
                    <div className="study-upload">
                      <Upload study />
                    </div>
                  ) : user.docs.length > 0 && !d ? (
                    <article aria-busy="true">Loading study material…</article>
                  ) : t ? (
                    tools[page]
                  ) : (
                    <Upload />
                  )
                ) : (
                  <Home />
                ))}
            </motion.main>
          </div>
        </div>
      )}
      <dialog ref={modal}>
        <button onClick={() => modal.current.close()}>
          <X />
          Close
        </button>
        <h2>Accessibility</h2>
        <Controls />
        <button onClick={() => speechSynthesis.cancel()}>Stop reading</button>
      </dialog>
      {clearModal && d && (
        <div className="modal-backdrop" onClick={() => setClearModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-history-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="clear-history-title">Clear learning history?</h3>
            <p>Clear history for "{d.title}"? This action cannot be undone.</p>
            <div className="modal-actions">
              <button autoFocus onClick={() => setClearModal(false)}>
                Cancel
              </button>
              <button
                className="danger"
                onClick={() => {
                  setClearModal(false);
                  run(() => act("clear"));
                }}
              >
                Clear history
              </button>
            </div>
          </div>
        </div>
      )}
      {(busy ||
        (d && d.stage && d.stage !== "Ready" && !d.stage.startsWith("Error")) ||
        error) && (
        <div className="toast" role="alert">
          {error || "Working…"}
          {error && (
            <button aria-label="Dismiss" onClick={() => E("")}>
              <X />
            </button>
          )}
        </div>
      )}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </BrowserRouter>,
);
