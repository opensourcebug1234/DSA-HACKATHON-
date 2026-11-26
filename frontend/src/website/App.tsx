import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import CursorCompanion from "./CursorCompanion";
import { CampusSimulation, CacheGame, PointerField } from "./Activities";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession, parseCommand, type Snapshot } from "../api";

type Operation =
  | { type: "GET"; key: string; raw: string }
  | { type: "PUT"; key: string; value: string; raw: string }
  | { type: "STATE"; raw: string };

type CacheNode = {
  key: string;
  value: string;
  frequency: number;
};

type EventResult = {
  kind: "put" | "hit" | "miss" | "state" | "error";
  operation: string;
  message: string;
  eviction?: { key: string; frequency: number; reason: string };
  snapshot?: CacheNode[];
};

type VisualEvent = {
  id: number;
  key?: string;
  value?: string;
  type: Operation["type"];
  kind: EventResult["kind"];
  message: string;
  eviction?: EventResult["eviction"];
};

const DEFAULT_SEQUENCE = "PUT(A, 10)\nPUT(B, 20)\nGET(A)\nPUT(C, 30)\nSTATE";

const DEMO_SEQUENCE =
  "PUT(notes, v1)\nPUT(slides, week4)\nPUT(lab, draft)\nGET(notes)\nPUT(reading, chapter1)\nPUT(notes, v2)\nGET(missing)\nSTATE";

function parseSequence(input: string): {
  operations: Operation[];
  errors: string[];
} {
  const operations: Operation[] = [];
  const errors: string[] = [];
  input.split(/\n|;/).forEach((line, index) => {
    const raw = line.trim();
    if (!raw) return;
    try {
      const command = parseCommand(raw);
      if (command.op === "STATE") operations.push({ type: "STATE", raw });
      else if (command.op === "GET")
        operations.push({ type: "GET", key: command.key!, raw });
      else
        operations.push({
          type: "PUT",
          key: command.key!,
          value: String(command.value),
          raw,
        });
    } catch (error) {
      errors.push(`Line ${index + 1}: ${(error as Error).message}`);
    }
  });
  if (operations.length > 12000)
    errors.push("Maximum 12,000 operations per sequence.");
  return { operations, errors };
}

function getBoxVariant(key: string) {
  const score = [...key].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  return score % 4;
}

const BOX_LABELS = ["DOC", "DATA", "MEDIA", "CODE"];

function Icon({
  name,
  size = 18,
}: {
  name:
    | "cloud"
    | "arrow"
    | "play"
    | "step"
    | "reset"
    | "check"
    | "bolt"
    | "layers"
    | "github"
    | "chevron";
  size?: number;
}) {
  const paths: Record<string, React.ReactNode> = {
    cloud: (
      <>
        <path d="M6.5 18H18a4 4 0 0 0 .5-7.97A7 7 0 0 0 5.1 8.4 5 5 0 0 0 6.5 18Z" />
        <path d="m9 13 3-3 3 3M12 10v6" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M15 8l4 4-4 4" />
      </>
    ),
    play: <path d="m8 5 11 7-11 7V5Z" />,
    step: (
      <>
        <path d="m6 5 9 7-9 7V5Z" />
        <path d="M18 5v14" />
      </>
    ),
    reset: (
      <>
        <path d="M4 7v5h5" />
        <path d="M20 17a8 8 0 1 1-1.9-8.3L20 12" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7V2Z" />,
    layers: (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
      </>
    ),
    github: (
      <>
        <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3.3-.4 6.8-1.6 6.8-7A5.4 5.4 0 0 0 19.3 4 5 5 0 0 0 19.2.5S18 0 15 2a13.4 13.4 0 0 0-7 0C5-.1 3.8.5 3.8.5A5 5 0 0 0 3.7 4a5.4 5.4 0 0 0-1.5 3.7c0 5.4 3.5 6.6 6.8 7A4.8 4.8 0 0 0 8 18v4" />
        <path d="M8 19c-3 .9-3-1.5-4-2" />
      </>
    ),
    chevron: <path d="m9 18 6-6-6-6" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function App() {
  const reduceMotion = useReducedMotion();
  const [capacity, setCapacity] = useState(2);
  const [sequence, setSequence] = useState(DEFAULT_SEQUENCE);
  const session = useSession(2, true);
  const [working, setWorking] = useState(false);
  const [dirty, setDirty] = useState(true);
  const inFlight = useRef(false);
  const initialized = useRef(false);
  const blocked = working || session.busy || !session.id;
  const orderedNodes = (data: Snapshot): CacheNode[] =>
    Object.values(data.buckets).flatMap((keys) =>
      keys.map((key) => {
        const node = data.items.find((item) => item.key === key)!;
        return { ...node, value: String(node.value) };
      }),
    );
  useEffect(() => {
    if (session.data && !initialized.current) {
      initialized.current = true;
      setCapacity(session.data.metrics.capacity);
      setVisualState(orderedNodes(session.data));
    }
  }, [session.data]);
  const [results, setResults] = useState<EventResult[]>([]);
  const [cursor, setCursor] = useState(0);
  const [running, setRunning] = useState(false);
  const [latestState, setLatestState] = useState<CacheNode[] | null>(null);
  const [visualState, setVisualState] = useState<CacheNode[]>([]);
  const [visualEvent, setVisualEvent] = useState<VisualEvent | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [speed, setSpeed] = useState<"slow" | "normal" | "fast">("normal");
  const timer = useRef<number | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (logRef.current && results.length)
      logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [results.length]);
  const parsed = useMemo(() => parseSequence(sequence), [sequence]);
  const currentOp = parsed.operations[cursor];
  const playbackDelay = speed === "slow" ? 1200 : speed === "fast" ? 300 : 650;
  const frequencyGroups = useMemo(() => {
    const groups = new Map<number, CacheNode[]>();
    visualState.forEach((node) => {
      if (!groups.has(node.frequency)) groups.set(node.frequency, []);
      groups.get(node.frequency)!.push(node);
    });
    return [...groups.entries()].sort(([a], [b]) => a - b);
  }, [visualState]);
  const inspectedNode = visualState.find((node) => node.key === selectedKey);
  const handleVisualizerPointer = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const normalizedX = x / rect.width - 0.5;
    const normalizedY = y / rect.height - 0.5;
    event.currentTarget.style.setProperty("--mouse-x", `${x}px`);
    event.currentTarget.style.setProperty("--mouse-y", `${y}px`);
    event.currentTarget.style.setProperty("--mouse-opacity", "1");
    event.currentTarget.style.setProperty(
      "--tilt-x",
      `${normalizedY * -2.5}deg`,
    );
    event.currentTarget.style.setProperty(
      "--tilt-y",
      `${normalizedX * 3.5}deg`,
    );
  };
  const clearVisualizerPointer = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    event.currentTarget.style.setProperty("--mouse-opacity", "0");
    event.currentTarget.style.setProperty("--tilt-x", "0deg");
    event.currentTarget.style.setProperty("--tilt-y", "0deg");
  };
  const visualExplanation = useMemo(() => {
    if (!visualEvent) {
      return {
        label: "READY",
        title: "Files will appear here",
        body: "Choose the guided example or enter your own operations below. Each file starts in frequency lane 1.",
      };
    }
    if (visualEvent.eviction) {
      return {
        label: "EVICTION",
        title: `${visualEvent.eviction.key} had to leave`,
        body: visualEvent.eviction.reason,
      };
    }
    if (visualEvent.kind === "error")
      return {
        label: "BYPASSED",
        title: "No file was inserted",
        body: visualEvent.message,
      };
    if (visualEvent.kind === "hit") {
      return {
        label: "CACHE HIT",
        title: `${visualEvent.key} moves up a lane`,
        body: "The file was found, so its access count increased by one. Frequently used files become safer from eviction.",
      };
    }
    if (visualEvent.kind === "miss") {
      return {
        label: "CACHE MISS",
        title: `${visualEvent.key} was not found`,
        body: "A missed GET only reports the miss. It does not create a new file or change the cache.",
      };
    }
    if (visualEvent.type === "PUT") {
      const updated = visualEvent.message.startsWith("Updated");
      return {
        label: updated ? "FILE UPDATED" : "NEW FILE",
        title: updated
          ? `${visualEvent.key} was updated`
          : `${visualEvent.key} joins lane 1`,
        body: updated
          ? "Updating an existing file also counts as an access, so the file moves to the next frequency lane."
          : "Every new file begins with an access count of 1 and enters as the most recently used file in that lane.",
      };
    }
    return {
      label: "STATE",
      title: "Snapshot created",
      body: "STATE does not change the cache. It creates a readable report of the keys, values, and access counts.",
    };
  }, [visualEvent]);

  const clearPlayback = () => {
    setResults([]);
    setCursor(0);
    setLatestState(null);
    setVisualState([]);
    setVisualEvent(null);
    setSelectedKey(null);
  };
  const execute = async (operation: Operation) => {
    if (inFlight.current || blocked || parsed.errors.length) return;
    inFlight.current = true;
    setWorking(true);
    try {
      if (dirty) {
        if (!(await session.reset(capacity))) {
          setRunning(false);
          return;
        }
        setDirty(false);
        clearPlayback();
      }
      const command = parseCommand(operation.raw);
      const data = await session.execute([command]);
      if (!data) {
        setRunning(false);
        return;
      }
      const event = data.history.at(-1)!;
      const nextVisualState = orderedNodes(data);
      const kind: EventResult["kind"] =
        event.op === "STATE"
          ? "state"
          : event.hit === true
            ? "hit"
            : event.hit === false
              ? "miss"
              : event.result.startsWith("Bypassed")
                ? "error"
                : "put";
      const result: EventResult = {
        kind,
        operation: operation.raw,
        message:
          event.op === "STATE"
            ? `Snapshot generated · ${data.items.length} cached files`
            : event.hit === false
              ? "Cache miss · no file added"
              : `${event.result}${event.node ? ` · value ${String(event.node.value)} · frequency ${event.node.frequency}` : ""}`,
        eviction: event.evicted
          ? {
              key: event.evicted.key,
              frequency: event.evicted.frequency,
              reason: event.explanation!.reason,
            }
          : undefined,
        snapshot: event.op === "STATE" ? nextVisualState : undefined,
      };
      if (event.op === "STATE") setLatestState(nextVisualState);
      setVisualState(nextVisualState);
      setVisualEvent({
        id: event.number,
        key: operation.type === "STATE" ? undefined : operation.key,
        value: operation.type === "PUT" ? operation.value : undefined,
        type: operation.type,
        kind,
        message: result.message,
        eviction: result.eviction,
      });
      if (operation.type !== "STATE" && kind !== "miss" && kind !== "error")
        setSelectedKey(operation.key);
      setResults((items) => [...items, result]);
      setCursor((value) => value + 1);
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  };
  useEffect(() => {
    if (!running || blocked) return;
    if (!currentOp || parsed.errors.length) {
      setRunning(false);
      return;
    }
    timer.current = window.setTimeout(() => execute(currentOp), playbackDelay);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [running, cursor, speed, blocked, sequence]);

  const reset = async (nextSequence = sequence, nextCapacity = capacity) => {
    if (inFlight.current || blocked) return false;
    setRunning(false);
    inFlight.current = true;
    setWorking(true);
    if (timer.current) window.clearTimeout(timer.current);
    try {
      if (!(await session.reset(nextCapacity))) return false;
      setSequence(nextSequence);
      setCapacity(nextCapacity);
      setDirty(false);
      clearPlayback();
      return true;
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  };
  const handleCapacity = (value: number) => {
    setRunning(false);
    setCapacity(Math.max(0, Math.min(200, Math.trunc(value || 0))));
    setDirty(true);
    clearPlayback();
  };
  const loadDemo = async (autoRun = false) => {
    if (await reset(DEMO_SEQUENCE, 3)) setRunning(autoRun);
  };

  return (
    <div className="app-shell">
      <CursorCompanion />
      <header className="nav">
        <a className="brand" href="#top" aria-label="Cache lab home">
          <span className="brand-mark">
            <Icon name="cloud" size={21} />
          </span>
          <span>
            Campus<span>Cache</span>
          </span>
        </a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="#simulator">Simulator</a>
          <a href="/dsa.html">DSA explained</a>
          <a href="#campus-simulation">Campus sim</a>
          <a href="#cache-game">Play game</a>
        </nav>
        <a className="nav-cta" href="/dashboard.html">
          Full dashboard <Icon name="arrow" size={16} />
        </a>
      </header>
      <nav className="mobile-section-nav" aria-label="Jump to activity">
        <a href="#simulator">Visualizer</a>
        <a href="#campus-simulation">Campus traffic</a>
        <a href="#cache-game">Play game</a>
        <a href="/dsa.html">DSA</a>
      </nav>
      <main id="top">
        <section
          className="hero"
          onPointerMove={handleVisualizerPointer}
          onPointerLeave={clearVisualizerPointer}
        >
          <div className="mouse-tracker home-mouse-tracker" aria-hidden="true">
            <i className="cursor-character" />
            <b className="cursor-pixel pixel-red" />
            <b className="cursor-pixel pixel-gold" />
            <b className="cursor-pixel pixel-blue" />
            <b className="cursor-pixel pixel-sage" />
            <span>PLAYER 1</span>
          </div>
          <div className="hero-glow glow-one" />
          <div className="hero-glow glow-two" />
          <div className="eyebrow">
            <span /> Advanced cache management
          </div>
          <h1>
            The right files.
            <br />
            <em>Right when you need them.</em>
          </h1>
          <p className="hero-copy">
            Explore how a campus cloud makes smarter replacement decisions with
            a transparent LFU cache—where every access counts.
          </p>
          <div className="hero-actions">
            <a href="#simulator" className="primary-button">
              Try the simulator <Icon name="arrow" size={18} />
            </a>
            <a href="#how-it-works" className="text-button">
              See how it works <span>↓</span>
            </a>
          </div>

          <div className="activity-shortcuts">
            <a href="/dsa.html">Explore the DSA</a>
            <a href="#campus-simulation">Explore campus traffic</a>
            <a href="#cache-game">Play Cache Guardian</a>
          </div>
          <div className="hero-stage" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="file-card file-one">
              <span>A</span>
              <div>
                <b>thesis.pdf</b>
                <small>Frequency 8</small>
              </div>
              <i>8×</i>
            </div>
            <div className="file-card file-two">
              <span>B</span>
              <div>
                <b>notes.md</b>
                <small>Frequency 5</small>
              </div>
              <i>5×</i>
            </div>
            <div className="file-card file-three">
              <span>C</span>
              <div>
                <b>slides.key</b>
                <small>Frequency 2</small>
              </div>
              <i>2×</i>
            </div>
            <div className="cloud-core">
              <Icon name="cloud" size={62} />
              <div className="core-ring" />
            </div>
            <div className="stage-caption">
              <span className="pulse-dot" /> ILLUSTRATIVE EXAMPLE · LFU + LRU
            </div>
          </div>
        </section>

        <section className="simulator-section" id="simulator">
          <div className="backend-status" role="status">
            {!session.id
              ? "Connecting to FastAPI…"
              : blocked
                ? "Executing on FastAPI…"
                : "FastAPI connected · LFU + LRU"}
            {session.data && (
              <span>
                {session.data.metrics.hits} hits · {session.data.metrics.misses}{" "}
                misses · {session.data.metrics.hit_ratio.toFixed(1)}% hit ratio
                · {session.data.metrics.evictions} evictions
              </span>
            )}
          </div>
          {session.error && (
            <div className="backend-error" role="alert">
              {session.error}
              <button onClick={() => window.location.reload()}>
                Reconnect
              </button>
            </div>
          )}
          {dirty && (
            <p className="sequence-notice">
              Running this sequence starts a fresh cache at the selected
              capacity. The dashboard shares the resulting session.
            </p>
          )}
          <div className="section-heading">
            <div>
              <span className="section-index">01 / LEARN BY WATCHING</span>
              <h2>
                See why every file
                <br />
                stays or leaves.
              </h2>
            </div>
            <p>
              Follow files as they move between access-count lanes. The left
              side of each lane is oldest; the right side is newest.
            </p>
          </div>

          <PointerField className="live-visualizer">
            <div className="visualizer-bar">
              <div>
                <span className="status-light" /> LIVE ALGORITHM VISUALIZER
              </div>
              <div className="visualizer-key">
                <span>
                  <i className="key-new" /> file block
                </span>
                <span>
                  <i className="key-active" /> active file
                </span>
                <span>
                  <i className="key-out" /> eviction
                </span>
              </div>
            </div>
            <div className="visualizer-body">
              <div
                className={`cache-arena learning-arena ${visualEvent ? `event-${visualEvent.kind}` : ""}`}
              >
                <div className="arena-grid" />
                <div className="arena-topline">
                  <span>LIVE MEMORY MAP</span>
                  <div className="capacity-display">
                    <small>
                      {visualState.length}/{capacity} SLOTS
                    </small>
                    <div
                      className="capacity-meter"
                      aria-label={`${visualState.length} of ${capacity} cache slots occupied`}
                    >
                      {Array.from({
                        length: Math.min(Math.max(capacity, 1), 8),
                      }).map((_, index) => (
                        <i
                          className={index < visualState.length ? "filled" : ""}
                          key={index}
                        />
                      ))}
                      {capacity > 8 && <b>+{capacity - 8}</b>}
                    </div>
                  </div>
                </div>
                <div className="request-flow">
                  <span className="request-flow-label">LATEST REQUEST</span>
                  {visualEvent && (
                    <div
                      className="operation-packet"
                      key={`request-${visualEvent.id}`}
                    >
                      <span>{visualEvent.type}</span>
                      <b>{visualEvent.key ?? "SNAPSHOT"}</b>
                      {visualEvent.value && <small>{visualEvent.value}</small>}
                    </div>
                  )}
                  {visualEvent?.eviction && (
                    <div
                      className="eviction-packet"
                      key={`eviction-${visualEvent.id}`}
                    >
                      <span>OUT</span>
                      <b>{visualEvent.eviction.key}</b>
                      <small>LFU → LRU</small>
                    </div>
                  )}
                </div>
                {visualState.length === 0 ? (
                  <div className="arena-empty">
                    <div className="empty-slots">
                      {Array.from({
                        length: Math.min(Math.max(capacity, 1), 4),
                      }).map((_, index) => (
                        <i key={index}>?</i>
                      ))}
                    </div>
                    <b>
                      {capacity === 0
                        ? "NO MEMORY INSTALLED"
                        : "MEMORY IS EMPTY"}
                    </b>
                    <small>PLAY THE EXAMPLE TO SEE THE CACHE FILL</small>
                  </div>
                ) : (
                  <div className="frequency-lanes">
                    <LayoutGroup id="website-frequency-lanes">
                      {frequencyGroups.map(([frequency, nodes]) => (
                        <div className="frequency-lane" key={frequency}>
                          <div className="lane-label">
                            <span>FREQ</span>
                            <b>{frequency}</b>
                          </div>
                          <div className="lane-track">
                            <div className="lane-order">
                              <span>OLDEST</span>
                              <span>NEWEST</span>
                            </div>
                            {nodes.map((node) => (
                              <motion.button
                                layout="position"
                                layoutId={`file-${node.key}`}
                                transition={{
                                  duration: reduceMotion ? 0 : 0.28,
                                  ease: "easeOut",
                                }}
                                className={`memory-block box-variant-${getBoxVariant(node.key)} ${visualEvent?.key === node.key ? "just-touched" : ""} ${selectedKey === node.key ? "selected" : ""}`}
                                key={node.key}
                                onClick={() => setSelectedKey(node.key)}
                                aria-label={`Inspect ${node.key}, frequency ${node.frequency}`}
                              >
                                <span className="block-icon">
                                  <em>{node.key.slice(0, 1).toUpperCase()}</em>
                                </span>
                                <b>{node.key}</b>
                                <i>{node.frequency}×</i>
                                <small>
                                  {BOX_LABELS[getBoxVariant(node.key)]}
                                </small>
                              </motion.button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </LayoutGroup>
                  </div>
                )}
                <div className="inspector-slot">
                  {!inspectedNode && (
                    <p>Select a file to inspect its value and access count.</p>
                  )}
                  {inspectedNode && (
                    <div className="inspect-panel">
                      <button
                        onClick={() => setSelectedKey(null)}
                        aria-label="Close inspection"
                      >
                        ×
                      </button>
                      <span>SELECTED FILE</span>
                      <b>{inspectedNode.key}</b>
                      <small>
                        VALUE {inspectedNode.value} · ACCESS COUNT{" "}
                        {inspectedNode.frequency}
                      </small>
                    </div>
                  )}
                </div>
                <div className="arena-message">
                  <span className={visualEvent?.kind ?? ""} />
                  {visualEvent
                    ? visualEvent.message
                    : "Waiting for an operation…"}
                </div>
              </div>

              <aside className="learning-panel">
                <div className={`explanation-card ${visualEvent?.kind ?? ""}`}>
                  <span>{visualExplanation.label}</span>
                  <h3>{visualExplanation.title}</h3>
                  <p>{visualExplanation.body}</p>
                </div>
                <div className="plain-rules">
                  <div>
                    <b>1</b>
                    <p>
                      <strong>New file?</strong>
                      <span>It starts in lane 1.</span>
                    </p>
                  </div>
                  <div>
                    <b>2</b>
                    <p>
                      <strong>Used again?</strong>
                      <span>It moves up one lane.</span>
                    </p>
                  </div>
                  <div>
                    <b>3</b>
                    <p>
                      <strong>Cache full?</strong>
                      <span>The oldest file in the lowest lane leaves.</span>
                    </p>
                  </div>
                </div>
                <div className="guided-controls">
                  <button
                    className="guided-play"
                    disabled={
                      blocked ||
                      parsed.errors.length > 0 ||
                      (!currentOp && cursor > 0)
                    }
                    onClick={() =>
                      running
                        ? setRunning(false)
                        : cursor
                          ? setRunning(true)
                          : loadDemo(true)
                    }
                  >
                    <Icon name="play" size={14} />{" "}
                    {running
                      ? "Pause animation"
                      : cursor >= parsed.operations.length && cursor
                        ? "Sequence complete"
                        : cursor
                          ? "Continue animation"
                          : "Play guided example"}
                  </button>
                  <button
                    onClick={() => currentOp && execute(currentOp)}
                    disabled={
                      blocked ||
                      !currentOp ||
                      running ||
                      parsed.errors.length > 0
                    }
                    aria-label="Show next step"
                  >
                    <Icon name="step" size={17} />
                  </button>
                  <button
                    disabled={blocked}
                    onClick={() => reset()}
                    aria-label="Restart animation"
                  >
                    <Icon name="reset" size={17} />
                  </button>
                </div>
                <div className="learn-speed">
                  <span>ANIMATION SPEED</span>
                  <div className="speed-control" aria-label="Playback speed">
                    {(["slow", "normal", "fast"] as const).map((option) => (
                      <button
                        className={speed === option ? "active" : ""}
                        key={option}
                        onClick={() => setSpeed(option)}
                      >
                        {option === "slow"
                          ? "SLOW"
                          : option === "fast"
                            ? "FAST"
                            : "NORMAL"}
                      </button>
                    ))}
                  </div>
                </div>
              </aside>
            </div>
          </PointerField>

          <div className="console-intro">
            <span className="section-index">02 / TRY IT YOURSELF</span>
            <h3>Now control the cache.</h3>
            <p>
              Change the capacity or write your own request sequence. Run
              everything automatically or use the step button to inspect one
              decision at a time.
            </p>
          </div>

          <div className="workspace">
            <div className="workspace-topbar">
              <div className="window-controls">
                <i />
                <i />
                <i />
              </div>
              <span>CACHE_SIMULATOR.EXE</span>
              <button disabled={blocked} onClick={() => loadDemo()}>
                Load tie + update demo
              </button>
            </div>

            <div className="workspace-grid">
              <aside className="control-panel">
                <label className="field-label" htmlFor="capacity">
                  Cache capacity <span>0–200</span>
                </label>
                <div className="capacity-row">
                  <button
                    disabled={blocked || running}
                    onClick={() => handleCapacity(capacity - 1)}
                    aria-label="Decrease capacity"
                  >
                    −
                  </button>
                  <input
                    id="capacity"
                    disabled={blocked || running}
                    type="number"
                    min="0"
                    max="200"
                    value={capacity}
                    onChange={(e) => handleCapacity(Number(e.target.value))}
                  />
                  <button
                    disabled={blocked || running}
                    onClick={() => handleCapacity(capacity + 1)}
                    aria-label="Increase capacity"
                  >
                    +
                  </button>
                </div>

                <label
                  className="field-label sequence-label"
                  htmlFor="sequence"
                >
                  Operation sequence <span>{parsed.operations.length} ops</span>
                </label>
                <div className="editor">
                  <div className="line-numbers">
                    {sequence.split("\n").map((_, i) => (
                      <span key={i}>{i + 1}</span>
                    ))}
                  </div>
                  <textarea
                    id="sequence"
                    disabled={blocked || running}
                    value={sequence}
                    spellCheck={false}
                    onChange={(e) => {
                      setSequence(e.target.value);
                      setRunning(false);
                      setDirty(true);
                      clearPlayback();
                    }}
                    aria-describedby="syntax-help"
                  />
                </div>
                <p className="syntax-help" id="syntax-help">
                  One operation per line · GET(key), PUT(key, value), STATE
                </p>
                {parsed.errors.length > 0 && (
                  <p className="parse-error" role="alert">
                    {parsed.errors[0]}
                  </p>
                )}

                <div className="control-actions">
                  <button
                    className="run-button"
                    onClick={() => currentOp && setRunning((value) => !value)}
                    disabled={blocked || !currentOp || parsed.errors.length > 0}
                  >
                    <Icon name="play" size={16} />{" "}
                    {running
                      ? "Pause"
                      : cursor >= parsed.operations.length && cursor
                        ? "Complete"
                        : cursor
                          ? "Continue"
                          : "Run sequence"}
                  </button>
                  <button
                    className="square-button"
                    title="Run next operation"
                    aria-label="Run next operation"
                    onClick={() => currentOp && execute(currentOp)}
                    disabled={
                      blocked ||
                      !currentOp ||
                      running ||
                      parsed.errors.length > 0
                    }
                  >
                    <Icon name="step" />
                  </button>
                  <button
                    className="square-button"
                    title="Reset simulation"
                    aria-label="Reset simulation"
                    disabled={blocked}
                    onClick={() => reset()}
                  >
                    <Icon name="reset" />
                  </button>
                </div>
                <div className="progress-track">
                  <span
                    style={{
                      width: `${parsed.operations.length ? (cursor / parsed.operations.length) * 100 : 0}%`,
                    }}
                  />
                </div>
                <div className="progress-copy">
                  <span>{cursor} completed</span>
                  <span>
                    {Math.max(parsed.operations.length - cursor, 0)} remaining
                  </span>
                </div>
              </aside>

              <div className="output-panel">
                <div className="output-header">
                  <div>
                    <span className="status-light" /> OPERATION LOG
                  </div>
                  <div className="speed-control" aria-label="Playback speed">
                    {(["slow", "normal", "fast"] as const).map((option) => (
                      <button
                        className={speed === option ? "active" : ""}
                        key={option}
                        onClick={() => setSpeed(option)}
                      >
                        {option === "slow"
                          ? "0.5×"
                          : option === "fast"
                            ? "2×"
                            : "1×"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="log-list" ref={logRef}>
                  {results.length === 0 && (
                    <div className="empty-log">
                      <div className="empty-icon">
                        <Icon name="bolt" size={24} />
                      </div>
                      <b>Ready to simulate</b>
                      <span>Run the sequence or step through operations</span>
                    </div>
                  )}
                  {results.map((result, index) => (
                    <div
                      className={`log-entry ${result.kind}`}
                      key={`${index}-${result.operation}`}
                    >
                      <div className="log-number">
                        {String(index + 1).padStart(2, "0")}
                      </div>
                      <div className="log-body">
                        <div className="log-title">
                          <code>{result.operation}</code>
                          <span>
                            {result.kind === "hit"
                              ? "HIT"
                              : result.kind === "miss"
                                ? "MISS"
                                : result.kind.toUpperCase()}
                          </span>
                        </div>
                        <p>{result.message}</p>
                        {result.eviction && (
                          <div className="eviction-note">
                            <span>EVICTED</span>
                            <b>{result.eviction.key}</b>
                            <p>{result.eviction.reason}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {currentOp && results.length > 0 && (
                    <div className="next-operation">
                      <span>NEXT</span>
                      <code>{currentOp.raw}</code>
                    </div>
                  )}
                </div>
              </div>

              <aside className="state-panel">
                <div className="state-head">
                  <div>
                    <span>STATE REPORT</span>
                    <small>ON-DEMAND SNAPSHOT</small>
                  </div>
                  <span className="state-count">
                    {latestState?.length ?? "—"} / {capacity}
                  </span>
                </div>
                {!latestState ? (
                  <div className="state-empty">
                    <div className="scan-graphic">
                      <span />
                      <span />
                      <span />
                    </div>
                    <b>No report requested</b>
                    <p>
                      Add <code>STATE</code> to your sequence to display cached
                      keys and counts.
                    </p>
                  </div>
                ) : latestState.length === 0 ? (
                  <div className="state-empty">
                    <b>Cache is empty</b>
                    <p>This STATE snapshot contains no files.</p>
                  </div>
                ) : (
                  <div className="state-list">
                    {latestState.map((node, index) => (
                      <div
                        className="state-card"
                        key={node.key}
                        style={{ animationDelay: `${index * 70}ms` }}
                      >
                        <div className="file-letter">
                          {node.key.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="state-file">
                          <b>{node.key}</b>
                          <small>Value: {node.value}</small>
                        </div>
                        <div className="frequency">
                          <b>{node.frequency}</b>
                          <small>FREQ</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="state-legend">
                  <span>
                    <i className="legend-high" /> higher frequency
                  </span>
                  <span>
                    <i /> newer in tie
                  </span>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <CampusSimulation />
        <CacheGame />
        <section className="logic-section" id="how-it-works">
          <div className="logic-copy">
            <span className="section-index">03 / THE LOGIC</span>
            <h2>
              Frequency first.
              <br />
              <em>Recency breaks the tie.</em>
            </h2>
            <p>
              A predictable two-part policy keeps popular files close while
              making fair choices when access counts match.
            </p>
          </div>
          <div className="logic-steps">
            <article>
              <span>01</span>
              <div className="step-icon">
                <Icon name="bolt" />
              </div>
              <h3>Count every access</h3>
              <p>
                Every successful GET and repeated PUT increases the file’s
                frequency by one.
              </p>
            </article>
            <article>
              <span>02</span>
              <div className="step-icon">
                <Icon name="layers" />
              </div>
              <h3>Find the lowest tier</h3>
              <p>
                When storage is full, the lowest-frequency bucket becomes the
                eviction pool.
              </p>
            </article>
            <article>
              <span>03</span>
              <div className="step-icon">
                <Icon name="check" />
              </div>
              <h3>Break ties with LRU</h3>
              <p>
                The least recently used file in that bucket leaves first.
                Deterministic, every time.
              </p>
            </article>
          </div>
        </section>

        <section className="architecture" id="architecture">
          <div className="architecture-card">
            <span className="section-index">04 / UNDER THE HOOD</span>
            <h2>
              Built for speed,
              <br />
              designed to explain.
            </h2>
            <div className="metrics">
              <div>
                <strong>O(1)</strong>
                <span>Average GET</span>
              </div>
              <div>
                <strong>O(1)</strong>
                <span>Average PUT</span>
              </div>
              <div>
                <strong>O(n)</strong>
                <span>STATE only</span>
              </div>
            </div>
          </div>
          <div className="structure-card">
            <div className="structure-row">
              <span>KEY MAP</span>
              <div className="map-nodes">
                <i>A</i>
                <i>B</i>
                <i>C</i>
              </div>
              <small>Direct file lookup</small>
            </div>
            <div className="connector">
              <span />
              <span />
              <span />
            </div>
            <div className="structure-row">
              <span>FREQUENCY BUCKETS</span>
              <div className="buckets">
                <i>1×</i>
                <i>2×</i>
                <i>5×</i>
              </div>
              <small>Ordered by recency</small>
            </div>
            <p>
              <Icon name="check" size={14} /> No full-cache scans during GET or
              PUT
            </p>
          </div>
        </section>
      </main>

      <footer>
        <a className="brand footer-brand" href="#top">
          <span className="brand-mark">
            <Icon name="cloud" size={19} />
          </span>
          <span>
            Campus<span>Cache</span>
          </span>
        </a>
        <p>Campus cloud replacement, made visible.</p>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  );
}

export default App;
