// Keep the browser session first-party. Only the Express service handles authentication.
const upstream = "https://employeehub-api-a7su.onrender.com";

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const route =
      incoming.searchParams.get("__route") ??
      incoming.pathname.replace(/^\/api\//, "");
    if (
      route === "gateway" ||
      !route.split("/").every((part) => /^[\w-]+(?:\.[\w-]+)?$/.test(part))
    ) {
      return Response.json({ message: "Route unavailable" }, { status: 404 });
    }
    incoming.searchParams.delete("__route");
    const target = new URL("/api/" + route, upstream);
    target.search = incoming.search;
    const headers = new Headers();
    for (const key of [
      "authorization",
      "content-type",
      "origin",
      "x-employeehub",
    ]) {
      const value = request.headers.get(key);
      if (value) headers.set(key, value);
    }
    if (route === "auth/refresh" || route === "auth/logout") {
      const cookie = request.headers
        .get("cookie")
        ?.split(/;\s*/)
        .find((c) => c.startsWith("hub_refresh="));
      if (cookie) headers.set("cookie", cookie);
    }
    try {
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: request.body,
        duplex: "half",
        redirect: "error",
        signal: AbortSignal.timeout(85000),
      });
      const outgoing = new Headers({
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      });
      for (const key of ["content-type", "retry-after"]) {
        if (response.headers.has(key))
          outgoing.set(key, response.headers.get(key));
      }
      for (const cookie of response.headers.getSetCookie()) {
        if (cookie.startsWith("hub_refresh="))
          outgoing.append("set-cookie", cookie);
      }
      return new Response(response.body, {
        status: response.status,
        headers: outgoing,
      });
    } catch {
      return Response.json(
        {
          message:
            "The workforce API is temporarily unavailable. Please retry.",
        },
        {
          status: 503,
          headers: { "cache-control": "no-store" },
        },
      );
    }
  },
};
