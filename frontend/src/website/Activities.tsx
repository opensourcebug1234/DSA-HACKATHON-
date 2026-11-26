import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import {
  Database,
  Server,
  Users,
  FileText,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Trophy,
  Check,
  X,
  Gamepad2,
  MousePointer2,
  Zap,
} from "lucide-react";
import { api, type Item, type Metrics } from "../api";

export function PointerField({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  function track(event: PointerEvent<HTMLDivElement>) {
    if (
      event.pointerType === "touch" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty(
      "--mouse-x",
      `${event.clientX - rect.left}px`,
    );
    event.currentTarget.style.setProperty(
      "--mouse-y",
      `${event.clientY - rect.top}px`,
    );
    event.currentTarget.style.setProperty("--mouse-opacity", "1");
  }
  return (
    <div
      className={`pointer-field ${className}`}
      onPointerMove={track}
      onPointerLeave={(e) =>
        e.currentTarget.style.setProperty("--mouse-opacity", "0")
      }
    >
      <div className="mouse-tracker activity-pointer" aria-hidden="true">
        <i className="cursor-character" />
        <b className="cursor-pixel pixel-red" />
        <b className="cursor-pixel pixel-gold" />
        <b className="cursor-pixel pixel-blue" />
        <b className="cursor-pixel pixel-sage" />
        <span>PLAYER 1</span>
      </div>
      {children}
    </div>
  );
}

type Request = { key: string; student: string; building: string };
type CampusEvent = Request & {
  number: number;
  hit: boolean;
  latency: number;
  evicted: Item | null;
  reason: string | null;
  cached: boolean;
};
type Campus = {
  id: string;
  scenario: string;
  index: number;
  total: number;
  next: Request | null;
  items: Item[];
  metrics: Metrics;
  events: CampusEvent[];
  modeled_ms: number;
  saved_ms: number;
  average_ms: number;
};
type Feedback = {
  correct: boolean;
  chosen: string;
  expected: string;
  points: number;
  reason: string;
  candidates: Item[];
};
type Game = {
  id: string;
  round: number;
  total: number;
  score: number;
  correct: number;
  streak: number;
  complete: boolean;
  items: Item[];
  incoming: string;
  accesses: string[];
  feedback: Feedback | null;
};
function useActivity<T>() {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = useRef(false);
  async function send(path: string, body: unknown = {}) {
    if (gate.current) return null;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<T>("/activities" + path, body);
      setData(result);
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Activity failed");
      return null;
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  return { data, busy, error, send };
}
function ErrorMessage({ error }: { error: string }) {
  return error ? (
    <div className="activity-error" role="alert">
      {error} Retry the action, or start a new activity.
    </div>
  ) : null;
}

export function CampusSimulation() {
  const { data, busy, error, send } = useActivity<Campus>();
  const [scenario, setScenario] = useState("Exam week");
  const [capacity, setCapacity] = useState(3);
  const [running, setRunning] = useState(false);
  const [delay, setDelay] = useState(900);
  async function start() {
    setRunning(false);
    await send("/campus", { scenario, capacity, count: 36, seed: 42 });
  }
  async function step() {
    if (!data || busy || data.index === data.total) return;
    const result = await send(`/campus/${data.id}/step`, { index: data.index });
    if (!result) setRunning(false);
  }
  useEffect(() => {
    if (!running || busy) return;
    if (!data || data.index >= data.total) {
      setRunning(false);
      return;
    }
    const timer = setTimeout(step, delay);
    return () => clearTimeout(timer);
  }, [running, busy, data, delay]);
  const last = data?.events.at(-1);
  return (
    <section className="activity-section" id="campus-simulation">
      <div className="section-heading">
        <div>
          <span className="section-index">
            CAMPUS NETWORK / LIVE EXPERIMENT
          </span>
          <h2>
            A campus.
            <br />A cache. A rush of requests.
          </h2>
        </div>
        <p>
          Watch students request actual simulated file keys. Every hit, fetch,
          and eviction is computed by the Python engine.
        </p>
      </div>
      <PointerField className="activity-machine">
        <div className="activity-titlebar">
          <span>
            <Users size={17} /> CAMPUS_TRAFFIC.EXE
          </span>
          <span>
            {running
              ? "RUNNING"
              : data?.index === data?.total && data
                ? "COMPLETE"
                : "STANDBY"}
          </span>
        </div>
        <div className="activity-toolbar">
          <label>
            Campus scenario
            <select
              value={scenario}
              disabled={running || busy}
              onChange={(e) => setScenario(e.target.value)}
            >
              <option>Exam week</option>
              <option>Library rush</option>
              <option>Project deadline</option>
            </select>
          </label>
          <label>
            Cache slots
            <input
              aria-label="Campus cache slots"
              type="number"
              min="0"
              max="12"
              value={capacity}
              disabled={running || busy}
              onChange={(e) => setCapacity(Number(e.target.value))}
            />
          </label>
          <button
            className="arcade-button"
            onClick={start}
            disabled={
              busy ||
              running ||
              !Number.isInteger(capacity) ||
              capacity < 0 ||
              capacity > 12
            }
          >
            <RotateCcw size={16} />
            {data ? "New simulation" : "Prepare campus"}
          </button>
          <span className="activity-help">
            36 reproducible requests · seed 42
          </span>
        </div>
        <ErrorMessage error={error} />
        <div className="campus-board">
          <div className="campus-buildings">
            {["Library", "CS lab", "Hostel", "Lecture hall"].map(
              (building, i) => (
                <div
                  key={building}
                  className={`campus-building ${last?.building === building ? "active" : ""}`}
                >
                  <span className="pixel-building">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <strong>{building}</strong>
                  <small>{["Asha", "Ravi", "Maya", "Arjun"][i]}</small>
                  {last?.building === building && (
                    <span className="building-request">{last.key}</span>
                  )}
                </div>
              ),
            )}
          </div>
          <div
            className={`campus-route ${last?.hit ? "route-hit" : last ? "route-miss" : ""}`}
            key={`${data?.id}-${last?.number}`}
          >
            <span className="route-label">STUDENT REQUEST</span>
            <span className="travelling-packet">
              <FileText size={18} />
            </span>
            <span className="route-result">
              {last ? (last.hit ? "CACHE HIT" : "ORIGIN FETCH") : "WAITING"}
            </span>
          </div>
          <div className={`campus-cache ${last?.hit ? "cache-flash" : ""}`}>
            <div className="campus-cache-head">
              <Database size={23} />
              <div>
                <strong>Campus edge cache</strong>
                <small>
                  LFU + LRU · {data?.metrics.size || 0} /{" "}
                  {data?.metrics.capacity ?? capacity} slots
                </small>
              </div>
            </div>
            <div className="campus-files">
              {data?.items.map((item) => (
                <div
                  key={item.key}
                  className={item.key === last?.key ? "active" : ""}
                >
                  <FileText size={15} />
                  <span>{item.key}</span>
                  <b>f {item.frequency}</b>
                </div>
              ))}
              {!data?.items.length && (
                <p>
                  Empty memory.
                  <br />A miss fetches the file, then explicitly PUTs it into
                  the cache.
                </p>
              )}
            </div>
          </div>
          <div className={`campus-origin ${last && !last.hit ? "active" : ""}`}>
            <Server size={32} />
            <strong>Origin server</strong>
            <small>Only contacted on a miss</small>
            <span>{data?.metrics.misses || 0} file fetches</span>
          </div>
        </div>
        <div className="request-caption" aria-live="polite">
          {last ? (
            <>
              <b>
                {last.student} requested {last.key}.
              </b>{" "}
              {last.hit
                ? "Served from cache."
                : last.cached
                  ? "Fetched from origin and inserted into the cache."
                  : "Fetched from origin; capacity 0 bypassed cache insertion."}{" "}
              <span>{last.latency} ms modeled response</span>
            </>
          ) : (
            <span>
              Prepare a campus, then run or step through its requests.
            </span>
          )}
        </div>
        <div className="activity-playback">
          <button
            className="arcade-button"
            disabled={!data || data.index === data.total || busy}
            onClick={() => setRunning(!running)}
          >
            {running ? <Pause size={16} /> : <Play size={16} />}{" "}
            {running ? "Pause traffic" : "Run traffic"}
          </button>
          <button
            className="arcade-button secondary"
            disabled={!data || running || busy || data.index === data.total}
            onClick={step}
          >
            <SkipForward size={16} />
            Next request
          </button>
          <label>
            Playback
            <select
              aria-label="Campus playback speed"
              value={delay}
              onChange={(e) => setDelay(Number(e.target.value))}
            >
              <option value={1600}>Slow</option>
              <option value={900}>Normal</option>
              <option value={300}>Fast</option>
            </select>
          </label>
          <span>
            {data?.index || 0} / {data?.total || 36} served
            {data ? ` · ${data.scenario}` : ""}
          </span>
        </div>
        <div className="campus-metrics">
          <div>
            <span>HIT RATIO</span>
            <strong>{data?.metrics.hit_ratio.toFixed(1) || "0.0"}%</strong>
          </div>
          <div>
            <span>ORIGIN FETCHES</span>
            <strong>{data?.metrics.misses || 0}</strong>
          </div>
          <div>
            <span>AVG. MODELED RESPONSE</span>
            <strong>
              {data?.average_ms || 0}
              <small> ms</small>
            </strong>
          </div>
          <div>
            <span>MODELED TIME SAVED</span>
            <strong>
              {data?.saved_ms || 0}
              <small> ms</small>
            </strong>
          </div>
        </div>
        {last?.reason && (
          <div className="campus-decision">
            <Zap size={18} />
            <p>
              <strong>Why {last.evicted?.key} left</strong>
              {last.reason}
            </p>
          </div>
        )}
        <div className="activity-note">
          Simulation assumptions: 15 ms cache lookup + 180 ms origin fetch on a
          miss. These are modeled costs, not measured network latency. GET never
          inserts by itself; the read-through loader performs a separate PUT.
          This experiment has its own isolated cache.
        </div>
        {data && data.index === data.total && (
          <div className="campus-complete" role="status">
            <Check size={22} />
            <div>
              <strong>Campus run complete</strong>
              <p>
                {data.metrics.hits} requests served from cache,{" "}
                {data.metrics.misses} origin fetches, and{" "}
                {data.metrics.evictions} evictions. Try another capacity with
                the same scenario to compare the outcome.
              </p>
            </div>
          </div>
        )}
      </PointerField>
    </section>
  );
}

export function CacheGame() {
  const { data, busy, error, send } = useActivity<Game>();
  const candidates = data?.feedback?.candidates ?? data?.items ?? [];
  return (
    <section className="activity-section game-section" id="cache-game">
      <div className="section-heading">
        <div>
          <span className="section-index">PLAYER ONE / THE CACHE GUARDIAN</span>
          <h2>
            Who stays?
            <br />
            You make the call.
          </h2>
        </div>
        <p>
          The cache is full. Predict the file the engine will evict. Frequency
          first, oldest access second. Ten rounds to master the policy.
        </p>
      </div>
      <PointerField className="activity-machine game-machine">
        <div className="activity-titlebar">
          <span>
            <Gamepad2 size={18} /> CACHE_GUARDIAN.EXE
          </span>
          <span>1 PLAYER · 10 ROUNDS</span>
        </div>
        <ErrorMessage error={error} />
        <div className="game-hud">
          <div>
            <span>SCORE</span>
            <strong>{data?.score || "0000"}</strong>
          </div>
          <div>
            <span>STREAK</span>
            <strong>
              {data?.streak || 0}
              <small> ×</small>
            </strong>
          </div>
          <div>
            <span>ROUND</span>
            <strong>
              {data?.round || "—"}
              <small> / 10</small>
            </strong>
          </div>
          <div>
            <span>CORRECT</span>
            <strong>{data?.correct || 0}</strong>
          </div>
        </div>
        {!data ? (
          <div className="game-intro">
            <span className="game-emblem">
              <Trophy size={42} />
            </span>
            <h3>PROTECT THE POPULAR FILES.</h3>
            <p>
              Three slots. One incoming file. Select the resident file with the
              lowest frequency. When frequencies tie, choose the smallest access
              order.
            </p>
            <div className="game-rules">
              <span>100 points per correct answer</span>
              <span>+20 per streak level, up to +100</span>
              <span>No timer. Think it through.</span>
            </div>
            <button
              className="arcade-button"
              disabled={busy}
              onClick={() => send("/game", { seed: 42 })}
            >
              <Play size={17} />
              {busy ? "Starting…" : "Start challenge"}
            </button>
          </div>
        ) : (
          <>
            <div className="game-prompt">
              <span className="incoming-file">
                <FileText size={23} />
                <b>{data.incoming}</b>
                <small>INCOMING FILE · CACHE FULL</small>
              </span>
              <div>
                <h3>
                  {data.feedback
                    ? "DECISION REVEALED"
                    : "CHOOSE THE EVICTION CANDIDATE"}
                </h3>
                <p>
                  {data.feedback
                    ? "The engine has executed the replacement. Review the original candidates below."
                    : "Click a file below. The backend checks your prediction against its actual next victim."}
                </p>
                <small>
                  {data.accesses.length
                    ? `Recent reads before this round: ${data.accesses.join(" → ")}`
                    : "No extra reads this round. All three files start at frequency 1."}
                </small>
              </div>
            </div>
            <div className="game-candidates">
              {candidates.map((item) => (
                <button
                  aria-label={`Evict ${item.key}`}
                  key={item.key}
                  disabled={busy || !!data.feedback}
                  onClick={() =>
                    send(`/game/${data.id}/guess`, {
                      key: item.key,
                      round: data.round,
                    })
                  }
                  className={`game-file ${data.feedback?.expected === item.key ? "correct-file" : ""} ${data.feedback?.chosen === item.key && !data.feedback.correct ? "wrong-file" : ""}`}
                >
                  <span className="game-file-icon">
                    <FileText size={35} />
                  </span>
                  <strong>{item.key}</strong>
                  <dl>
                    <div>
                      <dt>Frequency</dt>
                      <dd>{item.frequency}</dd>
                    </div>
                    <div>
                      <dt>Access order</dt>
                      <dd>{item.recency}</dd>
                    </div>
                  </dl>
                  <span className="game-file-action">
                    {data.feedback
                      ? data.feedback.expected === item.key
                        ? "ENGINE EVICTED THIS"
                        : data.feedback.chosen === item.key
                          ? "YOUR PICK"
                          : "RETAINED"
                      : "SELECT TO EVICT"}
                  </span>
                </button>
              ))}
            </div>
            {data.feedback && (
              <div
                className={`game-feedback ${data.feedback.correct ? "correct" : "incorrect"}`}
                role="status"
              >
                {data.feedback.correct ? <Check size={26} /> : <X size={26} />}
                <div>
                  <h3>
                    {data.feedback.correct
                      ? `Correct! +${data.feedback.points} points`
                      : `Not this time. ${data.feedback.expected} was the candidate.`}
                  </h3>
                  <p>{data.feedback.reason}</p>
                </div>
              </div>
            )}
            {data.complete ? (
              <div className="game-finish">
                <Trophy size={40} />
                <div>
                  <h3>
                    {data.correct >= 8
                      ? "CACHE GUARDIAN"
                      : data.correct >= 5
                        ? "CACHE APPRENTICE"
                        : "KEEP EXPLORING"}
                  </h3>
                  <p>
                    Final score: {data.score} · {data.correct}/10 predictions
                    correct.
                  </p>
                </div>
                <button
                  className="arcade-button"
                  disabled={busy}
                  onClick={() => send("/game", { seed: 42 })}
                >
                  <RotateCcw size={16} />
                  Play again
                </button>
              </div>
            ) : (
              <div className="game-next">
                <p>
                  <MousePointer2 size={15} /> Mouse tracking is decorative.
                  Every action also works by keyboard or touch.
                </p>
                {data.feedback && (
                  <button
                    className="arcade-button"
                    disabled={busy}
                    onClick={() => send(`/game/${data.id}/next`)}
                  >
                    <SkipForward size={16} />
                    Next round
                  </button>
                )}
              </div>
            )}
            <div className="activity-note">
              The engine always performs its correct LFU + LRU eviction, even
              when your prediction is wrong. Each round continues from that
              resulting cache. Game scores and decisions are calculated on the
              backend; your main simulation is unaffected.
            </div>
          </>
        )}
      </PointerField>
    </section>
  );
}
