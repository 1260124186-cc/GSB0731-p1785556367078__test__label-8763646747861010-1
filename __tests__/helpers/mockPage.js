const path = require("path");
const {
  installWxGlobals,
  resetMocks
} = require("./mockWx");

function createPageWx(initialStorage = {}) {
  const storage = { ...initialStorage };
  const navigationHistory = [];

  const wx = {
    cloud: null,
    getStorageSync: jest.fn(key => storage[key]),
    setStorageSync: jest.fn((key, value) => {
      storage[key] = value;
    }),
    removeStorageSync: jest.fn(key => {
      delete storage[key];
    }),
    navigateTo: jest.fn(opts => {
      navigationHistory.push(opts.url);
    }),
    redirectTo: jest.fn(),
    switchTab: jest.fn(),
    navigateBack: jest.fn(),
    showToast: jest.fn(),
    showModal: jest.fn(opts => {
      if (opts && opts.success) {
        opts.success({ confirm: true, cancel: false });
      }
    }),
    showLoading: jest.fn(),
    hideLoading: jest.fn(),
    setNavigationBarTitle: jest.fn(),
    setClipboardData: jest.fn(opts => {
      if (opts && opts.success) opts.success();
    }),
    stopPullDownRefresh: jest.fn(),
    _storage: storage,
    _navigationHistory: navigationHistory
  };

  return wx;
}

function setupPageTest(initialStorage = {}) {
  jest.resetModules();
  const wx = createPageWx(initialStorage);
  installWxGlobals(wx);

  let appConfig = null;
  global.App = jest.fn(config => {
    appConfig = config;
  });

  require(path.resolve(__dirname, "../../app.js"));

  const app = {
    globalData: JSON.parse(JSON.stringify(appConfig.globalData)),
    ...appConfig
  };
  app.onLaunch();

  global.getApp = jest.fn(() => app);

  let pageConfig = null;
  global.Page = jest.fn(config => {
    pageConfig = config;
  });

  return {
    app,
    wx,
    loadPage(pageRelativePath) {
      pageConfig = null;
      require(path.resolve(__dirname, "../../", pageRelativePath));
      return pageConfig;
    },
    createInstance(config) {
      const instance = {
        data: JSON.parse(JSON.stringify(config.data || {})),
        setData: jest.fn(function(updates) {
          Object.keys(updates).forEach(key => {
            this.data[key] = updates[key];
          });
        })
      };

      Object.keys(config).forEach(key => {
        if (typeof config[key] === "function") {
          instance[key] = config[key].bind(instance);
        }
      });

      return instance;
    }
  };
}

function makeEvent(dataset = {}, detail = {}) {
  return {
    currentTarget: { dataset, id: "" },
    target: { dataset, id: "" },
    detail
  };
}

module.exports = {
  createPageWx,
  setupPageTest,
  makeEvent,
  resetMocks
};
