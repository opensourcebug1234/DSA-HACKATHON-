import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Box,
  Braces,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Code2,
  Command,
  Database,
  FileText,
  FlaskConical,
  HardDrive,
  Layers3,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  SkipForward,
  Terminal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import {
  api,
  Comparison,
  Event,
  Item,
  Metrics,
  Op,
  parseCommand,
  SAMPLE,
  Session,
  Snapshot,
  useSession,
} from "./api";
import "./styles.css";

const nav = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Live Simulator", icon: Terminal },
  { name: "Cache Explorer", icon: Layers3 },
  { name: "Workload Laboratory", icon: FlaskConical },
  { name: "Analytics", icon: BarChart3 },
  { name: "Algorithm Documentation", icon: BookOpen },
  { name: "Demonstration", icon: Play },
];
const number = (n: number) => n.toLocaleString();
function Button({
  children,
  variant = "",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string }) {
  return (
    <button className={`button ${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}
function Tag({
  children,
  tone = "",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={"tag " + tone}>{children}</span>;
}
function Empty({
  icon: Icon = Database,
  title,
  children,
}: {
  icon?: typeof Database;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={24} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function ErrorBanner({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  return message ? (
    <div role="alert" className="error-banner">
      <CircleHelp size={17} />
      <span>{message}</span>
      <button aria-label="Dismiss error" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  ) : null;
}
function MetricCards({ m }: { m: Metrics }) {
  return (
    <div className="metric-grid">
      {[
        {
          label: "Cache utilisation",
          value: `${m.capacity ? Math.round((m.size / m.capacity) * 100) : 0}`,
          suffix: "%",
          icon: HardDrive,
          detail: `${m.size} of ${m.capacity} slots occupied`,
          tone: "violet",
        },
        {
          label: "Cache hits",
          value: number(m.hits),
          icon: Zap,
          detail: `${number(m.hits + m.misses)} total read requests`,
          tone: "green",
        },
        {
          label: "Hit ratio",
          value: m.hit_ratio.toFixed(1),
          suffix: "%",
          icon: Activity,
          detail: "Successful reads / all reads",
          tone: "green",
        },
        {
          label: "Total evictions",
          value: number(m.evictions),
          icon: ArrowUpRight,
          detail: `${number(m.operations)} operations executed`,
          tone: "amber",
        },
      ].map((x) => (
        <div className="metric" key={x.label}>
          <div className="metric-label">
            {x.label}
            <x.icon size={17} />
          </div>
          <div className="metric-value">
            {x.value}
            <span>{x.suffix}</span>
          </div>
          <div className="metric-detail">
            <span className={"tiny-dot " + x.tone} />
            {x.detail}
          </div>
        </div>
      ))}
    </div>
  );
}
const chartStyle = {
  background: "#17171d",
  border: "1px solid #36363f",
  borderRadius: 8,
  color: "#eee",
  fontSize: 13,
};
function PerformanceChart({
  data,
  ratio = false,
}: {
  data: Snapshot;
  ratio?: boolean;
}) {
  return data.timeline.length ? (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data.timeline}
          margin={{ top: 12, right: 16, left: -22, bottom: 0 }}
        >
          <defs>
            <linearGradient id="hitsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#a78bfa" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="#27272e"
            strokeDasharray="3 4"
          />
          <XAxis
            dataKey="number"
            stroke="#72727e"
            tickLine={false}
            axisLine={false}
            fontSize={12}
            minTickGap={36}
          />
          <YAxis
            stroke="#72727e"
            tickLine={false}
            axisLine={false}
            fontSize={12}
            allowDecimals={false}
            domain={ratio ? [0, 100] : ["auto", "auto"]}
          />
          <Tooltip
            contentStyle={chartStyle}
            labelFormatter={(n) => `Operation ${n}`}
          />
          <Area
            type="monotone"
            dataKey={ratio ? "hit_ratio" : "hits"}
            name={ratio ? "Hit ratio (%)" : "Hits"}
            stroke="#a78bfa"
            fill="url(#hitsFill)"
            strokeWidth={2}
            isAnimationActive={false}
          />
          {!ratio && (
            <Area
              type="monotone"
              dataKey="misses"
              name="Misses"
              stroke="#e4ab65"
              fill="transparent"
              strokeWidth={2}
              isAnimationActive={false}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <Empty icon={Activity} title="Your performance story starts here">
      Execute an operation or load the campus workload.
    </Empty>
  );
}
function Distribution({ data }: { data: Snapshot }) {
  const buckets = Object.entries(data.buckets).map(([frequency, keys]) => ({
    frequency: `f = ${frequency}`,
    count: keys.length,
  }));
  return buckets.length ? (
    <div className="chart small-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={buckets}
          margin={{ top: 12, right: 16, left: -24, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="#27272e"
            strokeDasharray="3 4"
          />
          <XAxis
            dataKey="frequency"
            stroke="#72727e"
            tickLine={false}
            axisLine={false}
            fontSize={12}
          />
          <YAxis
            stroke="#72727e"
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            fontSize={12}
          />
          <Tooltip contentStyle={chartStyle} cursor={{ fill: "#ffffff05" }} />
          <Bar
            dataKey="count"
            name="Files"
            fill="#9e81f4"
            maxBarSize={40}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <Empty icon={Layers3} title="No frequency buckets yet">
      Insert files to see how access frequency groups them.
    </Empty>
  );
}
function CacheView({
  data,
  selected,
  onSelect,
  compact = false,
}: {
  data: Snapshot;
  selected?: string;
  onSelect?: (key: string) => void;
  compact?: boolean;
}) {
  const [localSelection, setLocalSelection] = useState("");
  const activeSelection = selected ?? localSelection;
  const localItem = !onSelect
    ? data.items.find((i) => i.key === localSelection)
    : undefined;
  const latest = data.history.at(-1);
  const max = Math.max(0, ...data.items.map((i) => i.frequency));
  return (
    <div className={"cache-view " + (compact ? "compact" : "")}>
      <div className="cache-legend">
        <span>
          <i className="legend-dot violet" />
          Recently accessed
        </span>
        <span>
          <i className="legend-dot green" />
          High frequency
        </span>
        <span>
          <i className="legend-dot amber" />
          Eviction candidate
        </span>
        <span className="mono">
          min_freq <b>{data.min_frequency}</b>
        </span>
      </div>
      {data.items.length ? (
        <div className="buckets">
          {Object.entries(data.buckets).map(([f, keys]) => (
            <div className="bucket" key={f}>
              <div className="bucket-label">
                <span className="mono">
                  f <span className="dim">=</span> {f}
                </span>
                <span>
                  {keys.length} {keys.length === 1 ? "file" : "files"}
                </span>
                {Number(f) === data.min_frequency && (
                  <Tag tone="amber">MIN</Tag>
                )}
              </div>
              <div className="bucket-items">
                <AnimatePresence mode="popLayout">
                  {keys.map((key, index) => {
                    const item = data.items.find((n) => n.key === key)!;
                    const recent = latest?.node?.key === key;
                    const victim =
                      Number(f) === data.min_frequency && index === 0;
                    return (
                      <motion.button
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.22 }}
                        layoutId={`cache-node-${key}`}
                        key={key}
                        onClick={() =>
                          onSelect
                            ? onSelect(key)
                            : setLocalSelection(
                                localSelection === key ? "" : key,
                              )
                        }
                        className={`cache-file ${recent ? "recent" : ""} ${victim ? "candidate" : ""} ${activeSelection === key ? "selected" : ""}`}
                        aria-label={`Inspect ${key}`}
                      >
                        <div className="file-top">
                          <FileText size={18} />
                          <span
                            className={
                              victim
                                ? "amber-text"
                                : item.frequency === max && max > 1
                                  ? "green-text"
                                  : "dim"
                            }
                          >
                            {victim ? (
                              <Clock3 size={13} />
                            ) : item.frequency === max && max > 1 ? (
                              <Zap size={13} />
                            ) : (
                              <span className="node-dot" />
                            )}
                          </span>
                        </div>
                        <strong>{key}</strong>
                        <span className="file-value">
                          value <b>{String(item.value)}</b>
                        </span>
                        <div className="file-meta">
                          <span>
                            freq <b>{item.frequency}</b>
                          </span>
                          <span>
                            order <b>{item.recency}</b>
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty title="A clean slate. Ready to cache.">
          Use PUT to insert your first file, or load a sample workload.
        </Empty>
      )}
      {localItem && (
        <div className="inline-node-inspector">
          <FileText size={15} />
          <strong>{localItem.key}</strong>
          <span>Value: {String(localItem.value)}</span>
          <span>Frequency: {localItem.frequency}</span>
          <span>Access order: {localItem.recency}</span>
          <button
            aria-label="Close selected node"
            onClick={() => setLocalSelection("")}
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div className="cache-footer">
        <span>
          <Database size={14} />
          {data.items.length} cached files
        </span>
        <span>
          LRU <span className="line-arrow">⟶</span> MRU within each bucket
        </span>
        <span className="mono">O(1) GET / PUT</span>
      </div>
    </div>
  );
}
function Decision({ event }: { event?: Event }) {
  if (!event?.explanation || !event.evicted)
    return (
      <Empty icon={ShieldCheck} title="Every eviction has a reason">
        When the cache fills up, the decision trace appears here.
      </Empty>
    );
  return (
    <div className="decision">
      <div className="decision-summary">
        <span className="decision-icon">
          <ArrowUpRight size={21} />
        </span>
        <div>
          <span className="eyebrow">EVICTED AT OPERATION {event.number}</span>
          <h3>{event.evicted.key}</h3>
        </div>
        <Tag tone="amber">
          {event.explanation.tie ? "LRU tie-break" : "Lowest frequency"}
        </Tag>
      </div>
      <div className="trace">
        <div>
          <span>1</span>
          <section>
            <strong>Find the lowest frequency</strong>
            <p>
              Minimum access count is {event.evicted.frequency}.
              Higher-frequency files are protected.
            </p>
          </section>
        </div>
        <div>
          <span>2</span>
          <section>
            <strong>
              {event.explanation.tie
                ? "Resolve the tie with recency"
                : "Select the candidate"}
            </strong>
            <p>{event.explanation.reason}</p>
          </section>
        </div>
        <div>
          <span>
            <Check size={12} />
          </span>
          <section>
            <strong>Make room for {event.key}</strong>
            <p>
              The new file enters frequency bucket 1 as its most recent member.
            </p>
          </section>
        </div>
      </div>
      <div className="candidate-list">
        {event.explanation.candidates.map((i) => (
          <div
            className={i.key === event.evicted?.key ? "victim" : ""}
            key={i.key}
          >
            <span>
              {i.key === event.evicted?.key ? (
                <Trash2 size={13} />
              ) : (
                <ShieldCheck size={13} />
              )}{" "}
              {i.key}
            </span>
            <span>
              f {i.frequency} · order {i.recency}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
function History({ session }: { session: Session }) {
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Event[]>([]);
  const [total, setTotal] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session.id) return;
    let live = true;
    api<{ events: Event[]; total: number }>(
      `/sessions/${session.id}/history?op=${filter}&q=${encodeURIComponent(q)}&offset=${page * 20}&limit=20`,
    )
      .then((r) => {
        if (live) {
          setRows(r.events);
          setTotal(r.total);
          setError("");
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [session.id, session.data?.metrics.operations, filter, q, page]);
  useEffect(() => {
    if (session.data?.metrics.operations === 0) {
      setPage(0);
      setExpanded(null);
    }
  }, [session.data?.metrics.operations]);
  return (
    <Panel
      title="Operation history"
      subtitle="A complete, inspectable trail of your simulation."
      action={<Tag>{number(session.data?.metrics.operations || 0)} events</Tag>}
    >
      <div className="history-tools">
        <div className="segmented">
          {["", "GET", "PUT", "STATE"].map((f) => (
            <button
              className={filter === f ? "active" : ""}
              onClick={() => {
                setFilter(f);
                setPage(0);
              }}
              key={f}
            >
              {f || "All operations"}
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={15} />
          <input
            aria-label="Search operation keys"
            placeholder="Search by file key…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
      </div>
      {error && <ErrorBanner message={error} onClose={() => setError("")} />}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>SEQUENCE</th>
              <th>OPERATION</th>
              <th>FILE KEY</th>
              <th>RESULT</th>
              <th>EVICTED</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <React.Fragment key={e.number}>
                <tr
                  onClick={() =>
                    setExpanded(expanded === e.number ? null : e.number)
                  }
                  tabIndex={0}
                  onKeyDown={(k) => {
                    if (k.key === "Enter")
                      setExpanded(expanded === e.number ? null : e.number);
                  }}
                  aria-expanded={expanded === e.number}
                >
                  <td className="mono dim">
                    #{String(e.number).padStart(4, "0")}
                  </td>
                  <td>
                    <Tag tone={e.op === "GET" ? "violet" : ""}>{e.op}</Tag>
                  </td>
                  <td className="mono">{e.key || "—"}</td>
                  <td>
                    <span
                      className={
                        e.hit === true
                          ? "green-text"
                          : e.hit === false
                            ? "amber-text"
                            : "secondary"
                      }
                    >
                      {e.hit !== null && <span className="inline-dot" />}
                      {e.result}
                    </span>
                  </td>
                  <td className="mono dim">{e.evicted?.key || "—"}</td>
                  <td>
                    <ChevronDown size={14} />
                  </td>
                </tr>
                {expanded === e.number && (
                  <tr className="detail-row">
                    <td colSpan={6}>
                      <div>
                        <strong>
                          {e.op === "STATE"
                            ? "Snapshot recorded without changing frequencies or recency."
                            : e.node
                              ? `${e.key}: value ${String(e.node.value)}, frequency ${e.node.frequency}, access order ${e.node.recency}.`
                              : e.hit === false
                                ? "Key was absent. GET did not insert a file."
                                : e.result}
                        </strong>
                        {e.explanation && <p>{e.explanation.reason}</p>}
                        {e.op === "STATE" && (
                          <pre>{JSON.stringify(e.value, null, 2)}</pre>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <div className="table-empty">
          {q || filter
            ? "No operations match these filters."
            : "No operations yet. Your first command will appear here."}
        </div>
      )}
      <div className="table-footer">
        <span>
          {total ? `${page * 20 + 1}–${Math.min(total, (page + 1) * 20)}` : "0"}{" "}
          of {number(total)} events
        </span>
        <div>
          <Button
            aria-label="Previous history page"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={14} />
          </Button>
          <Button
            aria-label="Next history page"
            disabled={(page + 1) * 20 >= total}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={14} />
          </Button>
        </div>
      </div>
    </Panel>
  );
}
function Overview({
  session,
  navigate,
  select,
}: {
  session: Session;
  navigate: (p: string) => void;
  select: (k: string) => void;
}) {
  const d = session.data!;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR CACHE, UNDER THE MICROSCOPE</div>
          <h1>
            Cache overview<span className="title-dot">.</span>
          </h1>
          <p>A real-time look at what stays, what goes, and why.</p>
        </div>
        <div className="heading-actions">
          <Button
            disabled={session.busy}
            onClick={() => session.execute(SAMPLE)}
          >
            <Plus size={16} />
            Load sample workload
          </Button>
          <Button variant="primary" onClick={() => navigate("Live Simulator")}>
            <Terminal size={16} />
            Open simulator
          </Button>
        </div>
      </div>
      <MetricCards m={d.metrics} />
      <div className="grid-main">
        <Panel
          title="Cache performance"
          subtitle="Cumulative read outcomes across your simulation."
          action={
            <div className="chart-key">
              <span>
                <i className="legend-dot violet" />
                Hits
              </span>
              <span>
                <i className="legend-dot amber" />
                Misses
              </span>
            </div>
          }
        >
          <PerformanceChart data={d} />
          <div className="chart-bottom">
            <span>OPERATION SEQUENCE</span>
            <span>
              {number(d.metrics.hits)} hits <b> / </b>
              {number(d.metrics.misses)} misses
            </span>
          </div>
        </Panel>
        <Panel
          title="Frequency distribution"
          subtitle="How often your cached files are accessed."
          action={<Layers3 size={17} className="dim" />}
        >
          <Distribution data={d} />
          <div className="chart-bottom">
            <span>ACCESS FREQUENCY</span>
            <span>{Object.keys(d.buckets).length} active buckets</span>
          </div>
        </Panel>
      </div>
      <Panel
        title="Inside your cache"
        subtitle="Files grouped by frequency. Least recent comes first."
        action={
          <Button variant="text" onClick={() => navigate("Cache Explorer")}>
            Explore structures <ArrowUpRight size={15} />
          </Button>
        }
      >
        <CacheView data={d} onSelect={select} compact />
      </Panel>
      <div className="grid-main">
        <Panel
          title="Latest eviction decision"
          subtitle="Transparent by design. Every replacement, explained."
          action={<Tag tone="violet">LFU + LRU</Tag>}
        >
          <Decision event={d.evictions.at(-1)} />
        </Panel>
        <Panel
          title="Memory allocation"
          subtitle="Each file occupies one cache slot."
        >
          <div className="allocation-number">
            {d.metrics.size}
            <span> / {d.metrics.capacity} slots</span>
          </div>
          <div className="slot-grid">
            {Array.from({ length: d.metrics.capacity }, (_, i) => (
              <span
                title={`Slot ${i + 1}: ${d.items[i]?.key || "available"}`}
                className={i < d.metrics.size ? "filled" : ""}
                key={i}
              />
            ))}
          </div>
          <div className="allocation-legend">
            <span>
              <i className="legend-dot violet" />
              Occupied {d.metrics.size}
            </span>
            <span>
              <i className="legend-dot neutral" />
              Available {d.metrics.capacity - d.metrics.size}
            </span>
          </div>
          <div className="insight">
            <ShieldCheck size={18} />
            <p>
              <strong>Smarter retention, constant-time access.</strong>{" "}
              Frequently used files stay protected. Recency decides when
              frequencies tie.
            </p>
          </div>
        </Panel>
      </div>
      <History session={session} />
    </>
  );
}
function Simulator({
  session,
  select,
}: {
  session: Session;
  select: (k: string) => void;
}) {
  const d = session.data!;
  const [capacity, setCapacity] = useState(d.metrics.capacity);
  const [op, setOp] = useState<Op["op"]>("PUT");
  const [key, setKey] = useState("DSA.pdf");
  const [value, setValue] = useState("128");
  const [command, setCommand] = useState("");
  const [validation, setValidation] = useState("");
  async function run(raw?: string) {
    try {
      let operation: Op;
      if (raw !== undefined) operation = parseCommand(raw);
      else if (op === "STATE") operation = { op };
      else {
        if (!key.trim()) throw new Error("Enter a file key.");
        if (op === "PUT" && !value.trim())
          throw new Error("Enter a file value.");
        let v;
        try {
          v = JSON.parse(value);
        } catch {
          v = value;
        }
        operation = {
          op,
          key: key.trim(),
          ...(op === "PUT" ? { value: v } : {}),
        };
      }
      setValidation("");
      const result = await session.execute([operation]);
      if (result) setCommand("");
    } catch (e) {
      setValidation((e as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">THE ENGINE ROOM</div>
          <h1>
            Live simulator<span className="title-dot">.</span>
          </h1>
          <p>Execute a command. Watch the algorithm think.</p>
        </div>
        <Button disabled={session.busy} onClick={() => session.execute(SAMPLE)}>
          <Plus size={16} />
          Load sample workload
        </Button>
      </div>
      <div className="sim-config">
        <div>
          <Settings2 size={18} />
          <strong>Cache configuration</strong>
          <Tag tone="violet">LFU + LRU</Tag>
        </div>
        <div>
          <label htmlFor="capacity">Capacity</label>
          <input
            id="capacity"
            type="number"
            min="0"
            max="200"
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
          />
          <span className="dim">slots</span>
          <Button
            disabled={
              session.busy ||
              !Number.isInteger(capacity) ||
              capacity < 0 ||
              capacity > 200
            }
            onClick={() => session.reset(capacity)}
          >
            Initialise cache
          </Button>
        </div>
      </div>
      <div className="sim-layout">
        <div className="stack">
          <Panel
            title="Operation console"
            subtitle="Direct access to your cache engine."
            action={<Terminal size={17} className="dim" />}
          >
            <form
              className="operation-form"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              <div className="segmented">
                {(["PUT", "GET", "STATE"] as const).map((o) => (
                  <button
                    type="button"
                    key={o}
                    className={o === op ? "active" : ""}
                    onClick={() => setOp(o)}
                  >
                    {o}
                  </button>
                ))}
              </div>
              {op !== "STATE" && (
                <label>
                  File key
                  <input
                    value={key}
                    maxLength={100}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="e.g. DSA.pdf"
                  />
                </label>
              )}
              {op === "PUT" && (
                <label>
                  Value
                  <input
                    value={value}
                    maxLength={1000}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder="e.g. 128"
                  />
                </label>
              )}
              {op === "STATE" && (
                <p className="secondary">
                  Read the current contents without changing frequency or
                  recency.
                </p>
              )}
              <Button variant="primary" disabled={session.busy}>
                <Play size={15} />
                Execute {op}
              </Button>
            </form>
          </Panel>
          <div className="terminal">
            <div className="terminal-bar">
              <span>
                <span />
                <span />
                <span />
              </span>
              <span>campuscache — console</span>
              <Command size={13} />
            </div>
            <div className="terminal-output">
              {d.history.slice(-5).map((e) => (
                <div key={e.number}>
                  <div>
                    <span className="purple-text">❯ </span>
                    {e.op}
                    {e.op === "STATE"
                      ? ""
                      : `(${e.key}${e.op === "PUT" ? `, ${String(e.value)}` : ""})`}
                  </div>
                  <span className={e.hit === false ? "amber-text" : "dim"}>
                    {e.result}
                    {e.node ? ` · f=${e.node.frequency}` : ""}
                    {e.evicted ? ` · evicted ${e.evicted.key}` : ""}
                  </span>
                </div>
              ))}
              {!d.history.length && (
                <span className="dim">Ready. Try PUT(DSA, 100)</span>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(command);
              }}
            >
              <span className="purple-text">❯</span>
              <input
                aria-label="Terminal command"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Type a command…"
                autoComplete="off"
              />
              <button
                aria-label="Run terminal command"
                disabled={session.busy || !command.trim()}
              >
                <CornerEnter />
              </button>
            </form>
          </div>
        </div>
        <div className="stack">
          <Panel
            title="Live cache state"
            subtitle={`${d.metrics.size} / ${d.metrics.capacity} slots · ${d.metrics.operations} operations`}
            action={<Tag tone="green">Live state</Tag>}
          >
            <CacheView data={d} onSelect={select} />
          </Panel>
          <Panel
            title="Eviction decision trace"
            action={<Tag>Explainable engine</Tag>}
          >
            <Decision event={d.evictions.at(-1)} />
          </Panel>
        </div>
      </div>
      <ErrorBanner message={validation} onClose={() => setValidation("")} />
      <History session={session} />
    </>
  );
}
function CornerEnter() {
  return <span aria-hidden="true">↵</span>;
}
function Explorer({
  session,
  selected,
  setSelected,
}: {
  session: Session;
  selected: string;
  setSelected: (s: string) => void;
}) {
  const d = session.data!;
  const node = d.items.find((i) => i.key === selected);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BEYOND THE BLACK BOX</div>
          <h1>
            Cache explorer<span className="title-dot">.</span>
          </h1>
          <p>Follow a key through the structures that make O(1) possible.</p>
        </div>
        <Tag tone="violet">Interactive data structures</Tag>
      </div>
      <div className="structure-top">
        <div>
          <Braces size={22} />
          <strong>HashMap</strong>
          <span>Key → node reference</span>
          <Tag>O(1) lookup</Tag>
        </div>
        <div>
          <Layers3 size={22} />
          <strong>Frequency buckets</strong>
          <span>Frequency → doubly linked list</span>
          <Tag>O(1) promotion</Tag>
        </div>
        <div>
          <ArrowDownToLine size={22} />
          <strong>Minimum frequency</strong>
          <span className="mono">min_freq = {d.min_frequency}</span>
          <Tag>O(1) victim lookup</Tag>
        </div>
      </div>
      <div className="explorer-layout">
        <Panel
          title="Key → node index"
          subtitle="Select a key to trace its references."
        >
          <div className="hashmap">
            {d.items.map((i, n) => (
              <button
                key={i.key}
                className={selected === i.key ? "active" : ""}
                onClick={() => setSelected(i.key)}
              >
                <span>{i.key}</span>
                <span>→</span>
                <span className="mono">Node {n + 1}</span>
              </button>
            ))}
            {!d.items.length && (
              <Empty title="The index is empty">
                Insert a file in the simulator.
              </Empty>
            )}
          </div>
        </Panel>
        <Panel
          title="Doubly linked frequency lists"
          subtitle="HEAD is least recent. TAIL is most recent."
        >
          <div className="linked-buckets">
            {Object.entries(d.buckets).map(([f, keys]) => (
              <div key={f}>
                <div className="linked-title">
                  <Tag tone="violet">frequency {f}</Tag>
                  {Number(f) === d.min_frequency && (
                    <span className="amber-text">← min_freq</span>
                  )}
                </div>
                <div className="linked-list">
                  <span>HEAD</span>
                  <span>⇄</span>
                  {keys.map((k) => (
                    <React.Fragment key={k}>
                      <button
                        onClick={() => setSelected(k)}
                        className={selected === k ? "active" : ""}
                      >
                        {k}
                        <small>prev / next</small>
                      </button>
                      <span>⇄</span>
                    </React.Fragment>
                  ))}
                  <span>TAIL</span>
                </div>
              </div>
            ))}
            {!d.items.length && (
              <Empty title="No linked lists yet">
                Frequency buckets are created as files arrive.
              </Empty>
            )}
          </div>
        </Panel>
      </div>
      {node && (
        <Panel
          title={`Node inspector · ${node.key}`}
          action={
            <Button variant="text" onClick={() => setSelected("")}>
              <X size={15} />
              Clear selection
            </Button>
          }
        >
          <div className="node-inspector">
            {Object.entries(node).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{String(v)}</strong>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <Panel
        title="Cache contents"
        subtitle="Selecting a file highlights its node in both structures."
      >
        <CacheView data={d} selected={selected} onSelect={setSelected} />
      </Panel>
      <div className="explanation-grid">
        <div>
          <Tag tone="green">GET · O(1)</Tag>
          <h3>Find. Promote. Relink.</h3>
          <p>
            The hash map locates the node. Its pointers detach it from the old
            bucket and append it to the next bucket’s tail. If the minimum
            bucket empties, the pointer advances.
          </p>
        </div>
        <div>
          <Tag tone="violet">PUT · O(1)</Tag>
          <h3>Update or make room.</h3>
          <p>
            Existing keys count as an access. New keys enter frequency 1. At
            capacity, the head of the minimum bucket is removed first.
          </p>
        </div>
        <div>
          <Tag tone="amber">STATE · O(n)</Tag>
          <h3>Observe without touching.</h3>
          <p>
            A snapshot visits each node once. No pointer, frequency, or access
            order changes. Visualisation and decision explanations also take
            O(n).
          </p>
        </div>
      </div>
    </>
  );
}
const patterns = [
  "Sequential Access",
  "Random Access",
  "Frequently Accessed Files",
  "Repeated Hot Files",
  "Cyclic Access",
  "Custom Workload",
];
const patternDescriptions: Record<string, string> = {
  "Sequential Access":
    "New files arrive in order, followed by a read. Little reuse rewards simple policies.",
  "Random Access":
    "Uniform random keys with a 30% write rate. A reproducible baseline using seed 42.",
  "Frequently Accessed Files":
    "80% of requests target a smaller working set. Explore frequency-based retention.",
  "Repeated Hot Files":
    "Up to three hot files dominate, with occasional cold-file requests.",
  "Cyclic Access":
    "A working set twice the cache size loops through write/read pairs.",
  "Custom Workload":
    "One command per line. Use PUT(key, value), GET(key), and STATE.",
};
function Laboratory() {
  const session = useSession(8);
  const [pattern, setPattern] = useState(patterns[3]);
  const [capacity, setCapacity] = useState(8);
  const [count, setCount] = useState(100);
  const [custom, setCustom] = useState(
    "PUT(A, 100)\nPUT(B, 200)\nGET(A)\nPUT(C, 300)\nGET(B)",
  );
  const [queue, setQueue] = useState<Op[]>([]);
  const [cursor, setCursor] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(5);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [comparison, setComparison] = useState<Comparison[]>([]);
  const invalidate = () => {
    setRunning(false);
    setQueue([]);
    setCursor(0);
    setComparison([]);
  };
  async function prepare() {
    setRunning(false);
    setLoading(true);
    setError("");
    try {
      if (!Number.isInteger(capacity) || capacity < 0 || capacity > 200)
        throw new Error("Capacity must be an integer from 0 to 200.");
      if (!Number.isInteger(count) || count < 1 || count > 12000)
        throw new Error("Choose between 1 and 12,000 operations.");
      const ops =
        pattern === "Custom Workload"
          ? custom
              .split("\n")
              .filter((l) => l.trim())
              .map((line, i) => {
                try {
                  return parseCommand(line);
                } catch (e) {
                  throw new Error(`Line ${i + 1}: ${(e as Error).message}`);
                }
              })
          : (
              await api<{ operations: Op[] }>("/workloads", {
                pattern,
                capacity,
                count,
                seed: 42,
              })
            ).operations;
      if (!ops.length || ops.length > 12000)
        throw new Error("Supply 1–12,000 commands.");
      const reset = await session.reset(capacity);
      if (!reset) throw new Error("Could not reset the laboratory session.");
      setQueue(ops);
      setCursor(0);
      setComparison([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  async function step(amount = 1) {
    if (cursor >= queue.length || session.busy) return;
    const next = queue.slice(cursor, cursor + amount);
    const result = await session.execute(next);
    if (result) setCursor((c) => c + next.length);
    else setRunning(false);
  }
  useEffect(() => {
    if (!running || session.busy) return;
    if (cursor >= queue.length) {
      setRunning(false);
      return;
    }
    const timer = setTimeout(
      () => step(speed === 1000 ? 100 : 1),
      speed === 1000 ? 100 : 1000 / speed,
    );
    return () => clearTimeout(timer);
  }, [running, cursor, session.busy, speed, queue]);
  async function compare() {
    setLoading(true);
    setError("");
    try {
      const r = await api<{ results: Comparison[] }>("/compare", {
        capacity,
        operations: queue,
      });
      setComparison(r.results);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const best = comparison.length
    ? Math.max(...comparison.map((c) => c.hit_ratio))
    : 0;
  const winners = comparison
    .filter((c) => c.hit_ratio === best)
    .map((c) => (c.policy === "LFU" ? "LFU + LRU" : c.policy));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PUT YOUR ASSUMPTIONS TO THE TEST</div>
          <h1>
            Workload laboratory<span className="title-dot">.</span>
          </h1>
          <p>One workload. Three strategies. Evidence over intuition.</p>
        </div>
        <Tag tone="violet">
          <FlaskConical size={13} />
          Isolated lab session
        </Tag>
      </div>
      <ErrorBanner
        message={error || session.error}
        onClose={() => {
          setError("");
          session.setError("");
        }}
      />
      <div className="lab-layout">
        <Panel
          title="Design your experiment"
          subtitle="Deterministic workloads. Reproducible results."
        >
          <div className="lab-form">
            <label>
              Access pattern
              <select
                value={pattern}
                disabled={running || loading || session.busy}
                onChange={(e) => {
                  setPattern(e.target.value);
                  invalidate();
                }}
              >
                {patterns.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <p className="pattern-description">
              {patternDescriptions[pattern]}
            </p>
            <div className="two-inputs">
              <label>
                Cache capacity
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={capacity}
                  disabled={running || loading || session.busy}
                  onChange={(e) => {
                    setCapacity(Number(e.target.value));
                    invalidate();
                  }}
                />
              </label>
              <label>
                Operations
                <input
                  type="number"
                  min="1"
                  max="12000"
                  value={count}
                  disabled={
                    running ||
                    loading ||
                    session.busy ||
                    pattern === "Custom Workload"
                  }
                  onChange={(e) => {
                    setCount(Number(e.target.value));
                    invalidate();
                  }}
                />
              </label>
            </div>
            {pattern === "Custom Workload" && (
              <label>
                Commands
                <textarea
                  rows={7}
                  value={custom}
                  disabled={running || loading || session.busy}
                  onChange={(e) => {
                    setCustom(e.target.value);
                    invalidate();
                  }}
                  spellCheck={false}
                />
              </label>
            )}
            <Button
              variant="primary"
              disabled={loading || session.busy || !session.id || running}
              onClick={prepare}
            >
              {loading ? (
                <LoaderCircle size={16} className="spin" />
              ) : (
                <FlaskConical size={16} />
              )}
              Prepare workload
            </Button>
            <div className="lab-note">
              <CircleHelp size={15} />
              <span>
                GET misses never insert files. PUTs are explicit. All policies
                receive exactly the same commands.
              </span>
            </div>
          </div>
        </Panel>
        <div className="stack">
          <Panel
            title="Playback controls"
            subtitle={
              queue.length
                ? `${number(queue.length)} commands prepared · seed 42`
                : "Prepare a workload to begin."
            }
            action={
              <Tag tone={running ? "green" : ""}>
                {running
                  ? "Running"
                  : cursor === queue.length && queue.length
                    ? "Complete"
                    : cursor
                      ? "Paused"
                      : "Ready"}
              </Tag>
            }
          >
            <div className="playback">
              <div className="progress-caption">
                <strong>
                  {number(cursor)}
                  <span> / {number(queue.length)}</span>
                </strong>
                <span>
                  {queue.length ? Math.round((cursor / queue.length) * 100) : 0}
                  % complete
                </span>
              </div>
              <div className="progress-track">
                <span
                  style={{
                    width: `${queue.length ? (cursor / queue.length) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="playback-buttons">
                <Button
                  variant="primary"
                  disabled={!queue.length || cursor === queue.length || loading}
                  onClick={() => setRunning(!running)}
                >
                  {running ? <Pause size={16} /> : <Play size={16} />}{" "}
                  {running ? "Pause" : "Run"}
                </Button>
                <Button
                  disabled={
                    running ||
                    session.busy ||
                    !queue.length ||
                    cursor === queue.length ||
                    loading
                  }
                  onClick={() => step()}
                >
                  <SkipForward size={16} />
                  Step
                </Button>
                <Button
                  disabled={running || session.busy || !queue.length || loading}
                  onClick={async () => {
                    if (await session.reset(capacity)) setCursor(0);
                  }}
                >
                  <RotateCcw size={15} />
                  Replay
                </Button>
                <select
                  aria-label="Playback speed"
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                >
                  <option value={1}>1 op / sec</option>
                  <option value={5}>5 ops / sec</option>
                  <option value={20}>20 ops / sec</option>
                  <option value={1000}>1,000 ops / sec</option>
                </select>
              </div>
              <div className="next-command">
                <span>NEXT COMMAND</span>
                <code>
                  {queue[cursor]
                    ? `${queue[cursor].op}(${queue[cursor].key || ""}${queue[cursor].op === "PUT" ? `, ${queue[cursor].value}` : ""})`
                    : queue.length
                      ? "Workload complete."
                      : "Waiting for a workload…"}
                </code>
              </div>
            </div>
          </Panel>
          {session.data && (
            <Panel
              title="Experimental cache"
              action={
                <span className="secondary">
                  {session.data.metrics.hit_ratio.toFixed(1)}% hit ratio
                </span>
              }
            >
              <CacheView data={session.data} />
            </Panel>
          )}
        </div>
      </div>
      <Panel
        title="Policy comparison"
        subtitle="The complete prepared workload, evaluated independently at the same capacity."
        action={
          <Button
            disabled={!queue.length || loading || running || session.busy}
            onClick={compare}
          >
            <BarChart3 size={16} />
            Compare all policies
          </Button>
        }
      >
        {comparison.length ? (
          <>
            <div className="comparison-cards">
              {comparison.map((c) => (
                <div
                  key={c.policy}
                  className={c.hit_ratio === best ? "winner" : ""}
                >
                  <div>
                    <h3>{c.policy === "LFU" ? "LFU + LRU" : c.policy}</h3>
                    {c.hit_ratio === best && (
                      <Tag tone="green">
                        {winners.length > 1 ? "Joint best" : "Best hit ratio"}
                      </Tag>
                    )}
                  </div>
                  <strong>
                    {c.hit_ratio.toFixed(1)}
                    <span>%</span>
                  </strong>
                  <span className="dim">hit ratio</span>
                  <dl>
                    <div>
                      <dt>Hits</dt>
                      <dd>{number(c.hits)}</dd>
                    </div>
                    <div>
                      <dt>Misses</dt>
                      <dd>{number(c.misses)}</dd>
                    </div>
                    <div>
                      <dt>Evictions</dt>
                      <dd>{number(c.evictions)}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
            <div className="comparison-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparison}>
                  <CartesianGrid vertical={false} stroke="#27272e" />
                  <XAxis
                    dataKey="policy"
                    stroke="#82828e"
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#82828e" tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={chartStyle}
                    cursor={{ fill: "#ffffff05" }}
                  />
                  <Legend />
                  <Bar dataKey="hits" fill="#a78bfa" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="misses" fill="#e4ab65" radius={[3, 3, 0, 0]} />
                  <Bar
                    dataKey="evictions"
                    fill="#697084"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="comparison-insight">
              <ShieldCheck size={21} />
              <div>
                <strong>
                  {winners.length === 3
                    ? "All three policies tied on hit ratio."
                    : `${winners.join(" and ")} ${winners.length > 1 ? "achieved the joint highest" : "achieved the highest"} hit ratio.`}
                </strong>
                <p>
                  {winners.length === 3
                    ? "This access pattern did not produce a hit-ratio advantage for any policy. Check eviction counts before drawing broader conclusions."
                    : winners.includes("LFU + LRU")
                      ? "Frequency-based retention preserved useful files for this sequence. LFU favors repeated accesses; LRU resolves equal counts."
                      : winners.includes("LRU")
                        ? "Recent access was a useful signal for this sequence. LRU adapts when the active working set changes."
                        : "Insertion order performed well for this sequence. Frequency and recency did not improve the measured hit ratio."}{" "}
                  This result applies to this workload, not every access
                  pattern.
                </p>
              </div>
            </div>
          </>
        ) : (
          <Empty icon={BarChart3} title="Let the policies compete">
            Prepare a workload, then compare FIFO, LRU, and LFU + LRU.
          </Empty>
        )}
      </Panel>
      {session.data && (
        <Panel title="Latest laboratory eviction">
          <Decision event={session.data.evictions.at(-1)} />
        </Panel>
      )}
    </>
  );
}
function Analytics({ session }: { session: Session }) {
  const d = session.data!;
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          { exported_at: new Date().toISOString(), ...d },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "campuscache-analytics.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MEASURE WHAT MATTERS</div>
          <h1>
            Performance analytics<span className="title-dot">.</span>
          </h1>
          <p>
            Real outcomes from your current simulation. No synthetic metrics.
          </p>
        </div>
        <Button onClick={download}>
          <ArrowDownToLine size={16} />
          Export snapshot
        </Button>
      </div>
      <MetricCards m={d.metrics} />
      <div className="three-stats">
        <div>
          <span>Cache capacity</span>
          <strong>
            {d.metrics.capacity}
            <small>slots</small>
          </strong>
        </div>
        <div>
          <span>Cache misses</span>
          <strong>
            {number(d.metrics.misses)}
            <small>read requests</small>
          </strong>
        </div>
        <div>
          <span>Total operations</span>
          <strong>
            {number(d.metrics.operations)}
            <small>GET + PUT + STATE</small>
          </strong>
        </div>
      </div>
      <div className="grid-main">
        <Panel
          title="Hit ratio over time"
          subtitle="Cumulative successful reads, expressed as a percentage."
        >
          <PerformanceChart data={d} ratio />
        </Panel>
        <Panel
          title="Frequency distribution"
          subtitle="Current resident files per bucket."
        >
          <Distribution data={d} />
        </Panel>
      </div>
      <Panel
        title="Cache utilisation over time"
        subtitle="Occupied slots after each sampled operation."
      >
        {d.timeline.length ? (
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={d.timeline}
                margin={{ left: -20, right: 20, top: 16 }}
              >
                <CartesianGrid vertical={false} stroke="#27272e" />
                <XAxis
                  dataKey="number"
                  stroke="#72727e"
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, Math.max(1, d.metrics.capacity)]}
                  allowDecimals={false}
                  stroke="#72727e"
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={chartStyle} />
                <Area
                  dataKey="size"
                  name="Occupied slots"
                  stroke="#a78bfa"
                  fill="#a78bfa20"
                  isAnimationActive={false}
                />
                <Area
                  dataKey="capacity"
                  name="Capacity"
                  stroke="#6f7080"
                  strokeDasharray="4 4"
                  fill="transparent"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty title="No utilisation data yet">
            Run a simulation to start measuring.
          </Empty>
        )}
      </Panel>
      <Panel
        title="Eviction timeline"
        subtitle="Most recent 40 replacements, with the exact decision retained."
      >
        {d.evictions.length ? (
          <div className="eviction-timeline">
            {[...d.evictions].reverse().map((e) => (
              <div key={e.number}>
                <span className="timeline-marker" />
                <div>
                  <span className="eyebrow">OPERATION #{e.number}</span>
                  <h3>
                    <span>{e.evicted?.key}</span> replaced by {e.key}
                  </h3>
                  <p>{e.explanation?.reason}</p>
                </div>
                <Tag tone="amber">
                  {e.explanation?.tie ? "LRU tie-break" : "LFU eviction"}
                </Tag>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon={Clock3} title="No files have been evicted">
            Replacements appear when a new file enters a full cache.
          </Empty>
        )}
      </Panel>
      <p className="footnote">
        Hit ratio counts GET requests only. PUT updates count as accesses for
        frequency, but are not read hits. Charts sample long runs; aggregate
        metrics include every operation. Exports include the latest 200 events
        and 40 eviction traces.
      </p>
    </>
  );
}
const demoSteps = [
  {
    title: "Start with a clean cache",
    description:
      "Three slots, no files. The minimum frequency is 0 until the first insertion.",
    ops: [] as Op[],
  },
  {
    title: "Give the cache three files",
    description:
      "A, B, and C each enter frequency 1. A was inserted first, so it is the least recent file.",
    ops: [
      { op: "PUT", key: "A", value: 100 },
      { op: "PUT", key: "B", value: 200 },
      { op: "PUT", key: "C", value: 300 },
    ] as Op[],
  },
  {
    title: "Make A a frequent visitor",
    description:
      "Two GET(A) requests move A from frequency 1 to frequency 3. A is now protected from lower-frequency eviction.",
    ops: [
      { op: "GET", key: "A" },
      { op: "GET", key: "A" },
    ] as Op[],
  },
  {
    title: "Access B once",
    description:
      "GET(B) promotes B to frequency 2. C remains at frequency 1, the minimum bucket.",
    ops: [{ op: "GET", key: "B" }] as Op[],
  },
  {
    title: "A new file needs a home",
    description:
      "PUT(D, 400) finds a full cache. C has the lowest frequency, so it is evicted. D enters frequency 1.",
    ops: [{ op: "PUT", key: "D", value: 400 }] as Op[],
  },
  {
    title: "Frequency first. Recency second.",
    description:
      "A stays with frequency 3, B stays with frequency 2, and D is new at frequency 1. LFU protects frequent files. If minimum-frequency files tie, the least recently accessed one leaves.",
    ops: [] as Op[],
  },
];
function Demo() {
  const session = useSession(3);
  const [step, setStep] = useState(0);
  async function go(target: number) {
    const result = await session.reset(3);
    if (!result) return;
    const ops = demoSteps.slice(0, target + 1).flatMap((s) => s.ops);
    if (ops.length && !(await session.execute(ops))) return;
    setStep(target);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A THREE-MINUTE SYSTEMS TOUR</div>
          <h1>
            Meet your cache<span className="title-dot">.</span>
          </h1>
          <p>
            Follow six steps from an empty cache to an explainable eviction.
          </p>
        </div>
        <Tag tone="violet">Guided demonstration</Tag>
      </div>
      <ErrorBanner
        message={session.error}
        onClose={() => session.setError("")}
      />
      <div className="demo-progress">
        {demoSteps.map((s, i) => (
          <button
            disabled={session.busy || !session.id}
            key={s.title}
            className={i === step ? "active" : i < step ? "done" : ""}
            onClick={() => go(i)}
          >
            <span>{i < step ? <Check size={15} /> : i + 1}</span>
            <span>
              {
                [
                  "Initialise",
                  "Insert A, B, C",
                  "Access A × 2",
                  "Access B",
                  "Insert D",
                  "Explain",
                ][i]
              }
            </span>
          </button>
        ))}
      </div>
      <div className="demo-story">
        <span className="eyebrow">STEP {step + 1} OF 6</span>
        <h2>{demoSteps[step].title}</h2>
        <p>{demoSteps[step].description}</p>
        <div className="demo-commands">
          {demoSteps[step].ops.length ? (
            demoSteps[step].ops.map((o, i) => (
              <code key={i}>
                {o.op}({o.key}
                {o.op === "PUT" ? `, ${o.value}` : ""})
              </code>
            ))
          ) : (
            <code>{step === 0 ? "INIT(capacity = 3)" : "STATE"}</code>
          )}
        </div>
      </div>
      {session.data && (
        <Panel
          title="The resulting cache"
          action={<Tag tone="green">Capacity 3</Tag>}
        >
          <CacheView data={session.data} />
        </Panel>
      )}
      {step >= 4 && session.data && (
        <Panel title="Why C was evicted">
          <Decision event={session.data.evictions.at(-1)} />
        </Panel>
      )}
      <div className="demo-controls">
        <Button
          disabled={!step || session.busy || !session.id}
          onClick={() => go(step - 1)}
        >
          <ChevronLeft size={16} />
          Previous step
        </Button>
        <span>
          Previous steps are replayed from an empty cache for an exact snapshot.
        </span>
        <Button
          variant="primary"
          disabled={session.busy || !session.id}
          onClick={() => go(step === 5 ? 0 : step + 1)}
        >
          {step === 5 ? <RotateCcw size={16} /> : <SkipForward size={16} />}
          {step === 5 ? "Start again" : "Next step"}
        </Button>
      </div>
      <div className="insight">
        <CircleHelp size={18} />
        <p>
          <strong>Want to see an LRU tie-break?</strong> In the live simulator,
          use capacity 2, then PUT(A, 1), PUT(B, 2), PUT(C, 3). A and B both
          have frequency 1, but A was accessed earlier, so A leaves.
        </p>
      </div>
    </>
  );
}
function Documentation() {
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BUILT ON FIRST PRINCIPLES</div>
          <h1>
            The algorithm, explained<span className="title-dot">.</span>
          </h1>
          <p>A small set of structures. A powerful retention policy.</p>
        </div>
        <Tag tone="violet">LFU with LRU tie-breaking</Tag>
      </div>
      <div className="docs">
        <Panel title="Keep what matters. Forget what doesn’t.">
          <div className="prose">
            <p>
              CampusCache stores a limited number of key–value pairs. When a new
              file arrives at a full cache,{" "}
              <strong>Least Frequently Used (LFU)</strong> removes the file
              accessed the fewest times. If several files share that frequency,{" "}
              <strong>Least Recently Used (LRU)</strong> removes the one
              accessed earliest.
            </p>
            <p>
              Every new file starts at frequency 1. Successful GETs and
              existing-key PUTs increase its frequency and move it to the most
              recent end of its new bucket. A GET miss never inserts a file.
            </p>
          </div>
        </Panel>
        <div className="explanation-grid">
          <div>
            <Braces size={23} />
            <h3>Hash map</h3>
            <p>
              Maps each file key to its node. A second map links a frequency to
              its list. Both provide average constant-time lookup.
            </p>
          </div>
          <div>
            <Layers3 size={23} />
            <h3>Doubly linked lists</h3>
            <p>
              Each node stores previous and next pointers. Removal and append
              require a fixed number of pointer updates.
            </p>
          </div>
          <div>
            <ArrowDownToLine size={23} />
            <h3>Minimum pointer</h3>
            <p>
              Tracks the lowest occupied frequency. The head of that bucket is
              always the next eviction candidate.
            </p>
          </div>
        </div>
        <Panel title="Operation contracts">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>OPERATION</th>
                  <th>BEHAVIOUR</th>
                  <th>COMPLEXITY</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="mono purple-text">GET(key)</td>
                  <td>
                    Return value and promote frequency; missing keys return a
                    miss.
                  </td>
                  <td>O(1) average</td>
                </tr>
                <tr>
                  <td className="mono purple-text">PUT(key, value)</td>
                  <td>
                    Update and promote, or evict if full and insert at frequency
                    1.
                  </td>
                  <td>O(1) average</td>
                </tr>
                <tr>
                  <td className="mono purple-text">Eviction</td>
                  <td>
                    Remove the minimum-frequency bucket’s least recent node.
                  </td>
                  <td>O(1) average</td>
                </tr>
                <tr>
                  <td className="mono purple-text">STATE</td>
                  <td>
                    Read every node without changing frequency or recency.
                  </td>
                  <td>O(n)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="The eviction path">
          <pre className="code-block">{`if key exists:
    update value
    promote frequency and recency
else:
    if capacity == 0:
        bypass insertion
    if cache is full:
        bucket = frequencies[min_frequency]
        victim = bucket.remove_head()  # least recent
        delete keys[victim.key]
    node = Node(key, value, frequency=1)
    frequencies[1].append_tail(node)
    keys[key] = node
    min_frequency = 1`}</pre>
        </Panel>
        <Panel title="What the metrics mean">
          <div className="prose">
            <p>
              <strong>Hit ratio</strong> = successful GETs ÷ all GETs. Before
              any reads, the displayed ratio is 0%. PUTs affect access frequency
              but never count as read hits or misses.
            </p>
            <p>
              <strong>Capacity</strong> is measured in files, not bytes. Values
              are payloads; a value of 1,000 still occupies one slot. Zero
              capacity bypasses all insertions. Existing-key updates never evict
              another key.
            </p>
            <p>
              <strong>Access order</strong> is a monotonic sequence shared by
              GET and PUT operations. STATE increments the event counter, but
              does not change the access clock.
            </p>
            <p>
              <strong>Observation costs</strong> are separate from the cache
              engine: snapshots, frequency visualisation, and the candidate list
              in an eviction explanation take O(n). Core GET, PUT, and victim
              selection use average O(1) operations. Space is O(capacity) for
              the engine; operation logs use additional space.
            </p>
          </div>
        </Panel>
        <Panel title="Choosing a policy">
          <div className="prose">
            <p>
              <strong>FIFO</strong> removes the oldest inserted file. Reads and
              updates do not alter insertion order. <strong>LRU</strong> removes
              the least recently accessed file. <strong>LFU + LRU</strong>{" "}
              removes the lowest-frequency file, breaking ties by recency.
            </p>
            <p>
              LFU can favor old popularity after a workload shifts, because this
              implementation does not age frequencies. LRU responds more quickly
              to recent changes. No policy wins every workload; use the
              laboratory to measure the difference.
            </p>
            <p>
              This local simulator supports 0–200 cached files and up to 12,000
              operations per session. Sessions live in one Python process and
              are lost when it restarts. A maximum of 32 sessions is retained;
              the least recently modified is retired when another is created.
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}
function Settings({ session }: { session: Session }) {
  const [capacity, setCapacity] = useState(session.data!.metrics.capacity);
  const [message, setMessage] = useState("");
  const [motionReduced, setMotionReduced] = useState(
    localStorage.getItem("campuscache-reduced-motion") === "true",
  );
  function motionSetting(value: boolean) {
    setMotionReduced(value);
    localStorage.setItem("campuscache-reduced-motion", String(value));
    document.documentElement.classList.toggle("reduce-motion", value);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MAKE THE LAB YOURS</div>
          <h1>
            Settings<span className="title-dot">.</span>
          </h1>
          <p>Configure your session and presentation preferences.</p>
        </div>
      </div>
      <div className="settings-stack">
        <Panel title="Simulation defaults">
          <div className="setting-row">
            <div>
              <h3>Cache capacity</h3>
              <p>
                Applying capacity starts a fresh simulation and clears its
                history.
              </p>
            </div>
            <div className="inline-controls">
              <input
                aria-label="New cache capacity"
                type="number"
                value={capacity}
                min="0"
                max="200"
                onChange={(e) => setCapacity(Number(e.target.value))}
              />
              <Button
                disabled={
                  session.busy ||
                  !Number.isInteger(capacity) ||
                  capacity < 0 ||
                  capacity > 200
                }
                onClick={async () => {
                  if (await session.reset(capacity))
                    setMessage(`Started a fresh cache with ${capacity} slots.`);
                }}
              >
                Apply & reset
              </Button>
            </div>
          </div>
          <div className="setting-row">
            <div>
              <h3>Replacement policy</h3>
              <p>
                The main simulator uses LFU with LRU tie-breaking. Compare
                alternatives in the laboratory.
              </p>
            </div>
            <Tag tone="violet">LFU + LRU</Tag>
          </div>
        </Panel>
        <Panel title="Appearance & accessibility">
          <div className="setting-row">
            <div>
              <h3>Reduce motion</h3>
              <p>
                Minimise transitions and animated movement across the interface.
              </p>
            </div>
            <button
              role="switch"
              aria-checked={motionReduced}
              aria-label="Reduce motion"
              className={"switch " + (motionReduced ? "on" : "")}
              onClick={() => motionSetting(!motionReduced)}
            >
              <span />
            </button>
          </div>
          <div className="setting-row">
            <div>
              <h3>Theme</h3>
              <p>A focused, high-contrast workspace for systems exploration.</p>
            </div>
            <Tag>Midnight</Tag>
          </div>
        </Panel>
        <Panel title="Runtime">
          <div className="setting-row">
            <div>
              <h3>Local FastAPI service</h3>
              <p>In-memory sessions · REST API · maximum 12,000 operations</p>
            </div>
            <Tag tone="green">Connected</Tag>
          </div>
          <div className="setting-row">
            <div>
              <h3>Session persistence</h3>
              <p>
                This browser remembers the main session ID. Restarting the
                Python server clears in-memory data.
              </p>
            </div>
            <Tag>v1.0.0</Tag>
          </div>
        </Panel>
        {message && (
          <div className="success-banner" role="status">
            <Check size={16} />
            {message}
          </div>
        )}
      </div>
    </>
  );
}
export function App() {
  const [page, setPage] = useState(() => {
    const hash = decodeURIComponent(location.hash.slice(1));
    return [...nav.map((n) => n.name), "Settings", "Demonstration"].includes(
      hash,
    )
      ? hash
      : "Overview";
  });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [inspected, setInspected] = useState("");
  const [online, setOnline] = useState<boolean | null>(null);
  const session = useSession(8, true);
  useEffect(() => {
    const onHash = () => {
      const value = decodeURIComponent(location.hash.slice(1));
      setPage(
        [...nav.map((n) => n.name), "Settings", "Demonstration"].includes(value)
          ? value
          : "Overview",
      );
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle(
      "reduce-motion",
      localStorage.getItem("campuscache-reduced-motion") === "true",
    );
    let active = true;
    const check = () =>
      api("/health")
        .then(() => {
          if (active) setOnline(true);
        })
        .catch(() => {
          if (active) setOnline(false);
        });
    check();
    const timer = setInterval(check, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInspected("");
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  function navigate(p: string) {
    location.hash = encodeURIComponent(p);
    setPage(p);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  }
  const isolated = page === "Workload Laboratory" || page === "Demonstration";
  const d = session.data;
  const item = d?.items.find((i) => i.key === inspected);
  return (
    <div
      className={`app ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
    >
      <aside className="sidebar">
        <button
          className="brand"
          onClick={() => navigate("Overview")}
          aria-label="CampusCache overview"
        >
          <span className="brand-icon">
            <Layers3 size={23} />
          </span>
          <span>
            Campus<span>Cache</span>
            <small>INTELLIGENT CACHE LAB</small>
          </span>
        </button>
        <div className="workspace-switch">
          <span className="workspace-avatar">C</span>
          <div>
            Campus workspace<small>Local environment</small>
          </div>
          <Tag>DEV</Tag>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <button
              title={n.name}
              key={n.name}
              className={page === n.name ? "active" : ""}
              onClick={() => navigate(n.name)}
            >
              <n.icon size={18} />
              <span>{n.name}</span>
              {page === n.name && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-promo">
            <div>
              <span className="demo-promo-icon">
                <Play size={15} />
              </span>
              <Tag>JUDGE READY</Tag>
            </div>
            <h3>See the bigger picture.</h3>
            <p>Six steps. One smarter cache.</p>
            <button onClick={() => navigate("Demonstration")}>
              Launch guided demo <ArrowUpRight size={15} />
            </button>
          </div>
          <button
            className={"settings-link " + (page === "Settings" ? "active" : "")}
            onClick={() => navigate("Settings")}
            title="Settings"
          >
            <Settings2 size={18} />
            <span>Settings</span>
          </button>
          <div className="sidebar-footer">
            <span className="profile-avatar">CC</span>
            <div>
              CampusCache<small>Systems, made visible.</small>
            </div>
            <button
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? (
                <ChevronRight size={16} />
              ) : (
                <ChevronLeft size={16} />
              )}
            </button>
          </div>
        </div>
      </aside>
      {mobileOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <a href="/dsa.html" className="website-return">
              DSA explained
            </a>
            <a href="/" className="website-return">
              Website
            </a>
            <button
              className="mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              <Menu size={20} />
            </button>
            <span className="desktop-crumb">Workspace</span>
            <span className="desktop-crumb slash">/</span>
            <span>{page}</span>
          </div>
          <div className="topbar-right">
            <span
              className={"system-status " + (online === false ? "offline" : "")}
            >
              <span />
              {online === null
                ? "Connecting"
                : online
                  ? "System online"
                  : "Service offline"}
            </span>
            <div className="topbar-divider" />
            {!isolated && (
              <>
                <span className="capacity-top">
                  <Database size={14} />
                  {d?.metrics.size ?? 0}
                  <span>/</span>
                  {d?.metrics.capacity ?? 8} slots
                </span>
                <Button
                  variant="text"
                  title="Reset the main simulation at its current capacity"
                  disabled={!d || session.busy}
                  onClick={() => session.reset(d!.metrics.capacity)}
                >
                  <RotateCcw size={14} />
                  <span>Reset simulation</span>
                </Button>
              </>
            )}
            {isolated && <Tag tone="violet">Isolated session</Tag>}
          </div>
        </header>
        <main>
          <div className="environment-strip">
            <span>
              <span className="tiny-dot violet" />{" "}
              {page === "Workload Laboratory"
                ? "WORKLOAD LAB"
                : page === "Demonstration"
                  ? "GUIDED DEMO"
                  : "MAIN SIMULATION"}
              <span className="strip-separator">/</span>
              <span className="secondary">LFU + LRU</span>
            </span>
            <span className="mono">
              {session.busy ? (
                <>
                  <LoaderCircle size={12} className="spin" /> EXECUTING
                </>
              ) : (
                "ENGINE v1.0"
              )}
            </span>
          </div>
          <ErrorBanner
            message={session.error}
            onClose={() => session.setError("")}
          />
          {!d ? (
            <div className="startup">
              <LoaderCircle className="spin" size={28} />
              <h2>
                {session.error
                  ? "Unable to connect to the engine"
                  : "Connecting to your cache engine"}
              </h2>
              <p>
                {session.error
                  ? "Start the FastAPI backend on port 8000, then reload."
                  : "Preparing your isolated simulation session…"}
              </p>
              {session.error && (
                <Button onClick={() => location.reload()}>
                  Retry connection
                </Button>
              )}
            </div>
          ) : (
            <>
              {page === "Overview" && (
                <Overview
                  session={session}
                  navigate={navigate}
                  select={setInspected}
                />
              )}
              {page === "Live Simulator" && (
                <Simulator session={session} select={setInspected} />
              )}
              {page === "Cache Explorer" && (
                <Explorer
                  session={session}
                  selected={selected}
                  setSelected={setSelected}
                />
              )}
              {page === "Workload Laboratory" && <Laboratory />}
              {page === "Analytics" && <Analytics session={session} />}
              {page === "Algorithm Documentation" && <Documentation />}
              {page === "Settings" && <Settings session={session} />}
              {page === "Demonstration" && <Demo />}
            </>
          )}
          <footer className="page-footer">
            <span>
              <Layers3 size={13} />
              CampusCache <span> / </span> Make every slot count.
            </span>
            <span>Built to be understood.</span>
          </footer>
        </main>
      </div>
      <AnimatePresence>
        {item && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspected("")}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="inspect-title"
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              className="inspect-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="panel-heading">
                <h2 id="inspect-title">File inspector</h2>
                <button
                  autoFocus
                  aria-label="Close file inspector"
                  onClick={() => setInspected("")}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="inspect-body">
                <FileText size={32} className="purple-text" />
                <h2>{item.key}</h2>
                <dl>
                  {Object.entries(item)
                    .filter(([k]) => k !== "key")
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{String(v)}</dd>
                      </div>
                    ))}
                </dl>
                <Button
                  variant="primary"
                  onClick={() => {
                    setSelected(item.key);
                    setInspected("");
                    navigate("Cache Explorer");
                  }}
                >
                  <Layers3 size={16} />
                  Trace data structure
                </Button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
const rootElement = document.getElementById("root");
if (rootElement) createRoot(rootElement).render(<App />);
