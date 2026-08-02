// Minimal wx global mock: synchronous storage backed by an in-memory map,
// plus an optional wx.cloud that can be enabled per-test to exercise the
// cloud code paths in utils/cloudApi.js.
const { createCloudMock } = require("./cloudDb");

function createWxMock() {
  let store = {};
  // Records of UI-side effects so tests can assert navigation / toasts, etc.
  let calls = {
    toast: [],
    modal: [],
    navigateTo: [],
    navigateBack: [],
    redirectTo: [],
    switchTab: [],
    setNavigationBarTitle: [],
    setClipboardData: []
  };
  // Default answer for wx.showModal's success callback. Tests can override via
  // wx.__setModalResult({ confirm: false }) to exercise the cancel branch.
  let modalResult = { confirm: true, cancel: false };

  const wx = {
    setStorageSync(key, value) {
      store[key] = value;
    },
    getStorageSync(key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : "";
    },
    removeStorageSync(key) {
      delete store[key];
    },

    showToast(opts) {
      calls.toast.push(opts);
    },
    showModal(opts) {
      calls.modal.push(opts);
      if (opts && typeof opts.success === "function") {
        opts.success(modalResult);
      }
    },
    navigateTo(opts) {
      calls.navigateTo.push(opts);
    },
    navigateBack(opts) {
      calls.navigateBack.push(opts || {});
    },
    redirectTo(opts) {
      calls.redirectTo.push(opts);
    },
    switchTab(opts) {
      calls.switchTab.push(opts);
    },
    setNavigationBarTitle(opts) {
      calls.setNavigationBarTitle.push(opts);
    },
    stopPullDownRefresh() {},
    setClipboardData(opts) {
      calls.setClipboardData.push(opts);
      if (opts && typeof opts.success === "function") {
        opts.success();
      }
    },

    // cloud is undefined by default (local mode). Tests opt in via enableCloud().
    cloud: undefined,

    __calls: calls,
    __setModalResult(result) {
      modalResult = result;
    },
    __reset() {
      store = {};
      wx.cloud = undefined;
      modalResult = { confirm: true, cancel: false };
      calls = wx.__calls = {
        toast: [],
        modal: [],
        navigateTo: [],
        navigateBack: [],
        redirectTo: [],
        switchTab: [],
        setNavigationBarTitle: [],
        setClipboardData: []
      };
    },
    // Test helper: turn on the cloud database mock seeded with the real bank.
    __enableCloud() {
      wx.cloud = createCloudMock();
      return wx.cloud;
    }
  };

  return wx;
}

module.exports = { createWxMock };
