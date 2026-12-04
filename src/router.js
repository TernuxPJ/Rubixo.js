import { filters } from "./filters.js";

/**
 * Modular update Router with nested includeRouter() & cycle detection.
 */
export class Router {
  constructor(name = "default") {
    this.name = name;
    this._updateHandlers = [];
    this._inlineHandlers = [];
    this._middlewares = [];
    this._subRouters = [];
  }

  use(middleware) {
    if (typeof middleware !== "function") {
      throw new TypeError("Middleware must be a function (ctx, next) => Promise<void>");
    }
    this._middlewares.push(middleware);
    return this;
  }

  onUpdate(filterOrHandler, maybeHandler = undefined) {
    const filter = maybeHandler ? filterOrHandler : filters.any();
    const handler = maybeHandler || filterOrHandler;
    if (typeof handler !== "function") throw new TypeError("Update handler must be a function");
    this._updateHandlers.push({ filter, handler });
    return this;
  }

  onInline(filterOrHandler, maybeHandler = undefined) {
    const filter = maybeHandler ? filterOrHandler : filters.any();
    const handler = maybeHandler || filterOrHandler;
    if (typeof handler !== "function") throw new TypeError("Inline handler must be a function");
    this._inlineHandlers.push({ filter, handler });
    return this;
  }

  command(names, handler, opts = {}) {
    return this.onUpdate(filters.command(names, opts), handler);
  }

  button(ids, handler) {
    return this.onUpdate(filters.button(ids), handler);
  }

  includeRouter(subRouter) {
    if (!(subRouter instanceof Router)) {
      throw new TypeError("includeRouter expects a Router instance");
    }
    if (subRouter === this || subRouter._containsRouter(this)) {
      throw new Error(`Circular router inclusion detected involving "${subRouter.name}"`);
    }
    this._subRouters.push(subRouter);
    return this;
  }

  _containsRouter(target, visited = new Set()) {
    if (visited.has(this)) return false;
    visited.add(this);
    for (const sub of this._subRouters) {
      if (sub === target || sub._containsRouter(target, visited)) return true;
    }
    return false;
  }

  _collect(kind, inheritedMiddlewares = []) {
    const chain = [...inheritedMiddlewares, ...this._middlewares];
    const own = (kind === "inline" ? this._inlineHandlers : this._updateHandlers).map((h) => ({
      ...h,
      middlewares: chain,
    }));
    const nested = this._subRouters.flatMap((sub) => sub._collect(kind, chain));
    return [...own, ...nested];
  }
}
