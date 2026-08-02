module.exports = {
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.js", "**/?(*.)+(spec|test).js"],
  testPathIgnorePatterns: ["node_modules/", "cloudfunctions/.*node_modules", "__tests__/helpers/"],
  verbose: true,
  collectCoverage: false,
  passWithNoTests: true
};
