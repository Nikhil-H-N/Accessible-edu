import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CirclePlay,
  BookOpen,
  Languages,
  Eye,
  EyeOff,
  GraduationCap,
  Accessibility,
} from "lucide-react";
import { useApp, api, Read, modes } from "./common";
export function Logo() {
  return (
    <Link className="logo" to="/">
      <span>
        <BookOpen strokeWidth={2.6} />
      </span>
      VidyaBridge AI
    </Link>
  );
}
export function PublicNav() {
  let { access } = useApp();
  return (
    <header className="wrap">
      <Logo />
      <nav>
        <a href="/#demo">How it works</a>
        <a href="/#practice">Exam practice</a>
      </nav>
      <div className="row">
        <button
          className="plain"
          aria-label="Accessibility settings"
          onClick={access}
        >
          <Accessibility /> <span>Accessibility</span>
        </button>
        <Link to="/signin">Sign in</Link>
        <Link className="btn" to="/signup">
          Get started <ArrowRight />
        </Link>
      </div>
    </header>
  );
}
export function Art() {
  return (
    <div className="hero-card" aria-label="Example bilingual lesson preview">
      <div className="hero-card-top">
        <span>
          <BookOpen /> Example lesson
        </span>
        <b>Computer Networks</b>
      </div>
      <div className="hero-card-body">
        <div className="hero-card-icon">
          <Languages />
        </div>
        <h3>What is a router?</h3>
        <p lang="kn">
          <strong>Router</strong> ಒಂದು ಜಾಲದಿಂದ ಇನ್ನೊಂದು ಜಾಲಕ್ಕೆ ಡೇಟಾ
          ಪ್ಯಾಕೆಟ್‌ಗಳನ್ನು ಕಳುಹಿಸುತ್ತದೆ.
        </p>
        <div className="hero-card-divider" />
        <small>ENGLISH DEFINITION</small>
        <p>
          A <strong>router</strong> forwards data packets between computer
          networks.
        </p>
      </div>
    </div>
  );
}
export function Landing() {
  let [i, set] = useState(0),
    [j, choose] = useState(0);
  let copy = [
    "Plants use sunlight to turn water and carbon dioxide into food. This process is called Photosynthesis. It also releases oxygen.",
    "Photosynthesis converts light energy into chemical energy stored in glucose, releasing oxygen as a by-product.",
    "ಸಸ್ಯಗಳು ಸೂರ್ಯನ ಬೆಳಕನ್ನು ಬಳಸಿ ನೀರು ಮತ್ತು ಇಂಗಾಲದ ಡೈಆಕ್ಸೈಡ್‌ನಿಂದ ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ. ಈ ಪ್ರಕ್ರಿಯೆಯನ್ನು Photosynthesis ಎನ್ನುತ್ತಾರೆ. ಇದರಲ್ಲಿ ಆಮ್ಲಜನಕವೂ ಬಿಡುಗಡೆಯಾಗುತ್ತದೆ.",
  ];
  return (
    <>
      <section className="hero wrap">
        <div>
          <div className="eyebrow">
            <GraduationCap /> PERSONALISED LEARNING
          </div>
          <h1>
            Your textbooks,
            <br />
            <em>made simple.</em>
          </h1>
          <p>
            Turn your study material into clear explanations, personal quizzes
            and exam practice. Learn in simple English or Kannada, at your own
            pace.
          </p>
          <div className="row">
            <Link className="btn" to="/signup">
              Get started free <ArrowRight />
            </Link>
            <a className="secondary" href="#demo">
              <CirclePlay />
              See how it works
            </a>
          </div>
        </div>
        <Art />
      </section>
      <section className="blueband" id="demo">
        <div className="wrap">
          <center>
            <small>TRY IT YOURSELF</small>
            <h2>One concept, three ways to learn</h2>
          </center>
          <div className="pair">
            <article>
              <b>
                <BookOpen /> From the textbook
              </b>
              <p>
                Photosynthesis is the biochemical process by which
                photoautotrophs utilise radiant energy to synthesise
                carbohydrates from carbon dioxide and water, liberating oxygen.
              </p>
            </article>
            <article>
              <b>
                <Languages /> Your explanation
              </b>
              <div className="row">
                {modes.map((m, k) => (
                  <button
                    className={i === k ? "active" : ""}
                    key={m}
                    onClick={() => set(k)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p aria-live="polite" lang={i === 2 ? "kn" : "en"}>
                {copy[i]}
              </p>
              <Read text={copy[i]} />
            </article>
          </div>
        </div>
      </section>
      <section id="practice" className="wrap section">
        <h2>From understanding to exam day</h2>
        <div className="row">
          {["Find a learning gap", "Improve an answer", "Listen and learn"].map(
            (v, k) => (
              <button
                className={j === k ? "active" : ""}
                key={v}
                onClick={() => choose(k)}
              >
                {v}
              </button>
            ),
          )}
        </div>
        <article>
          {j === 0 ? (
            <>
              <b>Example learning path</b>
              <p>
                Repeated errors with photosynthesis? Check how leaves take in
                carbon dioxide first.
              </p>
              Gas exchange → Photosynthesis → Practice question
            </>
          ) : j === 1 ? (
            <>
              <b>First draft</b>
              <p>Plants use light to make food.</p>
              <b>Exam answer</b>
              <p>{copy[1]}</p>
            </>
          ) : (
            <>
              <p>
                Use the accessibility menu to change reading speed, contrast or
                type size.
              </p>
              <Read text={copy[0]} />
            </>
          )}
        </article>
      </section>
      <footer className="wrap">
        <Logo />
        <Link to="/signup">Start studying →</Link>
      </footer>
    </>
  );
}
export function Auth({ signup }) {
  let { run, refresh, nav, busy } = useApp(),
    [show, toggle] = useState(false);
  return (
    <div className="wrap split">
      <div className="poster">
        <Art />
        <h2>Learn at your own pace.</h2>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let data = Object.fromEntries(new FormData(e.target));
          run(async () => {
            await api("auth/" + (signup ? "signup" : "login"), data);
            let u = await refresh();
            nav(u.profile.done ? "/dashboard" : "/welcome");
          });
        }}
      >
        <small>STUDENT ACCOUNT</small>
        <h2>{signup ? "Create your account" : "Welcome back"}</h2>
        {signup && (
          <label>
            Full name
            <input required name="name" autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input required type="email" name="email" autoComplete="email" />
        </label>
        <label>
          Password
          <input
            required
            type={show ? "text" : "password"}
            name="password"
            minLength={8}
            placeholder="At least 8 characters"
          />
        </label>
        <button type="button" onClick={() => toggle(!show)}>
          {show ? <EyeOff /> : <Eye />}
          {show ? "Hide" : "Show"} password
        </button>
        <button disabled={busy} className="primary">
          {signup ? "Create account" : "Sign in"} <ArrowRight />
        </button>
        <Link to={signup ? "/signin" : "/signup"}>
          {signup ? "Already registered? Sign in" : "Create an account"}
        </Link>
      </form>
    </div>
  );
}
export function Controls() {
  let { prefs, change } = useApp();
  return (
    <div className="stack">
      {[
        ["size", "Text size", 14, 26, 1, 16],
        ["space", "Line spacing", 1.5, 2.5, 0.1, 1.65],
        ["speed", "Reading speed", 0.5, 2, 0.1, 1],
      ].map(([k, n, min, max, step, v]) => (
        <label key={k}>
          {n} · {prefs[k] || v}
          <input
            type="range"
            {...{ min, max, step }}
            value={prefs[k] || v}
            onChange={(e) => change({ ...prefs, [k]: e.target.value })}
          />
        </label>
      ))}
      <label>
        <input
          type="checkbox"
          checked={!!prefs.high}
          onChange={(e) => change({ ...prefs, high: e.target.checked })}
        />{" "}
        High contrast
      </label>
      <Read text="Your reading preferences apply across the workspace." />
    </div>
  );
}
export function Profile({ wizard = false }) {
  let { user, nav, prefs, refresh, run } = useApp(),
    [i, step] = useState(0),
    [p, set] = useState({ name: user.name, ...user.profile });
  let pages = [
    "Education",
    "Learning preferences",
    "Accessibility",
    "Your goals",
    "Your learning profile",
  ];
  let fields = [
    ["name", "Education level", "Degree or course", "Semester or year"],
    [
      "Previous medium",
      "English proficiency",
      "Explanation style",
      "Interaction",
    ],
    ["Vision (optional)"],
    ["Learning goal"],
  ];
  let options = {
    "Previous medium": ["Kannada", "English", "Other"],
    "English proficiency": ["Beginner", "Intermediate", "Advanced"],
    "Explanation style": ["Examples", "Step by step", "Visual"],
    Interaction: ["Text", "Audio"],
    "Vision (optional)": [
      "Prefer not to say",
      "No visual impairment",
      "Low vision",
      "Blind",
    ],
  };
  return (
    <div className="split">
      <div className="poster">
        <Art />
        {wizard && <progress max="5" value={i + 1} />}
      </div>
      <div className="stack">
        {wizard && <small>STEP {i + 1} OF 5</small>}
        <h2>{wizard ? pages[i] : "Personal details"}</h2>
        {(wizard ? fields[i] || [] : fields.flat()).map((k) => (
          <label key={k}>
            {k === "name" ? "Name" : k}
            {options[k] ? (
              <select
                value={p[k] || ""}
                onChange={(e) => set({ ...p, [k]: e.target.value })}
              >
                <option value="">Choose or skip</option>
                {options[k].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input
                value={p[k] || ""}
                onChange={(e) => set({ ...p, [k]: e.target.value })}
              />
            )}
          </label>
        ))}
        {wizard && i === 2 && <Controls />}
        {i === 4 &&
          Object.entries(p)
            .filter(([k]) => k !== "done")
            .map(([k, v]) => (
              <p key={k}>
                {k === "name" ? "Name" : k} ·{" "}
                <span style={k === "name" ? { textTransform: "capitalize" } : undefined}>
                  {v}
                </span>
              </p>
            ))}
        <div className="row">
          {i > 0 && <button onClick={() => step(i - 1)}>Back</button>}
          {wizard && i < 4 ? (
            <button className="primary" onClick={() => step(i + 1)}>
              Continue <ArrowRight />
            </button>
          ) : (
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  await api("profile", {
                    profile: { ...p, done: true },
                    name: p.name,
                    access: prefs,
                  });
                  await refresh();
                  nav("/dashboard");
                })
              }
            >
              Save and continue
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
