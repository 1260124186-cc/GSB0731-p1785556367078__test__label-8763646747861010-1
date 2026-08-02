module.exports = {
  env: {
    es2021: true,
    node: true,
    jest: true
  },
  extends: "eslint:recommended",
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module"
  },
  globals: {
    App: "readonly",
    Page: "readonly",
    Component: "readonly",
    Behavior: "readonly",
    wx: "readonly",
    getApp: "readonly",
    getCurrentPages: "readonly"
  },
  rules: {
    indent: ["error", 2],
    "linebreak-style": ["error", "unix"],
    quotes: ["error", "double"],
    semi: ["error", "always"],
    "no-console": "off",
    "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }]
  },
  ignorePatterns: ["node_modules/", "cloudfunctions/**/node_modules/"]
};
