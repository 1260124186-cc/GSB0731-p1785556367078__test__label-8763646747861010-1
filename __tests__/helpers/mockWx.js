function createWxMock(initialStorage = {}) {
  const storage = { ...initialStorage };

  const wx = {
    cloud: null,
    getStorageSync: jest.fn(key => storage[key]),
    setStorageSync: jest.fn((key, value) => {
      storage[key] = value;
    }),
    removeStorageSync: jest.fn(key => {
      delete storage[key];
    }),
    showLoading: jest.fn(),
    hideLoading: jest.fn(),
    showToast: jest.fn(),
    showModal: jest.fn(),
    _storage: storage
  };

  return wx;
}

function createAppMock(overrides = {}) {
  const defaultStudyRecord = {
    totalQuestions: 0,
    completedQuestions: 0,
    collectedQuestions: [],
    viewedQuestions: [],
    dailyStudy: {},
    lastStudyDate: ""
  };

  return {
    globalData: {
      cloudReady: false,
      userInfo: null,
      isLoggedIn: false,
      studyRecord: { ...defaultStudyRecord },
      books: [],
      questionTypes: [],
      ...overrides.globalData
    }
  };
}

function installWxGlobals(wx) {
  global.wx = wx;
}

function installGetApp(app) {
  global.getApp = jest.fn(() => app);
}

function installAppMock() {
  let capturedApp = null;
  global.App = jest.fn(appConfig => {
    capturedApp = appConfig;
  });
  return {
    getApp: () => capturedApp
  };
}

function resetMocks() {
  delete global.wx;
  delete global.getApp;
  delete global.App;
  jest.resetModules();
}

module.exports = {
  createWxMock,
  createAppMock,
  installWxGlobals,
  installGetApp,
  installAppMock,
  resetMocks
};
