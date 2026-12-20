import {
  handleLatexPackageRequest,
  handleLatexSearchRequest,
} from "./latexPackages";

interface AssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS?: AssetsFetcher;
}

interface RequestWithCf extends Request {
  cf?: {
    colo?: string;
    country?: string;
  };
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  async fetch(
    request: RequestWithCf,
    env: WorkerEnv,
    ctx?: WorkerExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname === "/api/latex/package" ||
      url.pathname.startsWith("/api/latex/packages/")
    ) {
      return handleLatexPackageRequest(request, ctx);
    }

    if (url.pathname === "/api/latex/search") {
      return handleLatexSearchRequest(request, ctx);
    }

    if (url.pathname === "/api/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      }

      const colo = request.cf?.colo ?? "local";
      const timestamp = new Date().toISOString();

      console.log(
        JSON.stringify({
          event: "health_check",
          service: "Moon Workspace",
          runtime: "cloudflare-workers",
          colo,
          timestamp,
        }),
      );

      const healthHeaders = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      };
      if (request.method === "HEAD") {
        return new Response(null, { status: 200, headers: healthHeaders });
      }

      return Response.json(
        {
          service: "Moon Workspace",
          status: "ok",
          runtime: "cloudflare-workers",
          region: colo,
          timestamp,
        },
        {
          headers: {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        },
      );
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json(
        { ok: false, error: "not_found", message: "API route not found." },
        {
          status: 404,
          headers: {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        },
      );
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
