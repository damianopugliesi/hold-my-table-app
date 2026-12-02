const ReactNativeEnvironment = require('jest-expo/src/preset/nativeEnvironment');

// jest-expo replaces the network globals with native-module stubs that MSW cannot intercept.
// Keep the Node ones (fetch, Request, Response, Headers) so src/test/setup.ts can restore them,
// and resolve packages with the Node export condition because MSW's server needs its Node build.
class TestEnvironment extends ReactNativeEnvironment {
  customExportConditions = ['require', 'node', 'default'];

  constructor(config, context) {
    super(config, context);
    const { fetch, Request, Response, Headers } = this.global;
    this.global.__nodeNetwork = { fetch, Request, Response, Headers };
  }
}

module.exports = TestEnvironment;
module.exports.TestEnvironment = TestEnvironment;
