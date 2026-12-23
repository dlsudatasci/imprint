import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { requestBody } from "./requestBody";

describe("requestBody", () => {
  it("gives an object body as it is, and {} for anything else", () => {
    const body = { a: 1 };
    expect(requestBody({ body })).toBe(body);
    for (const other of [null, undefined, "", "text", 5]) expect(requestBody({ body: other })).toEqual({});
  });

  // A null body would make these lines throw, and the route answer 500
  it("no route reads a field straight off req.body", () => {
    const routes = readdirSync("src/pages/api", { recursive: true }).map(String).filter((f) => f.endsWith(".js"));
    const unsafe = routes.filter((f) => /\} = req\.body;|req\.body\.\w/.test(readFileSync(`src/pages/api/${f}`, "utf8")));
    expect(unsafe).toEqual([]);
  });
});
