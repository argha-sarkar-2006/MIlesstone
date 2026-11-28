import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { DASHBOARD_CATALOG } from "../../src/modules/dashboard";
import { buildDashboardsForRoles } from "../../src/modules/identity/login";
import { buildOpenApiDocument } from "../../src/modules/openapi";

function collectV1Routes(dir: string, root: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectV1Routes(full, root));
    } else if (entry.name === "route.ts") {
      const rel = path.relative(root, dir);
      const apiPath =
        "/api/v1" +
        (rel ? "/" + rel.split(path.sep).map((s) => s.replace(/^\[(.+)\]$/, "{$1}")).join("/") : "");
      results.push(apiPath);
    }
  }
  return results;
}

describe("OpenAPI Swagger documentation, single POST login & dashboard pages", () => {
  it("documents single versioned POST /api/v1/auth/login and every dashboard page", () => {
    const doc = buildOpenApiDocument("http://localhost:3000");
    expect(doc.openapi).toBe("3.0.3");

    const loginOp = doc.paths["/api/v1/auth/login"] as { post?: { operationId: string } };
    expect(loginOp?.post?.operationId).toBe("postSingleLogin");
    expect(doc.paths["/api/v1/auth/challenge"]).toBeDefined();
    expect(doc.paths["/api/v1/auth/logout"]).toBeDefined();
    expect(doc.paths["/api/v1/auth/session"]).toBeDefined();

    for (const role of ["admin", "client", "freelancer"] as const) {
      expect(doc.paths[`/api/v1/dashboard/${role}/overview`]).toBeDefined();
      for (const pageMeta of DASHBOARD_CATALOG[role]) {
        expect(doc.paths[pageMeta.apiPath]).toBeDefined();
      }
    }
  });

  it("covers every concrete route under src/app/api/v1 in OpenAPI paths", () => {
    const doc = buildOpenApiDocument("http://localhost:3000");
    const v1Root = path.resolve(process.cwd(), "src/app/api/v1");
    const routePaths = collectV1Routes(v1Root, v1Root);

    for (const p of routePaths) {
      if (p === "/api/v1/dashboard/{role}/pages/{page}" || p === "/api/v1/dashboard/{role}/overview") {
        expect(doc.paths["/api/v1/dashboard/admin/overview"]).toBeDefined();
        expect(doc.paths["/api/v1/dashboard/client/pages/reviews"]).toBeDefined();
        expect(doc.paths["/api/v1/dashboard/freelancer/pages/submissions"]).toBeDefined();
        continue;
      }
      if (p === "/api/v1/docs") continue;
      expect(doc.paths[p], `Missing OpenAPI spec path for ${p}`).toBeDefined();
    }
  });

  it("maps platform and account roles to single authorized dashboards for login response", () => {
    expect(buildDashboardsForRoles([], "CLIENT").map((d) => d.role)).toEqual(["client"]);
    expect(buildDashboardsForRoles([], "FREELANCER").map((d) => d.role)).toEqual(["freelancer"]);
    expect(buildDashboardsForRoles([], "ADMIN").map((d) => d.role)).toEqual(["admin"]);

    const elevated = buildDashboardsForRoles(["ARBITER", "SETTLEMENT_SIGNER", "SUPER_ADMIN"], "ADMIN");
    expect(elevated.map((d) => d.role)).toEqual([
      "admin",
      "arbiter",
      "signer",
      "platform_admin",
    ]);
  });
});
