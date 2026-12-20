import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { useActivityRows, type LiveActivity } from "@/components/command-center/use-activity";

const row = (id: string): LiveActivity => ({ id, kind: "client_created", payload: {}, actor: null, at: "2026-12-14T09:00:00Z", clientId: null, clientName: null });
const Rows = ({ activity }: { activity: LiveActivity[] }) => useActivityRows(activity).map((r) => r.id).join(",");

it("never carries one page's activity into the next page the server renders", () => {
  expect(renderToString(createElement(Rows, { activity: [row("example")] }))).toBe("example");
  expect(renderToString(createElement(Rows, { activity: [row("real")] }))).toBe("real");
  expect(renderToString(createElement(Rows, { activity: [] }))).toBe("");
});
