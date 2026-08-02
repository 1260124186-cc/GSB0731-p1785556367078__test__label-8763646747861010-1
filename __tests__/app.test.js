const { createWxMock } = require("../test-utils/setup");

function loadApp(wxMock) {
  global.wx = wxMock;
  let appConfig = null;
  global.App = config => {
    appConfig = config;
    return config;
  };
  jest.isolateModules(() => {
    require("../app.js");
  });
  return appConfig;
}

describe("app.js - 启动初始化", () => {
  let wxMock;
  let app;

  beforeEach(() => {
    wxMock = createWxMock().wx;
    app = loadApp(wxMock);
  });

  test("globalData 包含三本书和三种题型元数据", () => {
    expect(app.globalData.books).toHaveLength(3);
    expect(app.globalData.books.map(b => b.id)).toEqual([
      "world-design",
      "chinese-craft",
      "design-art"
    ]);
    expect(app.globalData.questionTypes).toHaveLength(3);
    expect(app.globalData.questionTypes.map(t => t.id)).toEqual([
      "noun",
      "short",
      "essay"
    ]);
  });

  test("onLaunch 无云端环境 ID 时 cloudReady 为 false", () => {
    app.onLaunch();
    expect(app.globalData.cloudReady).toBe(false);
  });

  test("onLaunch 会写入 logs 存储", () => {
    app.onLaunch();
    expect(wxMock.setStorageSync).toHaveBeenCalled();
    const calls = wxMock.setStorageSync.mock.calls.map(c => c[0]);
    expect(calls).toContain("logs");
  });

  test("initStudyRecord 无历史记录时写入默认结构", () => {
    app.initStudyRecord();
    const setCalls = wxMock.setStorageSync.mock.calls;
    const studyCall = setCalls.find(c => c[0] === "studyRecord");
    expect(studyCall).toBeTruthy();
    expect(studyCall[1]).toEqual({
      totalQuestions: 0,
      completedQuestions: 0,
      collectedQuestions: [],
      viewedQuestions: [],
      dailyStudy: {},
      lastStudyDate: ""
    });
  });

  test("initUserInfo 无缓存时不改变默认登录状态", () => {
    app.initUserInfo();
    expect(app.globalData.isLoggedIn).toBe(false);
    expect(app.globalData.userInfo).toBeNull();
  });

  test("initUserInfo 有缓存时恢复登录状态", () => {
    wxMock.getStorageSync.mockImplementation(key => {
      if (key === "userInfo") return { nickName: "测试用户" };
      return "";
    });
    app.initUserInfo();
    expect(app.globalData.isLoggedIn).toBe(true);
    expect(app.globalData.userInfo).toEqual({ nickName: "测试用户" });
  });
});

describe("app.js - 学习记录与收藏", () => {
  let wxMock;
  let storage;
  let app;

  beforeEach(() => {
    const mockCtx = createWxMock();
    wxMock = mockCtx.wx;
    storage = mockCtx.storage;
    app = loadApp(wxMock);
    app.onLaunch();
  });

  test("updateStudyRecord 合并字段并写入 storage", () => {
    app.updateStudyRecord({ completedQuestions: 3 });
    expect(app.globalData.studyRecord.completedQuestions).toBe(3);
    expect(storage.studyRecord.completedQuestions).toBe(3);
  });

  test("addCollection 收藏新题目，不重复收藏", () => {
    app.addCollection("wd_noun_001");
    app.addCollection("wd_noun_001");
    app.addCollection("cc_noun_001");
    expect(app.globalData.studyRecord.collectedQuestions).toEqual([
      "wd_noun_001",
      "cc_noun_001"
    ]);
    expect(storage.studyRecord.collectedQuestions).toHaveLength(2);
  });

  test("removeCollection 取消收藏", () => {
    app.addCollection("wd_noun_001");
    app.addCollection("cc_noun_001");
    app.removeCollection("wd_noun_001");
    expect(app.globalData.studyRecord.collectedQuestions).toEqual(["cc_noun_001"]);
  });

  test("isCollected 正确返回收藏状态", () => {
    expect(app.isCollected("wd_noun_001")).toBe(false);
    app.addCollection("wd_noun_001");
    expect(app.isCollected("wd_noun_001")).toBe(true);
  });

  test("recordView 对同一题目不重复计数，但每日学习次数累加", () => {
    const RealDate = Date;
    const fixedToday = new RealDate("2026-08-01T10:00:00Z");
    global.Date = class extends RealDate {
      constructor(...args) {
        if (args.length === 0) return fixedToday;
        return new RealDate(...args);
      }
      static now() {
        return fixedToday.getTime();
      }
      toISOString(...args) {
        return fixedToday.toISOString(...args);
      }
    };

    app.recordView("wd_noun_001");
    app.recordView("wd_noun_001");
    app.recordView("wd_noun_002");

    expect(app.globalData.studyRecord.viewedQuestions).toEqual([
      "wd_noun_001",
      "wd_noun_002"
    ]);
    expect(app.globalData.studyRecord.completedQuestions).toBe(2);
    expect(app.globalData.studyRecord.dailyStudy["2026-08-01"]).toBe(3);
    expect(app.globalData.studyRecord.lastStudyDate).toBe("2026-08-01");

    global.Date = RealDate;
  });

  test("logout 清空用户信息和学习记录", () => {
    app.globalData.userInfo = { nickName: "test" };
    app.globalData.isLoggedIn = true;
    app.globalData.studyRecord.collectedQuestions = ["wd_noun_001"];

    app.logout();

    expect(app.globalData.userInfo).toBeNull();
    expect(app.globalData.isLoggedIn).toBe(false);
    expect(app.globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(wxMock.removeStorageSync).toHaveBeenCalledWith("userInfo");
    expect(wxMock.removeStorageSync).toHaveBeenCalledWith("studyRecord");
  });
});
