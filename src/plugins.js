/**
 * Modular Plugin system matching Python Rubixo's `rubixo.plugins`.
 */

export class BasePlugin {
  constructor(name = "unnamed-plugin", version = "1.0.0") {
    this.name = name;
    this.version = version;
  }

  // Override in subclasses
  install(_bot) {}
  uninstall(_bot) {}
}

export class PluginManager {
  constructor(bot) {
    this.bot = bot;
    this._plugins = new Map();
  }

  register(plugin) {
    const instance = typeof plugin === "function" ? { name: plugin.name || "fn-plugin", install: plugin } : plugin;
    if (!instance || typeof instance.install !== "function") {
      throw new TypeError("Plugin must be a function or an object/BasePlugin with an install(bot) method");
    }
    if (this._plugins.has(instance.name)) {
      throw new Error(`Plugin "${instance.name}" is already registered`);
    }
    instance.install(this.bot);
    this._plugins.set(instance.name, instance);
    return this;
  }

  unregister(name) {
    const p = this._plugins.get(name);
    if (!p) return false;
    if (typeof p.uninstall === "function") p.uninstall(this.bot);
    return this._plugins.delete(name);
  }

  get(name) {
    return this._plugins.get(name) || null;
  }

  list() {
    return Array.from(this._plugins.keys());
  }
}
