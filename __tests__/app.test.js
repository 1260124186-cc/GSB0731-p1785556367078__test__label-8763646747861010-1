const {
  createWxMock,
  installWxGlobals,
  installAppMock,
  resetMocks
} = require("./helpers/mockWx");

function loadApp(initialStorage = {}) {
  jest.resetModules();
  const wx = createWxMock(initialStorage);
  installWxGlobals(wx);
  const appCapture = installAppMock();
  require("../app.js");
  const app = appCapture.getApp();
  app.onLaunch();
  return { app, wx };
}

describe("app.js - 学习记录与收藏", () => {
  let app;
  let wx;

  beforeEach(() => {
    const loaded = loadApp();
    app = loaded.app;
    wx = loaded.wx;
  });

  afterEach(() => {
    resetMocks();
  });

  describe("onLaunch 初始化", () => {
    test("初始化时设置默认学习记录", () => {
      expect(app.globalData.studyRecord).toBeDefined();
      expect(app.globalData.studyRecord.totalQuestions).toBe(0);
      expect(app.globalData.studyRecord.completedQuestions).toBe(0);
      expect(app.globalData.studyRecord.collectedQuestions).toEqual([]);
      expect(app.globalData.studyRecord.viewedQuestions).toEqual([]);
      expect(app.globalData.studyRecord.dailyStudy).toEqual({});
      expect(app.globalData.studyRecord.lastStudyDate).toBe("");
    });

    test("初始化时将默认学习记录写入存储", () => {
      expect(wx.setStorageSync).toHaveBeenCalledWith(
        "studyRecord",
        expect.objectContaining({
          totalQuestions: 0,
          completedQuestions: 0,
          collectedQuestions: [],
          viewedQuestions: []
        })
      );
    });

    test("包含三本书的配置", () => {
      expect(app.globalData.books).toHaveLength(3);
      const bookIds = app.globalData.books.map(b => b.id);
      expect(bookIds).toContain("world-design");
      expect(bookIds).toContain("chinese-craft");
      expect(bookIds).toContain("design-art");
    });

    test("包含三种题型配置", () => {
      expect(app.globalData.questionTypes).toHaveLength(3);
      const typeIds = app.globalData.questionTypes.map(t => t.id);
      expect(typeIds).toEqual(["noun", "short", "essay"]);
    });
  });

  describe("initUserInfo", () => {
    test("存储中无用户信息时保持未登录状态", () => {
      expect(app.globalData.isLoggedIn).toBe(false);
      expect(app.globalData.userInfo).toBeNull();
    });

    test("存储中有用户信息时恢复登录状态", () => {
      const userInfo = { nickName: "测试用户", avatarUrl: "test.png" };
      const { app: appWithUser } = loadApp({ userInfo });

      expect(appWithUser.globalData.isLoggedIn).toBe(true);
      expect(appWithUser.globalData.userInfo).toEqual(userInfo);
    });
  });

  describe("initStudyRecord", () => {
    test("存储中有学习记录时恢复记录", () => {
      const savedRecord = {
        totalQuestions: 100,
        completedQuestions: 10,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001"],
        dailyStudy: { "2024-01-01": 5 },
        lastStudyDate: "2024-01-01"
      };
      const { app: appWithRecord } = loadApp({ studyRecord: savedRecord });

      expect(appWithRecord.globalData.studyRecord).toEqual(savedRecord);
    });
  });

  describe("updateStudyRecord", () => {
    test("更新学习记录并持久化到存储", () => {
      app.updateStudyRecord({ completedQuestions: 5 });

      expect(app.globalData.studyRecord.completedQuestions).toBe(5);
      expect(wx.setStorageSync).toHaveBeenCalledWith(
        "studyRecord",
        expect.objectContaining({ completedQuestions: 5 })
      );
    });

    test("部分更新不影响其他字段", () => {
      app.updateStudyRecord({ collectedQuestions: ["wd_noun_001"] });

      expect(app.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
      expect(app.globalData.studyRecord.viewedQuestions).toEqual([]);
      expect(app.globalData.studyRecord.completedQuestions).toBe(0);
    });
  });

  describe("addCollection - 添加收藏", () => {
    test("添加题目到收藏列表", () => {
      app.addCollection("wd_noun_001");

      expect(app.globalData.studyRecord.collectedQuestions).toContain("wd_noun_001");
    });

    test("重复收藏同一题目不会重复添加", () => {
      app.addCollection("cc_noun_001");
      app.addCollection("cc_noun_001");

      const collections = app.globalData.studyRecord.collectedQuestions;
      expect(collections.filter(id => id === "cc_noun_001")).toHaveLength(1);
    });

    test("收藏多道题目", () => {
      app.addCollection("wd_noun_001");
      app.addCollection("cc_noun_002");
      app.addCollection("da_noun_003");

      expect(app.globalData.studyRecord.collectedQuestions).toHaveLength(3);
    });

    test("收藏后持久化到存储", () => {
      app.addCollection("wd_noun_001");

      expect(wx.setStorageSync).toHaveBeenCalledWith(
        "studyRecord",
        expect.objectContaining({
          collectedQuestions: ["wd_noun_001"]
        })
      );
    });
  });

  describe("removeCollection - 取消收藏", () => {
    beforeEach(() => {
      app.addCollection("wd_noun_001");
      app.addCollection("cc_noun_002");
    });

    test("从收藏列表中移除指定题目", () => {
      app.removeCollection("wd_noun_001");

      expect(app.globalData.studyRecord.collectedQuestions).not.toContain("wd_noun_001");
      expect(app.globalData.studyRecord.collectedQuestions).toContain("cc_noun_002");
    });

    test("移除不存在的收藏不报错", () => {
      expect(() => app.removeCollection("nonexistent")).not.toThrow();
      expect(app.globalData.studyRecord.collectedQuestions).toHaveLength(2);
    });
  });

  describe("isCollected - 判断是否收藏", () => {
    test("已收藏返回 true", () => {
      app.addCollection("wd_noun_001");
      expect(app.isCollected("wd_noun_001")).toBe(true);
    });

    test("未收藏返回 false", () => {
      expect(app.isCollected("nonexistent")).toBe(false);
    });
  });

  describe("recordView - 记录学习", () => {
    test("浏览题目后添加到 viewedQuestions", () => {
      app.recordView("wd_noun_001");

      expect(app.globalData.studyRecord.viewedQuestions).toContain("wd_noun_001");
    });

    test("重复浏览同一题目不重复记录", () => {
      app.recordView("cc_noun_001");
      app.recordView("cc_noun_001");

      const viewed = app.globalData.studyRecord.viewedQuestions;
      expect(viewed.filter(id => id === "cc_noun_001")).toHaveLength(1);
    });

    test("浏览题目后更新 completedQuestions 数量", () => {
      app.recordView("wd_noun_001");
      expect(app.globalData.studyRecord.completedQuestions).toBe(1);

      app.recordView("cc_noun_002");
      expect(app.globalData.studyRecord.completedQuestions).toBe(2);
    });

    test("记录今日学习数量到 dailyStudy", () => {
      const today = new Date().toISOString().split("T")[0];

      app.recordView("wd_noun_001");
      expect(app.globalData.studyRecord.dailyStudy[today]).toBe(1);

      app.recordView("cc_noun_002");
      expect(app.globalData.studyRecord.dailyStudy[today]).toBe(2);
    });

    test("更新 lastStudyDate 为今天", () => {
      const today = new Date().toISOString().split("T")[0];

      app.recordView("wd_noun_001");
      expect(app.globalData.studyRecord.lastStudyDate).toBe(today);
    });

    test("浏览记录持久化到存储", () => {
      app.recordView("wd_noun_001");

      expect(wx.setStorageSync).toHaveBeenCalledWith(
        "studyRecord",
        expect.objectContaining({
          viewedQuestions: ["wd_noun_001"],
          completedQuestions: 1
        })
      );
    });
  });

  describe("logout - 退出登录", () => {
    beforeEach(() => {
      app.globalData.userInfo = { nickName: "测试用户" };
      app.globalData.isLoggedIn = true;
      app.globalData.studyRecord = {
        totalQuestions: 50,
        completedQuestions: 10,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001"],
        dailyStudy: { "2024-01-01": 5 },
        lastStudyDate: "2024-01-01"
      };
    });

    test("清除用户信息", () => {
      app.logout();

      expect(app.globalData.userInfo).toBeNull();
      expect(app.globalData.isLoggedIn).toBe(false);
    });

    test("重置学习记录为默认值", () => {
      app.logout();

      expect(app.globalData.studyRecord.totalQuestions).toBe(0);
      expect(app.globalData.studyRecord.completedQuestions).toBe(0);
      expect(app.globalData.studyRecord.collectedQuestions).toEqual([]);
      expect(app.globalData.studyRecord.viewedQuestions).toEqual([]);
      expect(app.globalData.studyRecord.dailyStudy).toEqual({});
      expect(app.globalData.studyRecord.lastStudyDate).toBe("");
    });

    test("从存储中移除用户信息和学习记录", () => {
      app.logout();

      expect(wx.removeStorageSync).toHaveBeenCalledWith("userInfo");
      expect(wx.removeStorageSync).toHaveBeenCalledWith("studyRecord");
    });
  });
});

describe("app.js - 云环境初始化", () => {
  afterEach(() => {
    resetMocks();
  });

  test("CLOUD_ENV_ID 为空时 cloudReady 为 false", () => {
    const { app } = loadApp();
    expect(app.globalData.cloudReady).toBe(false);
  });
});
