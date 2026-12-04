/**
 * Structured error hierarchy for Rubixo.js.
 */

export class RubixoError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "RubixoError";
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

export class RubixoApiError extends RubixoError {
  constructor(message, { method = "", status = 0, statusDet = "", payload = null } = {}) {
    super(message);
    this.name = "RubixoApiError";
    this.method = method;
    this.status = status;
    this.statusDet = statusDet;
    this.payload = payload;
  }
}

export class RubixoRateLimitError extends RubixoApiError {
  constructor(message, opts = {}) {
    super(message, opts);
    this.name = "RubixoRateLimitError";
    this.retryAfterMs = opts.retryAfterMs ?? 1500;
  }
}

export class RubixoNetworkError extends RubixoError {
  constructor(message, options = {}) {
    super(message, options);
    this.name = "RubixoNetworkError";
  }
}

export class RubixoTimeoutError extends RubixoNetworkError {
  constructor(message = "Rubika Bot API request timed out", options = {}) {
    super(message, options);
    this.name = "RubixoTimeoutError";
  }
}
