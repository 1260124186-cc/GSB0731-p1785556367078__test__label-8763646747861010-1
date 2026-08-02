module.exports = {
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.js", "**/?(*.)+(spec|test).js"],
  testPathIgnorePatterns: ["node_modules/"],
  verbose: true,
  collectCoverage: false,
  passWithNoTests: true
};
