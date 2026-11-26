import { describe, it, expect } from "vitest";
import { parseCommand } from "./api";

describe("terminal parser", () => {
  it("parses typed PUT values, whitespace, GET and STATE", () => {
    expect(parseCommand(" put(DSA, 100) ")).toEqual({
      op: "PUT",
      key: "DSA",
      value: 100,
    });
    expect(parseCommand('PUT(notes, "hello, campus")')).toEqual({
      op: "PUT",
      key: "notes",
      value: "hello, campus",
    });
    expect(parseCommand("PUT(flag, false)")).toEqual({
      op: "PUT",
      key: "flag",
      value: false,
    });
    expect(parseCommand('GET("DSA")')).toEqual({ op: "GET", key: "DSA" });
    expect(parseCommand("STATE")).toEqual({ op: "STATE" });
    expect(parseCommand("state()")).toEqual({ op: "STATE" });
  });
  it.each([
    "GET()",
    "PUT(A)",
    "PUT(A, )",
    "PUT(, 2)",
    "GET(A,B)",
    "DELETE(A)",
    "PUT(A, null)",
    "PUT(A, {})",
    "PUT(A, [])",
  ])("rejects malformed command %s", (command) => {
    expect(() => parseCommand(command)).toThrow();
  });
});
