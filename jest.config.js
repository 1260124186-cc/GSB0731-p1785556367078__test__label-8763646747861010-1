module.exports = {
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.js", "**/?(*.)+(spec|test).js"],
  testPathIgnorePatterns: ["node_modules/", "cloudfunctions/"],
  verbose: true,
  collectCoverage: false,
  passWithNoTests: true
};
