// setupFilesAfterEnv: reset shared state before each test. We must mutate the
// existing globalData / studyRecord objects in place — utils/api.js and every
// page captured `getApp()` (and thus this app object) at require time, so
// replacing the object would leave those modules pointing at stale state.
beforeEach(() => {
  const app = global.__appInstance;
  app.globalData.cloudReady = false;
  app.globalData.userInfo = null;
  app.globalData.isLoggedIn = false;
  app.globalData.studyRecord = global.__defaultRecord();

  if (global.wx && global.wx.__reset) {
    global.wx.__reset();
  }
});
