import type { Instrumentation } from "next";
import { describeError, sendErrorReport } from "@/lib/errors";

// Server errors (Server Components, route handlers, server actions) go to the hub's own error log,
// which the health page shows. Awaited, as Next.js asks, so the Worker does not drop the request.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { message, digest, detail } = describeError(err);
  await sendErrorReport({
    source: "server",
    path: request.path,
    message,
    digest,
    detail: [`${context.routeType} ${context.routePath}`, detail].filter(Boolean).join("\n"),
  });
};
