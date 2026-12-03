const preset = require("jest-expo/jest-preset");

module.exports = {
  preset: "jest-expo",
  // Some ESM-only packages ship .mjs files: run them through the same Babel transform.
  transform: { "\\.mjs$": preset.transform["\\.[jt]sx?$"] },
  setupFilesAfterEnv: ["<rootDir>/src/test/setup.ts"],
  // expo-router's renderRouter calls jest.useFakeTimers() with no options. Faking setImmediate
  // and nextTick makes Node's fetch (so MSW) hang: keep them real in every fake-timer install.
  fakeTimers: { doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] },
  testPathIgnorePatterns: ["/node_modules/", "/e2e/", "/dist/"],
  testEnvironment: "<rootDir>/src/test/environment.js",
  // MSW 3 and its dependencies are ESM only: transform them with the React Native ones.
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|expo-.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|standard-navigation|msw|cookie|tough-cookie|@msw/.*|@mswjs/.*|until-async|rettime|headers-polyfill|outvariant|is-node-process|strict-event-emitter|@open-draft/.*|openapi-msw|openapi-fetch)/)",
  ],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
};
