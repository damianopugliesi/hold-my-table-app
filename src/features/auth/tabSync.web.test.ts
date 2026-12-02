/**
 * Task 02-02: cross-tab refresh lock and session broadcast (ADR 001 points 7 and 8).
 *
 * CONTRACT for `src/features/auth/tabSync.web.ts` (and its no-op twin `tabSync.native.ts`;
 * `tabSync.ts` is a types-only base module if TypeScript needs one):
 *
 *  Exports
 *   - `withRefreshLock(run: () => Promise<RefreshResult>): Promise<RefreshResult>`
 *     (`RefreshResult` and `RefreshLock` come from `./refresh`; this function is a `RefreshLock`).
 *
 *  Side effects of importing `tabSync.web` (once per module instance, i.e. once per tab)
 *   - If `BroadcastChannel` exists: `new BroadcastChannel('hmt-auth')` and a message listener
 *     (`onmessage` or `addEventListener('message')`).
 *   - It subscribes to `tokenStore`: every event `{ token: null, reason }` whose reason is NOT
 *     `'remote'` is posted as `{ type: 'signed-out', reason }`. (The task text puts this in
 *     tokenStore.ts; where the code lives does not matter to these tests, which only import
 *     `tokenStore` and `tabSync.web`. Under jest-expo a `./tabSync` import resolves to the
 *     native no-op, so tokenStore must not be the only place that wires the broadcast.)
 *
 *  Messages on the channel (plain structured-cloneable objects)
 *   - `{ type: 'token', accessToken: string, expiresIn: number }`  expiresIn = seconds left,
 *     what `tokenStore.set(accessToken, expiresIn)` takes. Posted by `withRefreshLock` after
 *     `run()` resolved `{ kind: 'ok' }` (read the token from `tokenStore`), BEFORE the lock is
 *     released. Not posted for any other result.
 *   - `{ type: 'signed-out', reason: ClearReason }`  see above.
 *   Receiving `token` calls `tokenStore.set(accessToken, expiresIn)` and does NOT re-broadcast.
 *   Receiving `signed-out` calls `tokenStore.clear('remote')` and does NOT re-broadcast
 *   (no ping-pong between tabs). Unknown or malformed messages are ignored.
 *
 *  `withRefreshLock(run)` with `navigator.locks` and `BroadcastChannel` available
 *   - remembers `tokenStore.get()` at call time, then
 *     `navigator.locks.request('hmt-auth-refresh', callback)` (exclusive, default mode).
 *   - inside the lock: if `tokenStore.get()` is non-null and differs from the remembered one
 *     (another tab delivered a token while we waited) it resolves `{ kind: 'ok' }` WITHOUT
 *     calling `run`. Otherwise it calls `run()`, broadcasts on ok, and returns its result.
 *   - a synchronous throw from `navigator.locks.request` may either reject or resolve
 *     `{ kind: 'network' }`; `refreshSession` must map it to `{ kind: 'network' }` (02-01 review).
 *   Fallback: if `navigator.locks` OR `BroadcastChannel` is missing, `withRefreshLock(run)` is
 *   just `run()` (in-tab); importing the module and clearing the store must not throw.
 *
 *  refresh.ts: `import { withRefreshLock } from './tabSync'` and uses it as the initial lock
 *   (`setRefreshLock(null)` still means "no lock, run in the tab"). `RefreshLock` is exported.
 *
 *  Nothing is ever written to localStorage, sessionStorage or document.cookie.
 *
 * "Two tabs" = two `jest.isolateModules` instances of tokenStore + refresh + tabSync.web that
 * share one fake `navigator.locks` and one fake `BroadcastChannel` bus (see the harness below).
 * The fakes guarantee, like a browser in practice, that a message posted before a lock is
 * released reaches the other tab before the next holder starts (delivery = microtask, lock
 * hand-off = macrotask).
 */
import { HttpResponse, http as mswHttp } from "msw";

import { server } from "@/test/server";

import type * as RefreshModule from "./refresh";
import type * as TabSyncModule from "./tabSync.web";
import type * as TokenStoreModule from "./tokenStore";

type TokenStoreEvent = TokenStoreModule.TokenStoreEvent;

const REFRESH_URL = "http://localhost:8080/api/v1/manager/auth/refresh";
const LOCK_NAME = "hmt-auth-refresh";
const CHANNEL_NAME = "hmt-auth";

function tokens(accessToken: string, expiresIn = 900) {
  return HttpResponse.json({ accessToken, tokenType: "Bearer", expiresIn });
}

function problem(status: number, code: string) {
  return HttpResponse.json(
    { type: "about:blank", title: code, status, code, traceId: "trace-1" },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/* ------------------------------------------------------------------ harness: fake browser */

type Posted = { channel: string; data: unknown };
type MessageListener = (event: { data: unknown }) => void;

class FakeBroadcastChannel {
  static all: FakeBroadcastChannel[] = [];
  static posted: Posted[] = [];
  static created: string[] = [];

  onmessage: MessageListener | null = null;
  private listeners = new Set<MessageListener>();
  private closed = false;

  constructor(readonly name: string) {
    FakeBroadcastChannel.created.push(name);
    FakeBroadcastChannel.all.push(this);
  }

  addEventListener(type: string, listener: MessageListener) {
    if (type === "message") this.listeners.add(listener);
  }

  removeEventListener(type: string, listener: MessageListener) {
    if (type === "message") this.listeners.delete(listener);
  }

  postMessage(data: unknown) {
    const copy: unknown = JSON.parse(JSON.stringify(data)); // structured-clone stand-in
    FakeBroadcastChannel.posted.push({ channel: this.name, data: copy });
    for (const other of FakeBroadcastChannel.all) {
      if (other === this || other.name !== this.name || other.closed) continue;
      queueMicrotask(() => {
        if (other.closed) return;
        other.onmessage?.({ data: copy });
        for (const listener of [...other.listeners]) listener({ data: copy });
      });
    }
  }

  close() {
    this.closed = true;
  }

  static reset() {
    FakeBroadcastChannel.all = [];
    FakeBroadcastChannel.posted = [];
    FakeBroadcastChannel.created = [];
  }
}

/** Exclusive FIFO lock manager; hand-off to the next waiter happens in a macrotask. */
class FakeLocks {
  requested: string[] = [];
  throwOnRequest = false;
  private queues = new Map<string, (() => void)[]>();
  private held = new Set<string>();

  request<T>(
    name: string,
    callback: (lock: unknown) => Promise<T>,
  ): Promise<T> {
    if (this.throwOnRequest) throw new Error("locks unavailable");
    this.requested.push(name);
    return new Promise<T>((resolve, reject) => {
      const start = () => {
        this.held.add(name);
        Promise.resolve()
          .then(() => callback({ name, mode: "exclusive" }))
          .then(resolve, reject)
          .finally(() => {
            this.held.delete(name);
            const next = this.queues.get(name)?.shift();
            if (next) setTimeout(next, 0);
          });
      };
      if (this.held.has(name)) {
        const queue = this.queues.get(name) ?? [];
        queue.push(start);
        this.queues.set(name, queue);
      } else {
        start();
      }
    });
  }
}

type Mutable = Record<string, unknown>;
const g = globalThis as unknown as Mutable;
const GLOBAL_KEYS = ["BroadcastChannel", "localStorage", "sessionStorage"];
let savedGlobals: Record<string, PropertyDescriptor | undefined>;
let savedLocks: PropertyDescriptor | undefined;
let savedCookie: PropertyDescriptor | undefined;
let locks: FakeLocks;
let storageWrites: string[];

function setGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
  });
}

function installBrowser(options: { locks?: boolean; channel?: boolean } = {}) {
  const { locks: withLocks = true, channel = true } = options;
  setGlobal("BroadcastChannel", channel ? FakeBroadcastChannel : undefined);
  Object.defineProperty(g.navigator as object, "locks", {
    value: withLocks ? locks : undefined,
    configurable: true,
    writable: true,
  });
}

function fakeStorage(name: string) {
  const write = (op: string) => () => {
    storageWrites.push(`${name}.${op}`);
  };
  return {
    getItem: () => null,
    key: () => null,
    length: 0,
    setItem: write("setItem"),
    removeItem: write("removeItem"),
    clear: write("clear"),
  };
}

beforeEach(() => {
  savedGlobals = {};
  for (const name of GLOBAL_KEYS)
    savedGlobals[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  savedLocks = Object.getOwnPropertyDescriptor(g.navigator as object, "locks");
  const doc = (g.document ?? {}) as Mutable;
  savedCookie = Object.getOwnPropertyDescriptor(doc, "cookie");
  storageWrites = [];
  setGlobal("localStorage", fakeStorage("localStorage"));
  setGlobal("sessionStorage", fakeStorage("sessionStorage"));
  Object.defineProperty(doc, "cookie", {
    configurable: true,
    get: () => "",
    set: (value: string) => {
      storageWrites.push(`document.cookie=${value}`);
    },
  });
  setGlobal("document", doc);
  FakeBroadcastChannel.reset();
  locks = new FakeLocks();
  installBrowser();
});

afterEach(() => {
  for (const name of GLOBAL_KEYS) {
    const original = savedGlobals[name];
    if (original) Object.defineProperty(globalThis, name, original);
    else delete g[name];
  }
  const nav = g.navigator as object;
  if (savedLocks) Object.defineProperty(nav, "locks", savedLocks);
  else delete (nav as Mutable).locks;
  const doc = g.document as Mutable | undefined;
  if (doc) {
    if (savedCookie) Object.defineProperty(doc, "cookie", savedCookie);
    else delete doc.cookie;
  }
  jest.restoreAllMocks();
});

/* ------------------------------------------------------------------ harness: tabs */

type Tab = {
  tokenStore: (typeof TokenStoreModule)["tokenStore"];
  refreshSession: (typeof RefreshModule)["refreshSession"];
  setRefreshLock: (typeof RefreshModule)["setRefreshLock"];
  withRefreshLock: (typeof TabSyncModule)["withRefreshLock"];
  events: TokenStoreEvent[];
};

/**
 * One tab = its own module registry. `useWebLock` registers `withRefreshLock` explicitly, so
 * the 'two tabs' tests do not depend on refresh.ts wiring (that has its own test below).
 */
function openTab(options: { useWebLock?: boolean } = {}): Tab {
  const { useWebLock = true } = options;
  let tab: Tab | undefined;
  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports -- isolateModules needs require */
    const store = require("./tokenStore") as typeof TokenStoreModule;
    const refresh = require("./refresh") as typeof RefreshModule;
    const sync = require("./tabSync.web") as typeof TabSyncModule;
    /* eslint-enable @typescript-eslint/no-require-imports */
    const events: TokenStoreEvent[] = [];
    store.tokenStore.subscribe((event) => events.push(event));
    if (useWebLock) refresh.setRefreshLock(sync.withRefreshLock);
    tab = {
      tokenStore: store.tokenStore,
      refreshSession: refresh.refreshSession,
      setRefreshLock: refresh.setRefreshLock,
      withRefreshLock: sync.withRefreshLock,
      events,
    };
  });
  if (!tab) throw new Error("tab not created");
  return tab;
}

function counted(
  body: () => Response | Promise<Response>,
  counter: { n: number },
) {
  return async () => {
    counter.n += 1;
    return body();
  };
}

const delayed = (ms: number, response: () => Response) => async () => {
  await new Promise((resolve) => setTimeout(resolve, ms));
  return response();
};

/** Messages that went over the channel, filtered by type. */
function sent(type: string): Record<string, unknown>[] {
  return FakeBroadcastChannel.posted
    .map((p) => p.data as Record<string, unknown>)
    .filter((d) => d.type === type);
}

/** Holds the cross-tab lock from outside, like a third tab that is refreshing. */
function holdLock(): { release: () => void } {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  void locks.request(LOCK_NAME, () => gate);
  return { release };
}

/* ------------------------------------------------------------------ tests */

describe("tabSync.web: two tabs refreshing", () => {
  it("makes simultaneous refreshes in two tabs produce one POST /auth/refresh", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(
          delayed(20, () => tokens("fresh", 900)),
          refreshes,
        ),
      ),
    );

    const results = await Promise.all([a.refreshSession(), b.refreshSession()]);

    expect(results).toEqual([{ kind: "ok" }, { kind: "ok" }]);
    expect(refreshes.n).toBe(1);
  });

  it("delivers the new token and its expiry to the other tab", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    server.use(
      mswHttp.post(
        REFRESH_URL,
        delayed(20, () => tokens("fresh", 600)),
      ),
    );
    const before = Date.now();

    await Promise.all([a.refreshSession(), b.refreshSession()]);

    expect(a.tokenStore.get()).toBe("fresh");
    expect(b.tokenStore.get()).toBe("fresh");
    const expiresAt = b.tokenStore.getExpiresAt() ?? 0;
    expect(expiresAt).toBeGreaterThan(before + 500_000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 600_000);
  });

  it("works whichever tab gets the lock first, and a later refresh is a new POST", async () => {
    const a = openTab();
    const b = openTab();
    const refreshes = { n: 0 };
    let counter = 0;
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(() => tokens(`t${(counter += 1)}`), refreshes),
      ),
    );

    await Promise.all([b.refreshSession(), a.refreshSession()]);
    expect(refreshes.n).toBe(1);
    expect(a.tokenStore.get()).toBe("t1");
    expect(b.tokenStore.get()).toBe("t1");

    await a.refreshSession();
    expect(refreshes.n).toBe(2);
    expect(b.tokenStore.get()).toBe("t2");
  });

  it("sends the token message over the 'hmt-auth' channel once, under the 'hmt-auth-refresh' lock", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    server.use(mswHttp.post(REFRESH_URL, () => tokens("fresh", 600)));

    await Promise.all([a.refreshSession(), b.refreshSession()]);

    expect(new Set(FakeBroadcastChannel.created)).toEqual(
      new Set([CHANNEL_NAME]),
    );
    expect(new Set(locks.requested)).toEqual(new Set([LOCK_NAME]));
    expect(FakeBroadcastChannel.posted.map((p) => p.channel)).toEqual([
      CHANNEL_NAME,
    ]);
    const messages = sent("token");
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ type: "token", accessToken: "fresh" });
    expect(messages[0]?.expiresIn).toEqual(expect.any(Number));
    expect(messages[0]?.expiresIn as number).toBeGreaterThan(0);
    expect(messages[0]?.expiresIn as number).toBeLessThanOrEqual(600);
  });

  it("a tab without a token (bootstrap) also reuses the token delivered while it waited", async () => {
    const a = openTab();
    const b = openTab();
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(
          delayed(20, () => tokens("fresh")),
          refreshes,
        ),
      ),
    );

    const results = await Promise.all([a.refreshSession(), b.refreshSession()]);

    expect(results).toEqual([{ kind: "ok" }, { kind: "ok" }]);
    expect(refreshes.n).toBe(1);
    expect(b.tokenStore.get()).toBe("fresh");
  });

  it("does not broadcast a token for a failed refresh and releases the lock", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(() => problem(401, "TOKEN_EXPIRED"), refreshes),
      ),
    );

    const first = await a.refreshSession();

    expect(first).toEqual({ kind: "unauthorized", code: "TOKEN_EXPIRED" });
    expect(sent("token")).toEqual([]);
    expect(b.tokenStore.get()).toBe("stale");

    // The lock was released: the other tab can run its own refresh.
    const second = await b.refreshSession();
    expect(second).toEqual({ kind: "unauthorized", code: "TOKEN_EXPIRED" });
    expect(refreshes.n).toBe(2);
  });

  it("does not broadcast a token for a network failure", async () => {
    const a = openTab();
    a.tokenStore.set("stale", 900);
    server.use(mswHttp.post(REFRESH_URL, () => HttpResponse.error()));

    await expect(a.refreshSession()).resolves.toEqual({ kind: "network" });

    expect(sent("token")).toEqual([]);
    expect(a.tokenStore.get()).toBe("stale");
  });

  it("maps a synchronous throw from navigator.locks.request to network", async () => {
    const a = openTab();
    a.tokenStore.set("kept", 900);
    locks.throwOnRequest = true;
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(() => tokens("x"), refreshes),
      ),
    );

    await expect(a.refreshSession()).resolves.toEqual({ kind: "network" });

    expect(a.tokenStore.get()).toBe("kept");
    expect(refreshes.n).toBe(0);
  });
});

describe("tabSync.web: a waiting tab that already has a fresh token", () => {
  it("does not call the API when a token arrived over the channel while it waited", async () => {
    const b = openTab();
    b.tokenStore.set("stale", 900);
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(() => tokens("must-not-be-used"), refreshes),
      ),
    );
    const other = new FakeBroadcastChannel(CHANNEL_NAME); // some other tab
    const holder = holdLock();

    const pending = b.refreshSession();
    await tick();
    other.postMessage({ type: "token", accessToken: "from-a", expiresIn: 900 });
    await tick();
    holder.release();

    await expect(pending).resolves.toEqual({ kind: "ok" });
    expect(refreshes.n).toBe(0);
    expect(b.tokenStore.get()).toBe("from-a");
  });

  it("calls the API when nothing new arrived while it waited", async () => {
    const b = openTab();
    b.tokenStore.set("stale", 900);
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(() => tokens("mine"), refreshes),
      ),
    );
    const holder = holdLock();

    const pending = b.refreshSession();
    await tick();
    holder.release();

    await expect(pending).resolves.toEqual({ kind: "ok" });
    expect(refreshes.n).toBe(1);
    expect(b.tokenStore.get()).toBe("mine");
  });

  it("applies a token message to the store and does not re-broadcast it", async () => {
    const b = openTab();
    const other = new FakeBroadcastChannel(CHANNEL_NAME);

    other.postMessage({ type: "token", accessToken: "from-a", expiresIn: 300 });
    await tick();

    expect(b.tokenStore.get()).toBe("from-a");
    expect(b.events).toEqual([{ token: "from-a", reason: null }]);
    expect(FakeBroadcastChannel.posted).toHaveLength(1); // only the injected one
  });

  it("ignores unknown and malformed messages", async () => {
    const b = openTab();
    b.tokenStore.set("mine", 900);
    b.events.length = 0;
    const other = new FakeBroadcastChannel(CHANNEL_NAME);

    other.postMessage({ type: "something-else" });
    other.postMessage({ type: "token" });
    other.postMessage("garbage");
    other.postMessage(null);
    await tick();

    expect(b.tokenStore.get()).toBe("mine");
    expect(b.events).toEqual([]);
  });
});

describe("tabSync.web: sign-out broadcast", () => {
  it("clears the other tab with reason remote and does not re-broadcast", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("tok", 900);
    b.tokenStore.set("tok", 900);
    a.events.length = 0;
    b.events.length = 0;

    a.tokenStore.clear("logout");
    await tick();

    expect(a.events).toEqual([{ token: null, reason: "logout" }]);
    expect(b.events).toEqual([{ token: null, reason: "remote" }]);
    expect(b.tokenStore.get()).toBeNull();
    expect(sent("signed-out")).toEqual([
      { type: "signed-out", reason: "logout" },
    ]);
    expect(FakeBroadcastChannel.posted).toHaveLength(1);
  });

  it.each(["logout", "expired", "reused"] as const)(
    "broadcasts a local clear with reason %s",
    async (reason) => {
      const a = openTab();
      const b = openTab();
      a.tokenStore.set("tok", 900);
      b.tokenStore.set("tok", 900);

      a.tokenStore.clear(reason);
      await tick();

      expect(sent("signed-out")).toEqual([{ type: "signed-out", reason }]);
      expect(b.tokenStore.get()).toBeNull();
    },
  );

  it("reaches every other tab and nothing bounces back", async () => {
    const a = openTab();
    const b = openTab();
    const c = openTab();
    for (const tab of [a, b, c]) tab.tokenStore.set("tok", 900);
    for (const tab of [a, b, c]) tab.events.length = 0;

    b.tokenStore.clear("expired");
    await tick();
    await tick();

    expect(a.events).toEqual([{ token: null, reason: "remote" }]);
    expect(c.events).toEqual([{ token: null, reason: "remote" }]);
    expect(b.events).toEqual([{ token: null, reason: "expired" }]);
    expect(sent("signed-out")).toHaveLength(1);
  });

  it("does nothing in a tab that is already signed out", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("tok", 900);
    b.events.length = 0;

    a.tokenStore.clear("logout");
    await tick();

    expect(b.events).toEqual([]);
    expect(sent("signed-out")).toHaveLength(1);
  });

  it("does not broadcast clearing an already empty store", async () => {
    const a = openTab();
    openTab();

    a.tokenStore.clear("logout");
    await tick();

    expect(sent("signed-out")).toEqual([]);
  });

  it("a remote signed-out received while a local one is not pending clears with remote only", async () => {
    const b = openTab();
    b.tokenStore.set("tok", 900);
    b.events.length = 0;
    const other = new FakeBroadcastChannel(CHANNEL_NAME);

    other.postMessage({ type: "signed-out", reason: "reused" });
    await tick();

    expect(b.events).toEqual([{ token: null, reason: "remote" }]);
    expect(FakeBroadcastChannel.posted).toHaveLength(1);
  });
});

describe("tabSync.web: fallback without Web APIs", () => {
  const cases = [
    ["navigator.locks", { locks: false }],
    ["BroadcastChannel", { channel: false }],
    [
      "both navigator.locks and BroadcastChannel",
      { locks: false, channel: false },
    ],
  ] as const;

  it.each(cases)(
    "refreshes in the tab when %s is missing",
    async (_label, options) => {
      installBrowser(options);
      const a = openTab();
      a.tokenStore.set("stale", 900);
      const refreshes = { n: 0 };
      server.use(
        mswHttp.post(
          REFRESH_URL,
          counted(() => tokens("fresh"), refreshes),
        ),
      );

      await expect(a.refreshSession()).resolves.toEqual({ kind: "ok" });

      expect(refreshes.n).toBe(1);
      expect(a.tokenStore.get()).toBe("fresh");
      expect(locks.requested).toEqual([]);
    },
  );

  it.each(cases)(
    "does not crash on clear when %s is missing",
    (_label, options) => {
      installBrowser(options);
      const a = openTab();
      a.tokenStore.set("tok", 900);

      expect(() => a.tokenStore.clear("logout")).not.toThrow();
      expect(a.tokenStore.get()).toBeNull();
    },
  );

  it("withRefreshLock calls run directly and returns its result without the APIs", async () => {
    installBrowser({ locks: false, channel: false });
    const a = openTab();
    const run = jest.fn(async () => ({ kind: "network" }) as const);

    await expect(a.withRefreshLock(run)).resolves.toEqual({ kind: "network" });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("still single-flights concurrent callers in the tab", async () => {
    installBrowser({ locks: false, channel: false });
    const a = openTab();
    const refreshes = { n: 0 };
    server.use(
      mswHttp.post(
        REFRESH_URL,
        counted(
          delayed(10, () => tokens("fresh")),
          refreshes,
        ),
      ),
    );

    await Promise.all([a.refreshSession(), a.refreshSession()]);

    expect(refreshes.n).toBe(1);
  });
});

describe("tabSync.web: wiring in refresh.ts", () => {
  it("refreshSession uses withRefreshLock from './tabSync' by default", async () => {
    let tab: { refreshSession: Tab["refreshSession"] } | undefined;
    jest.isolateModules(() => {
      // Under jest-expo './tabSync' resolves to the native no-op: point it at the web one.
      jest.doMock("./tabSync", () => jest.requireActual("./tabSync.web"));
      /* eslint-disable @typescript-eslint/no-require-imports -- isolateModules needs require */
      const refresh = require("./refresh") as typeof RefreshModule;
      /* eslint-enable @typescript-eslint/no-require-imports */
      tab = { refreshSession: refresh.refreshSession };
    });
    jest.dontMock("./tabSync");
    server.use(mswHttp.post(REFRESH_URL, () => tokens("fresh")));

    await expect(tab?.refreshSession()).resolves.toEqual({ kind: "ok" });

    expect(locks.requested).toEqual([LOCK_NAME]);
    expect(sent("token")).toHaveLength(1);
  });
});

describe("tabSync.web: nothing is persisted", () => {
  it("writes nothing to localStorage, sessionStorage or document.cookie", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    server.use(
      mswHttp.post(
        REFRESH_URL,
        delayed(10, () => tokens("fresh")),
      ),
    );

    await Promise.all([a.refreshSession(), b.refreshSession()]);
    a.tokenStore.clear("logout");
    await tick();

    expect(b.tokenStore.get()).toBeNull();
    expect(storageWrites).toEqual([]);
  });

  it("never passes a token to console.*", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) =>
        jest.spyOn(console, method).mockImplementation(() => undefined),
    );
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("secret-stale", 900);
    b.tokenStore.set("secret-stale", 900);
    server.use(mswHttp.post(REFRESH_URL, () => tokens("secret-fresh")));

    await Promise.all([a.refreshSession(), b.refreshSession()]);
    a.tokenStore.clear("logout");
    await tick();

    for (const spy of spies)
      for (const args of spy.mock.calls) {
        const line = JSON.stringify(args);
        expect(line).not.toContain("secret-stale");
        expect(line).not.toContain("secret-fresh");
      }
  });
});

/* ------------------------------------------------------------------ task 02-08 (02-02 review) */

describe("tabSync.web: a tab that logged out ignores later token messages (task 02-08)", () => {
  it("ignores a token message that arrives after a local logout clear", async () => {
    const a = openTab();
    a.tokenStore.set("tok", 900);
    a.tokenStore.clear("logout");
    a.events.length = 0;
    const other = new FakeBroadcastChannel(CHANNEL_NAME); // a refresh finishing in another tab

    other.postMessage({ type: "token", accessToken: "late", expiresIn: 900 });
    await tick();

    expect(a.tokenStore.get()).toBeNull();
    expect(a.tokenStore.getExpiresAt()).toBeNull();
    expect(a.events).toEqual([]);
  });

  it("a refresh finishing in another tab after the logout does not revive the session", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    server.use(
      mswHttp.post(
        REFRESH_URL,
        delayed(30, () => tokens("fresh", 900)),
      ),
    );

    const refreshing = b.refreshSession(); // tab b holds the lock and waits for the API
    await tick();
    a.tokenStore.clear("logout"); // tab a logs out meanwhile
    await refreshing;
    await tick();

    expect(a.tokenStore.get()).toBeNull();
    expect(a.events.filter((e) => e.token !== null)).toEqual([
      { token: "stale", reason: null }, // only the one it set itself, never "fresh"
    ]);
  });

  it("still tells the other tabs about the logout", async () => {
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("tok", 900);
    b.tokenStore.set("tok", 900);

    a.tokenStore.clear("logout");
    await tick();

    expect(b.tokenStore.get()).toBeNull();
    expect(sent("signed-out")).toEqual([
      { type: "signed-out", reason: "logout" },
    ]);
  });

  it("accepts token messages again once this tab signs in again", async () => {
    const a = openTab();
    a.tokenStore.set("tok", 900);
    a.tokenStore.clear("logout");
    a.tokenStore.set("new-login", 900); // the user signs in again in the same tab
    const other = new FakeBroadcastChannel(CHANNEL_NAME);

    other.postMessage({ type: "token", accessToken: "rotated", expiresIn: 900 });
    await tick();

    expect(a.tokenStore.get()).toBe("rotated");
  });

  it("a tab that was never logged out keeps accepting token messages", async () => {
    const a = openTab();
    const other = new FakeBroadcastChannel(CHANNEL_NAME);

    other.postMessage({ type: "token", accessToken: "boot", expiresIn: 900 });
    await tick();

    expect(a.tokenStore.get()).toBe("boot");
  });
});

describe("tabSync.web: BroadcastChannel without navigator.locks (task 02-08)", () => {
  it("still broadcasts the token after a successful refresh", async () => {
    installBrowser({ locks: false });
    const a = openTab();
    const b = openTab();
    a.tokenStore.set("stale", 900);
    b.tokenStore.set("stale", 900);
    server.use(mswHttp.post(REFRESH_URL, () => tokens("fresh", 600)));

    await expect(a.refreshSession()).resolves.toEqual({ kind: "ok" });
    await tick();

    expect(locks.requested).toEqual([]); // no lock was involved
    const messages = sent("token");
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ type: "token", accessToken: "fresh" });
    expect(messages[0]?.expiresIn as number).toBeGreaterThan(0);
    expect(messages[0]?.expiresIn as number).toBeLessThanOrEqual(600);
    expect(b.tokenStore.get()).toBe("fresh");
  });

  it("does not broadcast a token for a failed refresh", async () => {
    installBrowser({ locks: false });
    const a = openTab();
    a.tokenStore.set("stale", 900);
    server.use(mswHttp.post(REFRESH_URL, () => problem(401, "TOKEN_EXPIRED")));

    await a.refreshSession();
    await tick();

    expect(sent("token")).toEqual([]);
  });
});
