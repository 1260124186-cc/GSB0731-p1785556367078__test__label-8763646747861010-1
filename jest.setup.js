// setupFiles: runs before the test framework is installed, and before any
// module (utils/api.js, page modules) is required. utils/api.js and every page
// cache `const app = getApp()` at require time, so the global getApp/App/Page/wx
// must exist here — not merely in beforeEach.
const { createWxMock } = require("./__tests__/helpers/env");

global.wx = createWxMock();

// A holder whose .current is the single app instance returned by getApp().
// Pages and utils cache the *reference* returned here, so we must never swap
// this object out — only mutate its globalData in place (see jest.afterEnv.js).
const holder = {};
global.getApp = () => holder.current;

global.App = (options) => {
  holder.current = options;
  global.__appInstance = options;
  global.__appOptions = options;
  return options;
};
global.Page = (options) => {
  global.__pageOptions = options;
  return options;
};
global.getCurrentPages = () => [];

// Require the real app.js so getApp() returns an instance carrying both the
// app methods (recordView/addCollection/...) and globalData (books,
// questionTypes, studyRecord) that pages depend on.
require("./app");

global.__defaultRecord = () => ({
  totalQuestions: 0,
  completedQuestions: 0,
  collectedQuestions: [],
  viewedQuestions: [],
  dailyStudy: {},
  lastStudyDate: ""
});
