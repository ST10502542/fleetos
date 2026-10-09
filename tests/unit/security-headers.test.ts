import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("security headers (next.config)", () => {
  it("applies the baseline headers to every path and keeps x-powered-by off", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/:path*");
    const h = Object.fromEntries(all!.headers.map((x) => [x.key, x.value]));
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors 'self'");
  });

  it("full CSP: locked-down defaults, OpenFreeMap only, no eval outside dev", async () => {
    const all = (await nextConfig.headers!()).find((r) => r.source === "/:path*")!;
    const csp = all.headers.find((x) => x.key === "Content-Security-Policy")!.value;
    for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "connect-src 'self' https://tiles.openfreemap.org"]) expect(csp).toContain(d);
    expect(csp).not.toContain("*");
    expect(csp).not.toContain("'unsafe-eval'"); // vitest runs with NODE_ENV=test, same as production here
  });

  it("global CSP never blocks the MapLibre map (atlas-ai lesson)", async () => {
    const rules = await nextConfig.headers!();
    for (const r of rules) {
      const csp = r.headers.find((x) => x.key === "Content-Security-Policy")?.value;
      if (!csp) continue;
      // A fetch/worker-restricting CSP must allow OpenFreeMap and blob: workers, or SLICE-2's map breaks.
      if (/(default-src|connect-src)/.test(csp)) expect(csp).toContain("https://tiles.openfreemap.org");
      if (/(default-src|worker-src|script-src)/.test(csp)) expect(csp).toMatch(/worker-src[^;]*blob:/);
    }
  });
});
