/* eslint-disable @typescript-eslint/no-require-imports -- jest.isolateModules needs require to load a fresh module */
/**
 * Task 05b-07: device theme preference store (docs/tasks/05b-fixes-07-appearance-theme.md, ACs 1,
 * 3, 4; chapter 05b item 5, user decision: web `localStorage` key `hmt-theme`, native in memory).
 *
 * Assumed contract of `src/theme/themePreference.ts`:
 *   export type ThemePreference = "system" | "light" | "dark";
 *   export const themePreference: {
 *     get(): ThemePreference;                              // read synchronously, no async init
 *     set(next: ThemePreference): void;                    // updates get() and notifies at once
 *     subscribe(listener: () => void): () => void;         // returns the unsubscribe function
 *   };
 * The value is read from storage when the module is first loaded (a "reload" is a fresh module).
 * On the web the stored value is the preference itself ("system" | "light" | "dark"); a missing
 * or unknown value, or a throwing storage, means "system"; a throwing write falls back to memory.
 * On native nothing is read or written outside memory.
 */
import type { ThemePreference } from "./themePreference";

type Store = {
  get(): ThemePreference;
  set(next: ThemePreference): void;
  subscribe(listener: () => void): () => void;
};

const globals = globalThis as unknown as Record<string, unknown>;
const KEY = "hmt-theme";

type FakeStorage = Storage & { data: Map<string, string> };

function fakeStorage(seed: Record<string, string> = {}): FakeStorage {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: jest.fn((k: string) => data.get(k) ?? null),
    setItem: jest.fn((k: string, v: string) => {
      data.set(k, v);
    }),
    removeItem: jest.fn((k: string) => {
      data.delete(k);
    }),
    clear: jest.fn(() => data.clear()),
    key: jest.fn(() => null),
    get length() {
      return data.size;
    },
  } as unknown as FakeStorage;
}

function install(storage: Storage | undefined) {
  if (storage) {
    Object.defineProperty(globals, "localStorage", {
      value: storage,
      configurable: true,
      writable: true,
    });
  }
}

/** A fresh module instance = a page load, on the given platform. */
function load(os: "web" | "ios"): Store {
  let store: Store | undefined;
  jest.isolateModules(() => {
    const { Platform } = require("react-native") as typeof import("react-native");
    jest.replaceProperty(Platform, "OS", os);
    store = (require("./themePreference") as { themePreference: Store }).themePreference;
  });
  return store as Store;
}

afterEach(() => {
  delete globals.localStorage;
  jest.restoreAllMocks();
});

describe("themePreference on the web", () => {
  it("is system when nothing is stored", () => {
    install(fakeStorage());
    expect(load("web").get()).toBe("system");
  });

  it.each(["light", "dark", "system"] as const)("reads the stored %s at load", (value) => {
    install(fakeStorage({ [KEY]: value }));
    expect(load("web").get()).toBe(value);
  });

  it.each(["", "blue", "DARK", "null", "{}"])("treats the unknown value %j as system", (value) => {
    install(fakeStorage({ [KEY]: value }));
    expect(load("web").get()).toBe("system");
  });

  it("persists a choice under hmt-theme and a reload sees it", () => {
    const storage = fakeStorage();
    install(storage);
    load("web").set("dark");
    expect(storage.data.get(KEY)).toBe("dark");
    expect(load("web").get()).toBe("dark");
    load("web").set("light");
    expect(load("web").get()).toBe("light");
  });

  it("choosing system again is remembered as system", () => {
    install(fakeStorage({ [KEY]: "dark" }));
    const store = load("web");
    store.set("system");
    expect(store.get()).toBe("system");
    expect(load("web").get()).toBe("system");
  });

  it("is system, without throwing, when reading the storage throws (private mode)", () => {
    const storage = fakeStorage();
    (storage.getItem as jest.Mock).mockImplementation(() => {
      throw new Error("denied");
    });
    install(storage);
    expect(load("web").get()).toBe("system");
  });

  it("is system when localStorage does not exist", () => {
    delete globals.localStorage;
    expect(load("web").get()).toBe("system");
  });

  it("keeps the choice in memory, and notifies, when writing the storage throws", () => {
    const storage = fakeStorage();
    (storage.setItem as jest.Mock).mockImplementation(() => {
      throw new Error("quota");
    });
    install(storage);
    const store = load("web");
    const listener = jest.fn();
    store.subscribe(listener);
    expect(() => store.set("dark")).not.toThrow();
    expect(store.get()).toBe("dark");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("themePreference subscription", () => {
  it("notifies every subscriber on set and stops after unsubscribe", () => {
    install(fakeStorage());
    const store = load("web");
    const a = jest.fn();
    const b = jest.fn();
    const offA = store.subscribe(a);
    store.subscribe(b);
    store.set("dark");
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(store.get()).toBe("dark");
    offA();
    store.set("light");
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
  });
});

describe("themePreference on native", () => {
  it("starts as system, ignoring any storage", () => {
    install(fakeStorage({ [KEY]: "dark" }));
    expect(load("ios").get()).toBe("system");
  });

  it("keeps the choice in memory only", () => {
    const storage = fakeStorage();
    install(storage);
    const store = load("ios");
    const listener = jest.fn();
    store.subscribe(listener);
    store.set("dark");
    expect(store.get()).toBe("dark");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.data.size).toBe(0);
  });
});
