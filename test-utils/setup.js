function createWxMock() {
  const storage = {};
  const wx = {
    getStorageSync: jest.fn(key => (Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : "")),
    setStorageSync: jest.fn((key, value) => {
      storage[key] = value;
    }),
    removeStorageSync: jest.fn(key => {
      delete storage[key];
    }),
    cloud: undefined,
    showLoading: jest.fn(),
    hideLoading: jest.fn(),
    showToast: jest.fn(),
    showModal: jest.fn(),
    navigateTo: jest.fn(),
    switchTab: jest.fn(),
    redirectTo: jest.fn()
  };
  return { wx, storage };
}

function installAppMock() {
  let registered = null;
  global.App = config => {
    registered = config;
    return config;
  };
  global.getApp = () => registered;
  return {
    getAppInstance: () => registered
  };
}

function loadAppWithWx(wx) {
  global.wx = wx;
  let appConfig = null;
  global.App = config => {
    appConfig = config;
    return config;
  };
  global.getApp = () => appConfig;
  jest.isolateModules(() => {
    require("../app.js");
  });
  return appConfig;
}

module.exports = {
  createWxMock,
  installAppMock,
  loadAppWithWx
};
