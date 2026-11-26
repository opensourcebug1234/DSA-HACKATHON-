import CursorCompanion from "./website/CursorCompanion";
import {
  CampusSimulation,
  CacheGame,
  PointerField,
} from "./website/Activities";
// @vitest-environment jsdom
import React from "react";
import {
  beforeAll,
  afterAll,
  afterEach,
  describe,
  it,
  expect,
  vi,
} from "vitest";
import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { App } from "./main";
import Website from "./website/App";
import DsaPage from "./dsa/DsaPage";

// jsdom has no layout. Keep chart data in the render tree without pretending to test pixels.
vi.mock("recharts", () => {
  const Container = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  const Null = () => null;
  return {
    ResponsiveContainer: Container,
    AreaChart: Container,
    BarChart: Container,
    Area: Null,
    Bar: Null,
    Cell: Null,
    CartesianGrid: Null,
    XAxis: Null,
    YAxis: Null,
    Tooltip: Null,
    Legend: Null,
  };
});
let server: ChildProcess;
const nativeFetch = globalThis.fetch;
let origin = "";
beforeAll(async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  const root = resolve(process.cwd(), "..");
  server = spawn(
    resolve(root, ".venv/bin/python"),
    ["-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "0"],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
  );
  origin = await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Test backend did not start")),
      10000,
    );
    server.stderr?.on("data", (data) => {
      const text = String(data);
      const match = text.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[0]);
      }
    });
    server.on("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Backend exited: ${code}`));
    });
  });
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    nativeFetch(
      typeof input === "string" && input.startsWith("/")
        ? origin + input
        : input,
      init,
    )) as typeof fetch;
  window.scrollTo = vi.fn();
}, 15000);
afterEach(() => {
  cleanup();
  localStorage.clear();
  window.location.hash = "";
});
afterAll(() => {
  globalThis.fetch = nativeFetch;
  server?.kill("SIGTERM");
});
async function ready() {
  render(<App />);
  await screen.findByRole("heading", { name: /Cache overview/ });
}

describe("frontend workflows with real FastAPI", () => {
  it("loads a sample, exposes real history, and navigates to structures and analytics", async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(
      screen.getByRole("button", { name: "Load sample workload" }),
    );
    await screen.findByText("18 events");
    expect(screen.getAllByText("CHEM.pdf").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Cache Explorer" }));
    await screen.findByRole("heading", { name: /Cache explorer/ });
    await user.click(screen.getByRole("button", { name: "DSA.pdf → Node 1" }));
    expect(screen.getByText("Node inspector · DSA.pdf")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Analytics" }));
    await screen.findByRole("heading", { name: /Performance analytics/ });
    expect(
      screen.getByRole("button", { name: "Export snapshot" }),
    ).toBeTruthy();
  });
  it("executes terminal commands and validates malformed input", async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole("button", { name: "Live Simulator" }));
    const input = screen.getByRole("textbox", { name: "Terminal command" });
    await user.type(input, "PUT(A, 10){Enter}");
    await screen.findByText("1 events");
    await user.type(input, "GET(A){Enter}");
    await screen.findByText("2 events");
    expect(screen.getByRole("button", { name: "Inspect A" })).toBeTruthy();
    await user.type(input, "INVALID{Enter}");
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("Use GET(key)");
  });
  it("prepares, steps, replays and compares a laboratory workload", async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(
      screen.getByRole("button", { name: "Workload Laboratory" }),
    );
    const prepare = screen.getByRole("button", { name: "Prepare workload" });
    await waitFor(() =>
      expect((prepare as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.change(screen.getByLabelText("Operations"), {
      target: { value: "10" },
    });
    await user.click(prepare);
    await screen.findByText("10 commands prepared · seed 42");
    await user.click(screen.getByRole("button", { name: "Step" }));
    await screen.findByText("10% complete");
    await user.click(screen.getByRole("button", { name: "Replay" }));
    await screen.findByText("0% complete");
    await user.click(
      screen.getByRole("button", { name: "Compare all policies" }),
    );
    await screen.findByRole("heading", { name: "FIFO" });
    expect(screen.getByRole("heading", { name: "LRU" })).toBeTruthy();
  });
  it("replays demonstration steps forward and backward without mutating the main cache", async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(
      screen.getByRole("button", { name: "Launch guided demo" }),
    );
    const next = screen.getByRole("button", { name: "Next step" });
    await waitFor(() =>
      expect((next as HTMLButtonElement).disabled).toBe(false),
    );
    await user.click(next);
    await screen.findByText("Give the cache three files");
    expect(screen.getByRole("button", { name: "Inspect A" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Previous step" }));
    await screen.findByText("Start with a clean cache");
    expect(screen.queryByRole("button", { name: "Inspect A" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Insert D/ }));
    await screen.findByText("A new file needs a home");
    expect(screen.getByRole("button", { name: "Inspect D" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Inspect C" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Overview" }));
    expect(screen.getByText("0 events")).toBeTruthy();
  });
  it("validates custom workloads and runs, pauses, and resumes playback", async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(
      screen.getByRole("button", { name: "Workload Laboratory" }),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Prepare workload",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    await user.selectOptions(
      screen.getByLabelText("Access pattern"),
      "Custom Workload",
    );
    fireEvent.change(screen.getByLabelText("Commands"), {
      target: { value: "BROKEN" },
    });
    await user.click(screen.getByRole("button", { name: "Prepare workload" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Line 1");
    fireEvent.change(screen.getByLabelText("Commands"), {
      target: { value: "PUT(A, 10)\nGET(A)\nPUT(B, 20)" },
    });
    await user.click(screen.getByRole("button", { name: "Prepare workload" }));
    await screen.findByText("3 commands prepared · seed 42");
    await user.selectOptions(screen.getByLabelText("Playback speed"), "1");
    await user.click(screen.getByRole("button", { name: "Run" }));
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByText("0% complete")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Playback speed"), "1000");
    await user.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText("100% complete");
    await user.click(screen.getByRole("button", { name: "Inspect A" }));
    expect(screen.getByText("Frequency: 2")).toBeTruthy();
  });
  it("applies zero capacity and reduced motion and opens documentation", async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.change(screen.getByLabelText("New cache capacity"), {
      target: { value: "0" },
    });
    await user.click(screen.getByRole("button", { name: "Apply & reset" }));
    await screen.findByText("Started a fresh cache with 0 slots.");
    await user.click(screen.getByRole("switch", { name: "Reduce motion" }));
    expect(document.documentElement.classList.contains("reduce-motion")).toBe(
      true,
    );
    await user.click(
      screen.getByRole("button", { name: "Algorithm Documentation" }),
    );
    expect(
      screen.getByRole("heading", { name: "Operation contracts" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Live Simulator" }));
    const terminal = screen.getByRole("textbox", { name: "Terminal command" });
    await user.type(terminal, "PUT(A, 10){Enter}");
    await screen.findByText("1 events");
    expect(screen.queryByRole("button", { name: "Inspect A" })).toBeNull();
  });
});

describe("integrated supplied website", () => {
  it("executes the imported visualizer through FastAPI and shares state with the dashboard", async () => {
    const user = userEvent.setup();
    render(<Website />);
    await screen.findByText("FastAPI connected · LFU + LRU", { exact: false });
    const arena = document.querySelector(".learning-arena");
    for (let i = 1; i <= 5; i++) {
      await user.click(
        screen.getByRole("button", { name: "Run next operation" }),
      );
      await screen.findByText(`${i} completed`);
      expect(document.querySelector(".learning-arena")).toBe(arena);
    }
    expect(
      screen.getByRole("button", { name: "Inspect A, frequency 2" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Inspect C, frequency 1" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Inspect B,/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Full dashboard" }).getAttribute("href"),
    ).toBe("/dashboard.html");
    cleanup();
    await ready();
    expect(screen.getByText("5 events")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Inspect A" })).toBeTruthy();
  });
  it("validates sequences and handles capacity zero using the backend", async () => {
    const user = userEvent.setup();
    render(<Website />);
    await screen.findByText("FastAPI connected · LFU + LRU", { exact: false });
    fireEvent.change(screen.getByLabelText(/Operation sequence/), {
      target: { value: "INVALID" },
    });
    expect(screen.getByRole("alert").textContent).toContain("Line 1");
    expect(
      (
        screen.getByRole("button", {
          name: "Run next operation",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText(/Operation sequence/), {
      target: { value: "PUT(A, 10)" },
    });
    fireEvent.change(screen.getByLabelText(/Cache capacity/), {
      target: { value: "0" },
    });
    await user.click(
      screen.getByRole("button", { name: "Run next operation" }),
    );
    await screen.findByText("1 completed");
    expect(screen.queryByRole("button", { name: /Inspect A,/ })).toBeNull();
    expect(screen.getByText("No file was inserted")).toBeTruthy();
  });
});

describe("campus traffic and cache guardian", () => {
  it("serves real campus requests and resets the experiment", async () => {
    const user = userEvent.setup();
    render(<CampusSimulation />);
    await user.click(screen.getByRole("button", { name: "Prepare campus" }));
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Next request",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    await user.click(screen.getByRole("button", { name: "Next request" }));
    await screen.findByText(/1 \/ 36 served/);
    expect(screen.getByText("ORIGIN FETCH")).toBeTruthy();
    expect(screen.getByText("195 ms modeled response")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "New simulation" }));
    await screen.findByText(/0 \/ 36 served/);
    await user.selectOptions(
      screen.getByLabelText("Campus playback speed"),
      "1600",
    );
    await user.click(screen.getByRole("button", { name: "Run traffic" }));
    await user.click(screen.getByRole("button", { name: "Pause traffic" }));
    expect(screen.getByText(/0 \/ 36 served/)).toBeTruthy();
  });
  it("scores a prediction on the backend and moves to the next game round", async () => {
    const user = userEvent.setup();
    render(<CacheGame />);
    await user.click(screen.getByRole("button", { name: "Start challenge" }));
    const choice = await screen.findByRole("button", { name: "Evict DSA.pdf" });
    await user.click(choice);
    await screen.findByText("Correct! +100 points");
    expect(
      (
        screen.getByRole("button", {
          name: "Evict DSA.pdf",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.click(screen.getByRole("button", { name: "Next round" }));
    await screen.findByRole("button", { name: "Evict Networks.pdf" });
    expect(screen.queryByText("Correct! +100 points")).toBeNull();
  });
  it("tracks pointer coordinates without altering control input", () => {
    const view = render(
      <PointerField>
        <button>Playable control</button>
      </PointerField>,
    );
    const field = view.container.querySelector(
      ".pointer-field",
    ) as HTMLDivElement;
    fireEvent(
      field,
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 80,
        clientY: 45,
      }),
    );
    expect(field.style.getPropertyValue("--mouse-x")).toBe("80px");
    expect(field.style.getPropertyValue("--mouse-y")).toBe("45px");
    expect(field.style.getPropertyValue("--mouse-opacity")).toBe("1");
    fireEvent.pointerLeave(field);
    expect(field.style.getPropertyValue("--mouse-opacity")).toBe("0");
  });
});

describe("continuous cursor companion", () => {
  it("follows the pointer and lets the user persistently disable it", async () => {
    const user = userEvent.setup();
    const view = render(<CursorCompanion />);
    const toggle = screen.getByRole("button", { name: "Mouse animation" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent(
      window,
      new MouseEvent("pointermove", {
        clientX: 80,
        clientY: 45,
        bubbles: true,
      }),
    );
    const pet = view.container.querySelector(
      ".global-pointer",
    ) as HTMLDivElement;
    await waitFor(() =>
      expect(pet.style.transform).toContain("translate3d(99px,62px,0)"),
    );
    expect(pet.style.opacity).toBe("1");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(pet.hidden).toBe(true);
    expect(localStorage.getItem("campus-cursor-fx")).toBe("off");
  });
});

describe("dedicated DSA lesson", () => {
  it("shows real promotion, eviction, minimum updates, and non-mutating observation", async () => {
    const user = userEvent.setup();
    localStorage.setItem("campuscache-session", "main-session-untouched");
    const view = render(<DsaPage />);
    const next = screen.getByRole("button", {
      name: "Next step",
    }) as HTMLButtonElement;
    await waitFor(() => expect(next.disabled).toBe(false));
    await user.click(next);
    await screen.findByRole("heading", { name: "Insert the first file" });
    expect(
      screen.getByRole("button", { name: "Inspect node A in frequency 1" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Go to step 4:/ }));
    await screen.findByRole("heading", { name: "Find and promote a file" });
    expect(
      screen.getByRole("button", { name: "Inspect node A in frequency 2" }),
    ).toBeTruthy();
    await user.click(next);
    await screen.findByRole("heading", { name: "Evict with an LRU tie-break" });
    expect(
      screen.queryByRole("button", { name: "Inspect Maths.pdf in hash map" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Inspect node D in frequency 1" }),
    ).toBeTruthy();
    const residentState =
      view.container.querySelector(".dsa-structures")!.textContent;
    await user.click(next);
    await screen.findByRole("heading", { name: "A miss changes no nodes" });
    expect(view.container.querySelector(".dsa-structures")!.textContent).toBe(
      residentState,
    );
    await user.click(screen.getByRole("button", { name: /Go to step 8:/ }));
    await screen.findByRole("heading", { name: "Advance the minimum pointer" });
    expect(screen.getByText("min_frequency = 2")).toBeTruthy();
    const promotedState =
      view.container.querySelector(".dsa-structures")!.textContent;
    await user.click(next);
    await screen.findByRole("heading", {
      name: "Observe without changing anything",
    });
    expect(view.container.querySelector(".dsa-structures")!.textContent).toBe(
      promotedState,
    );
    expect(next.disabled).toBe(true);
    expect(localStorage.getItem("campuscache-session")).toBe(
      "main-session-untouched",
    );
  });
  it("connects map selection to node pointers and reconstructs earlier steps", async () => {
    const user = userEvent.setup();
    const view = render(<DsaPage />);
    const fill = screen.getByRole("button", {
      name: /Go to step 3:/,
    }) as HTMLButtonElement;
    await waitFor(() => expect(fill.disabled).toBe(false));
    await user.click(fill);
    await screen.findByRole("heading", { name: "Fill the three slots" });
    await user.click(
      screen.getByRole("button", { name: "Inspect Maths.pdf in hash map" }),
    );
    expect(screen.getByRole("heading", { name: "Inside Node B" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Inspect node B in frequency 1" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    const fields =
      view.container.querySelector(".dsa-node-fields")!.textContent;
    expect(fields).toContain("prevNode A");
    expect(fields).toContain("nextNode C");
    await user.click(screen.getByRole("button", { name: "Previous" }));
    await screen.findByRole("heading", { name: "Insert the first file" });
    expect(
      screen.queryByRole("button", { name: "Inspect Maths.pdf in hash map" }),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Restart DSA lesson" }),
    );
    await screen.findByRole("heading", { name: "An empty cache" });
    expect(
      screen.queryByRole("button", { name: "Inspect DSA.pdf in hash map" }),
    ).toBeNull();
    expect(screen.getByText("min_frequency = 0")).toBeTruthy();
  });
});
