module.exports = {
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.js"],
  testPathIgnorePatterns: ["node_modules/"],
  setupFiles: ["<rootDir>/jest.setup.js"],
  setupFilesAfterEnv: ["<rootDir>/jest.afterEnv.js"],
  // Cloud functions do `require('wx-server-sdk')`, a cloud-only dependency that
  // is not installed. Redirect it to our in-memory server SDK mock.
  moduleNameMapper: {
    "^wx-server-sdk$": "<rootDir>/__tests__/helpers/serverSdk.js"
  },
  verbose: true,
  collectCoverage: false,
  passWithNoTests: true
};
