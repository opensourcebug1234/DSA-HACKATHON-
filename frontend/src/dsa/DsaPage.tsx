import { useRef, useState } from "react";
import {
  Braces,
  Layers3,
  Link2,
  Database,
  ChevronLeft,
  SkipForward,
  RotateCcw,
  Check,
  Code2,
  ArrowDown,
  BookOpen,
} from "lucide-react";
import { useSession, type Op, type Snapshot } from "../api";
import CursorCompanion from "../website/CursorCompanion";

const steps: {
  title: string;
  command: string;
  explanation: string;
  changes: string[];
  ops: Op[];
}[] = [
  {
    title: "An empty cache",
    command: "INIT(capacity = 3)",
    explanation:
      "The cache starts with two empty hash maps. No frequency list exists yet, and min_frequency is 0.",
    changes: [
      "nodes maps a file key to its node object.",
      "buckets maps a frequency to a doubly linked list.",
    ],
    ops: [],
  },
  {
    title: "Insert the first file",
    command: "PUT(DSA.pdf, 100)",
    explanation:
      "Create Node A, store its reference in the key map, and append it to the tail of frequency bucket 1. The minimum frequency becomes 1.",
    changes: ['nodes["DSA.pdf"] → Node A', "buckets[1]: HEAD ⇄ A ⇄ TAIL"],
    ops: [{ op: "PUT", key: "DSA.pdf", value: 100 }],
  },
  {
    title: "Fill the three slots",
    command: "PUT(Maths.pdf, 200); PUT(OS.pdf, 300)",
    explanation:
      "New files enter at frequency 1. Their insertion order is also their initial recency order. A is oldest, followed by B, then C.",
    changes: [
      "The key map now references A, B, and C.",
      "Bucket 1 holds A ⇄ B ⇄ C, from least to most recent.",
    ],
    ops: [
      { op: "PUT", key: "Maths.pdf", value: 200 },
      { op: "PUT", key: "OS.pdf", value: 300 },
    ],
  },
  {
    title: "Find and promote a file",
    command: "GET(DSA.pdf)",
    explanation:
      "The key map finds Node A directly. Its prev/next pointers detach it from bucket 1. Its frequency rises to 2, and it becomes the newest node in bucket 2.",
    changes: [
      "No search through other files is needed.",
      "B and C stay in bucket 1; A moves to bucket 2.",
    ],
    ops: [{ op: "GET", key: "DSA.pdf" }],
  },
  {
    title: "Evict with an LRU tie-break",
    command: "PUT(Networks.pdf, 400)",
    explanation:
      "The cache is full. min_frequency points to bucket 1, where B and C tie. B is first after HEAD, so it is older and leaves. D enters bucket 1 at its tail.",
    changes: [
      'Remove B from the list and delete nodes["Maths.pdf"].',
      "A is protected by frequency 2. Bucket 1 becomes C ⇄ D.",
    ],
    ops: [{ op: "PUT", key: "Networks.pdf", value: 400 }],
  },
  {
    title: "A miss changes no nodes",
    command: "GET(Missing.pdf)",
    explanation:
      "The hash map reports that the key is absent. The read is a miss; GET does not insert a file, move a node, or change any resident frequency.",
    changes: [
      "Resident nodes and list links are unchanged.",
      "The operation/read counters advance, but no resident recency changes.",
    ],
    ops: [{ op: "GET", key: "Missing.pdf" }],
  },
  {
    title: "An update is also an access",
    command: "PUT(Networks.pdf, 450)",
    explanation:
      "The key already exists, so update Node D’s value and promote its frequency. The same node reference remains in the key map. No file is evicted.",
    changes: [
      "D changes from frequency 1 to frequency 2.",
      "Bucket 2 is A ⇄ D: D was accessed more recently.",
    ],
    ops: [{ op: "PUT", key: "Networks.pdf", value: 450 }],
  },
  {
    title: "Advance the minimum pointer",
    command: "GET(OS.pdf)",
    explanation:
      "C is the only remaining node in bucket 1. Promoting C empties that bucket, so the engine deletes it and advances min_frequency to 2.",
    changes: [
      "The frequency map removes its entry for 1.",
      "Bucket 2 is A ⇄ D ⇄ C. A would be the next victim.",
    ],
    ops: [{ op: "GET", key: "OS.pdf" }],
  },
  {
    title: "Observe without changing anything",
    command: "STATE",
    explanation:
      "A snapshot visits every cached node once. It returns keys, values, frequencies, and access order without modifying any links, frequencies, or recency.",
    changes: [
      "STATE takes O(n), because it visits all n resident files.",
      "The core cache still occupies O(capacity) space.",
    ],
    ops: [{ op: "STATE" }],
  },
];
const ids: Record<string, string> = {
  "DSA.pdf": "A",
  "Maths.pdf": "B",
  "OS.pdf": "C",
  "Networks.pdf": "D",
};
export default function DsaPage() {
  const session = useSession(3);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState("");
  const [working, setWorking] = useState(false);
  const gate = useRef(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const data = snapshot ?? session.data;
  const lesson = steps[index];
  const blocked = working || session.busy || !session.id;
  async function go(next: number) {
    if (gate.current || blocked) return;
    gate.current = true;
    setSnapshot(data);
    setWorking(true);
    try {
      const initial = await session.reset(3);
      if (!initial) return;
      const ops = steps.slice(0, next + 1).flatMap((s) => s.ops);
      const result = ops.length ? await session.execute(ops) : null;
      if (ops.length && !result) return;
      setSnapshot(result ?? initial);
      setIndex(next);
      const current = result?.items ?? [];
      setSelected(
        current.some((i) => i.key === selected)
          ? selected
          : (current[0]?.key ?? ""),
      );
    } finally {
      gate.current = false;
      setWorking(false);
    }
  }
  const node = data?.items.find((i) => i.key === selected);
  const keys = node ? (data?.buckets[String(node.frequency)] ?? []) : [];
  const position = keys.indexOf(selected);
  const previous =
    position > 0 ? `Node ${ids[keys[position - 1]]}` : "HEAD sentinel";
  const following =
    position >= 0 && position < keys.length - 1
      ? `Node ${ids[keys[position + 1]]}`
      : "TAIL sentinel";
  return (
    <div className="dsa-page app-shell">
      <CursorCompanion />
      <header className="dsa-nav">
        <a href="/" className="dsa-brand">
          <Layers3 size={25} />
          CampusCache
        </a>
        <nav aria-label="DSA page navigation">
          <a href="#walkthrough">Walkthrough</a>
          <a href="#why-dsa">Why DSA?</a>
          <a href="/dashboard.html">Dashboard</a>
          <a href="/">Back to website</a>
        </nav>
      </header>
      <main className="dsa-main">
        <section className="dsa-intro">
          <span className="dsa-kicker">
            UNDER THE HOOD / DATA STRUCTURES IN ACTION
          </span>
          <h1>
            The DSA behind
            <br />
            <em>every cache decision.</em>
          </h1>
          <p>
            See exactly how this project uses hash maps, doubly linked lists,
            and a minimum-frequency pointer to find files and make replacement
            decisions efficiently.
          </p>
          <div className="dsa-concepts">
            <article>
              <Braces />
              <h2>Hash maps</h2>
              <p>
                Find the node for a key, or the list for a frequency, without
                scanning the cache.
              </p>
              <code>nodes[key] → Node</code>
            </article>
            <article>
              <Link2 />
              <h2>Doubly linked lists</h2>
              <p>
                Keep each frequency group ordered by recency, and move known
                nodes with pointer updates.
              </p>
              <code>HEAD ⇄ oldest ⇄ newest ⇄ TAIL</code>
            </article>
            <article>
              <ArrowDown />
              <h2>Minimum frequency</h2>
              <p>
                Go straight to the bucket containing the next eviction
                candidate.
              </p>
              <code>min_frequency → bucket</code>
            </article>
          </div>
        </section>
        <section id="walkthrough" className="dsa-walkthrough">
          <div className="dsa-section-heading">
            <div>
              <span className="dsa-kicker">
                FOLLOW THE ACTUAL PYTHON ENGINE
              </span>
              <h2>One operation. Every structure.</h2>
            </div>
            <span className="dsa-badge">Isolated lesson · capacity 3</span>
          </div>
          {session.error && (
            <div className="dsa-error" role="alert">
              {session.error}
              <button onClick={() => location.reload()}>Reconnect</button>
            </div>
          )}
          <div className="dsa-stepbar">
            <span>
              STEP {index + 1} / {steps.length}
            </span>
            <div>
              <button
                disabled={!index || blocked}
                onClick={() => go(index - 1)}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button
                disabled={blocked}
                onClick={() => go(0)}
                aria-label="Restart DSA lesson"
              >
                <RotateCcw size={16} />
              </button>
              <button
                className="dsa-primary"
                disabled={blocked || index === steps.length - 1}
                onClick={() => go(index + 1)}
              >
                <SkipForward size={16} />
                Next step
              </button>
            </div>
          </div>
          <div
            className="dsa-progress"
            aria-label={`Lesson step ${index + 1} of ${steps.length}`}
          >
            {steps.map((s, i) => (
              <button
                key={s.title}
                aria-label={`Go to step ${i + 1}: ${s.title}`}
                aria-current={i === index ? "step" : undefined}
                disabled={blocked}
                onClick={() => go(i)}
                className={i <= index ? "reached" : ""}
              />
            ))}
          </div>
          <div className="dsa-story" aria-live="polite">
            <code>{lesson.command}</code>
            <h3>{lesson.title}</h3>
            <p>{lesson.explanation}</p>
            <ul>
              {lesson.changes.map((change) => (
                <li key={change}>
                  <Check size={15} />
                  {change}
                </li>
              ))}
            </ul>
          </div>
          {!data ? (
            <p className="dsa-loading">
              Connecting to the Python cache engine…
            </p>
          ) : (
            <div
              className={`dsa-live ${blocked ? "dsa-updating" : ""}`}
              aria-busy={blocked}
            >
              <div className="dsa-structures">
                <section className="dsa-keymap">
                  <div className="dsa-panel-title">
                    <Braces size={19} />
                    <h3>Key → node hash map</h3>
                  </div>
                  <code className="dsa-code-label">self.nodes</code>
                  <p className="dsa-hint">
                    Select a key to highlight the same node in its list.
                  </p>
                  <div className="dsa-map-rows">
                    {data.items.map((item) => (
                      <button
                        aria-label={`Inspect ${item.key} in hash map`}
                        aria-pressed={selected === item.key}
                        key={item.key}
                        onClick={() => setSelected(item.key)}
                      >
                        <span>{item.key}</span>
                        <span aria-hidden="true">→</span>
                        <b>Node {ids[item.key]}</b>
                      </button>
                    ))}
                    {!data.items.length && (
                      <p className="dsa-empty">
                        No entries yet. Insert a file in the next step.
                      </p>
                    )}
                  </div>
                  <div className="dsa-frequency-map">
                    <h3>Frequency → list hash map</h3>
                    <code className="dsa-code-label">self.buckets</code>
                    {Object.keys(data.buckets).map((f) => (
                      <div key={f}>
                        <code>{f}</code>
                        <span>→</span>
                        <span>
                          Bucket {f} · {data.buckets[f].length} nodes
                        </span>
                      </div>
                    ))}
                    {!data.items.length && (
                      <p className="dsa-empty">No buckets yet.</p>
                    )}
                  </div>
                </section>
                <section className="dsa-lists">
                  <div className="dsa-panel-title">
                    <Link2 size={19} />
                    <h3>Doubly linked frequency lists</h3>
                  </div>
                  <div className="dsa-minimum">
                    <ArrowDown size={17} />
                    <code>min_frequency = {data.min_frequency}</code>
                    <span>
                      {data.items.length
                        ? `→ bucket ${data.min_frequency}`
                        : "No eviction candidate"}
                    </span>
                  </div>
                  <div className="dsa-bucket-stack">
                    {Object.entries(data.buckets).map(
                      ([frequency, nodeKeys]) => (
                        <div
                          className={`dsa-bucket ${Number(frequency) === data.min_frequency ? "minimum" : ""}`}
                          key={frequency}
                        >
                          <div className="dsa-bucket-heading">
                            <strong>Frequency {frequency}</strong>
                            <span>Least recent → most recent</span>
                          </div>
                          <div className="dsa-linked">
                            <span className="dsa-sentinel">HEAD</span>
                            <span
                              className="dsa-link"
                              aria-label="previous and next pointers"
                            >
                              ⇄
                            </span>
                            {nodeKeys.map((key, n) => {
                              const item = data.items.find(
                                (i) => i.key === key,
                              )!;
                              return (
                                <div className="dsa-linked-pair" key={key}>
                                  <button
                                    className={`dsa-node ${selected === key ? "selected" : ""}`}
                                    aria-label={`Inspect node ${ids[key]} in frequency ${frequency}`}
                                    aria-pressed={selected === key}
                                    onClick={() => setSelected(key)}
                                  >
                                    <b>Node {ids[key]}</b>
                                    <span>{key}</span>
                                    <small>
                                      f {item.frequency} · order {item.recency}
                                    </small>
                                    {n === 0 &&
                                      Number(frequency) ===
                                        data.min_frequency && (
                                        <em>Next victim</em>
                                      )}
                                  </button>
                                  <span
                                    className="dsa-link"
                                    aria-label="previous and next pointers"
                                  >
                                    ⇄
                                  </span>
                                </div>
                              );
                            })}
                            <span className="dsa-sentinel">TAIL</span>
                          </div>
                        </div>
                      ),
                    )}
                    {!data.items.length && (
                      <p className="dsa-empty">
                        Lists appear as frequency buckets are created.
                      </p>
                    )}
                  </div>
                  <p className="dsa-hint">
                    HEAD and TAIL are sentinels, not cached files. The first
                    real node after HEAD is oldest. A new or promoted node is
                    appended just before TAIL.
                  </p>
                </section>
              </div>
              <section className="dsa-node-inspector">
                <div className="dsa-panel-title">
                  <Database size={18} />
                  <h3>
                    {node ? `Inside Node ${ids[node.key]}` : "Inside a node"}
                  </h3>
                </div>
                {node ? (
                  <>
                    <div className="dsa-node-fields">
                      {[
                        ["key", node.key],
                        ["value", String(node.value)],
                        ["frequency", String(node.frequency)],
                        ["recency", String(node.recency)],
                        ["prev", previous],
                        ["next", following],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <span>{label}</span>
                          <code>{value}</code>
                        </div>
                      ))}
                    </div>
                    <p>
                      The key map and linked list reference this same object.
                      Moving it between lists does not copy the file or replace
                      the hash-map reference.
                    </p>
                  </>
                ) : (
                  <p>
                    Each node stores a key, value, frequency, access order, and
                    two neighbour references. Select a node after insertion to
                    see its actual fields.
                  </p>
                )}
              </section>
            </div>
          )}
          <p className="dsa-footnote">
            Previous steps are rebuilt using the same backend operations. This
            lesson never changes your main simulation or game.
          </p>
        </section>
        <section className="dsa-pointer-section">
          <div className="dsa-section-heading">
            <div>
              <span className="dsa-kicker">WHY TWO POINTERS?</span>
              <h2>Remove a known node. No traversal.</h2>
            </div>
          </div>
          <div className="dsa-pointer-grid">
            <article>
              <h3>Before detaching X</h3>
              <div className="dsa-pointer-chain">
                <span>P</span>
                <b>⇄</b>
                <span className="dsa-pointer-focus">X</span>
                <b>⇄</b>
                <span>N</span>
              </div>
              <p>
                The hash map already gave us X. X.prev identifies P; X.next
                identifies N.
              </p>
            </article>
            <article>
              <h3>Reconnect its neighbours</h3>
              <pre>
                <code>
                  {
                    "X.prev.next = X.next\nX.next.prev = X.prev\nX.prev = X.next = None"
                  }
                </code>
              </pre>
              <div className="dsa-pointer-chain">
                <span>P</span>
                <b>⇄</b>
                <span>N</span>
              </div>
              <p>
                A fixed number of pointer assignments detaches X. It can then be
                appended to another bucket’s tail.
              </p>
            </article>
          </div>
        </section>
        <section id="why-dsa" className="dsa-benefits">
          <div className="dsa-section-heading">
            <div>
              <span className="dsa-kicker">THE ENGINEERING PAYOFF</span>
              <h2>How DSA helped this project.</h2>
            </div>
          </div>
          <p>
            Without these structures, each request could require a scan to find
            a file, locate the least-used entry, or identify the oldest tied
            entry. CampusCache maintains that information as operations happen.
          </p>
          <div className="dsa-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Simple scan-based approach</th>
                  <th>CampusCache approach</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Find a file</td>
                  <td>Search up to n resident keys.</td>
                  <td>Key hash map → O(1) average lookup.</td>
                </tr>
                <tr>
                  <td>Detach a known node</td>
                  <td>
                    A singly linked list may need a traversal to find its
                    predecessor.
                  </td>
                  <td>prev / next links → O(1) removal.</td>
                </tr>
                <tr>
                  <td>Find lowest frequency</td>
                  <td>Compare all resident frequencies.</td>
                  <td>min_frequency → direct bucket lookup.</td>
                </tr>
                <tr>
                  <td>Break a frequency tie</td>
                  <td>Compare recency values among candidates.</td>
                  <td>Remove the first real node in the minimum bucket.</td>
                </tr>
                <tr>
                  <td>Return the full state</td>
                  <td>Visit every resident file.</td>
                  <td>Still O(n). A full snapshot must visit the nodes.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="dsa-complexities">
            <div>
              <code>GET</code>
              <strong>O(1) average</strong>
              <span>Lookup, detach, and promote.</span>
            </div>
            <div>
              <code>PUT</code>
              <strong>O(1) average</strong>
              <span>Update, or evict and insert.</span>
            </div>
            <div>
              <code>STATE</code>
              <strong>O(n)</strong>
              <span>Read every node, changing none.</span>
            </div>
            <div>
              <code>ENGINE SPACE</code>
              <strong>O(capacity)</strong>
              <span>Nodes, map entries, and buckets.</span>
            </div>
          </div>
          <p className="dsa-footnote">
            Hash-map operations are average O(1), not a worst-case guarantee.
            Visual snapshots, sorted bucket displays, and detailed explanations
            add traversal or sorting work; logs use additional memory. This
            project does not sort or scan the cache to perform core GET/PUT
            eviction decisions.
          </p>
        </section>
        <section className="dsa-code-map">
          <div className="dsa-section-heading">
            <div>
              <span className="dsa-kicker">FROM THE DIAGRAM TO YOUR CODE</span>
              <h2>Where it lives.</h2>
            </div>
          </div>
          <div className="dsa-source-grid">
            <article>
              <Code2 />
              <code>backend/engine.py</code>
              <p>
                <b>Node</b> stores values, frequency, recency, prev, and next.{" "}
                <b>LinkedList</b> implements append/remove with HEAD and TAIL
                sentinels.
              </p>
            </article>
            <article>
              <Braces />
              <code>Cache._touch()</code>
              <p>
                Detaches a node, increments frequency, appends to the next
                bucket, and advances the minimum pointer if its bucket becomes
                empty.
              </p>
            </article>
            <article>
              <Layers3 />
              <code>Cache.victim()</code>
              <p>
                Returns <code>buckets[min_frequency].head.next</code>.{" "}
                <b>execute()</b> applies the operation and updates the maps.
              </p>
            </article>
          </div>
          <div className="dsa-takeaway">
            <BookOpen size={23} />
            <p>
              <strong>Explain it to your judges:</strong> “The hash map finds
              the file. Frequency buckets identify the least-used group. Doubly
              linked lists keep recency order and let us move nodes without
              searching. Together, they give our cache average constant-time
              reads and writes.”
            </p>
          </div>
          <a className="dsa-return" href="/#simulator">
            Try these operations in the simulator
          </a>
        </section>
      </main>
      <footer className="dsa-footer">
        <span>CampusCache · DSA made visible.</span>
        <a href="/">Back to website</a>
      </footer>
    </div>
  );
}
