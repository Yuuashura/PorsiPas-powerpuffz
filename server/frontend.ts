import express, { type Express, type RequestHandler } from "express";
import { join } from "node:path";

/** No other site may show PorsiPas in a frame, guess the type of a file, or learn the address of a page through a link. */
export const protectResponses: RequestHandler = (_request, response, next) => {
  response.set({ "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" });
  next();
};

// A new photo is drawn from a data address before it is saved. Everything else a page shows or runs comes from this server.
const contentPolicy = "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

export function serveBuild(app: Express, dist: string) {
  // The name of an asset changes with its content, so a browser may keep it for good.
  app.use("/assets", express.static(join(dist, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express.static(dist, { index: false }));
  // React decides which pages exist. A missing file has a dot in its name and must stay a 404 instead of answering with the page.
  app.get(/^[^.]*$/, (_request, response) => {
    response.set("Content-Security-Policy", contentPolicy).sendFile("index.html", { root: dist });
  });
}
