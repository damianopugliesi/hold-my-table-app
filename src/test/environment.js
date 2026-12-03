// jest-expo has no `exports` map, no public environment entry and no option to keep Node's
// network globals. The only public handle on its environment is the `testEnvironment` path of
// its preset (jest-expo/jest-preset), so extend that instead of the private src/ path.
const ReactNativeEnvironment = require(require('jest-expo/jest-preset').testEnvironment);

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
