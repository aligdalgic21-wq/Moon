import type { Config, Context } from "@netlify/functions";

export default async (_req: Request, context: Context) => {
  return Response.json({
    service: "Moon Workspace",
    status: "ok",
    region: context.server?.region ?? "local",
    timestamp: new Date().toISOString(),
  });
};

export const config: Config = {
  path: "/api/health",
  method: ["GET"],
};
