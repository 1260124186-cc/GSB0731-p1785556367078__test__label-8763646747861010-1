const {
  setupPageTest,
  makeEvent,
  resetMocks
} = require("../helpers/mockPage");

const worldDesignData = require("../../data/world-design.js");
const chineseCraftData = require("../../data/chinese-craft.js");
const designArtData = require("../../data/design-art.js");

const TOTAL_QUESTIONS =
  worldDesignData.questions.length +
  chineseCraftData.questions.length +
  designArtData.questions.length;

describe("pages/profile - 个人中心页状态同步", () => {
  afterEach(() => {
    resetMocks();
  });

  describe("未登录状态", () => {
    test("未登录时不显示用户信息", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.isLoggedIn).toBe(false);
      expect(page.data.userInfo).toBeNull();
    });

    test("未登录时统计数据仍显示总题数", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.studyStats.totalQuestions).toBe(TOTAL_QUESTIONS);
      expect(page.data.studyStats.completedQuestions).toBe(0);
      expect(page.data.studyStats.collectedCount).toBe(0);
    });

    test("点击登录跳转登录页", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.handleLogin();

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: "/pages/login/login"
      });
    });
  });

  describe("已登录学习统计", () => {
    test("显示用户信息和学习统计", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.userInfo = { nickName: "测试用户" };
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.isLoggedIn).toBe(true);
      expect(page.data.userInfo.nickName).toBe("测试用户");
      expect(page.data.studyStats.totalQuestions).toBe(TOTAL_QUESTIONS);
    });

    test("显示已完成题目数", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.completedQuestions = 15;
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.studyStats.completedQuestions).toBe(15);
    });

    test("显示收藏数量", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "cc_noun_001"
      ];
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.studyStats.collectedCount).toBe(2);
    });

    test("显示学习天数", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.dailyStudy = {
        "2024-01-01": 5,
        "2024-01-02": 3,
        "2024-01-03": 7
      };
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.studyStats.studyDays).toBe(3);
    });

    test("显示今日学习数量", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const today = new Date().toISOString().split("T")[0];
      ctx.app.globalData.studyRecord.dailyStudy = { [today]: 8 };
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.studyStats.todayCount).toBe(8);
    });
  });

  describe("各书学习进度", () => {
    test("显示三本书的进度", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.bookProgress).toHaveLength(3);
      const bookIds = page.data.bookProgress.map(b => b.id);
      expect(bookIds).toContain("world-design");
      expect(bookIds).toContain("chinese-craft");
      expect(bookIds).toContain("design-art");
    });

    test("每本书进度包含 totalCount、viewedCount、progress", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.data.bookProgress.forEach(book => {
        expect(book.totalCount).toBeGreaterThan(0);
        expect(book.viewedCount).toBe(0);
        expect(book.progress).toBe(0);
      });
    });

    test("浏览记录反映在各书进度中", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.recordView("wd_noun_001");
      ctx.app.recordView("wd_noun_002");
      ctx.app.recordView("cc_noun_001");
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      const wd = page.data.bookProgress.find(b => b.id === "world-design");
      expect(wd.viewedCount).toBe(2);

      const cc = page.data.bookProgress.find(b => b.id === "chinese-craft");
      expect(cc.viewedCount).toBe(1);

      const da = page.data.bookProgress.find(b => b.id === "design-art");
      expect(da.viewedCount).toBe(0);
    });

    test("进度百分比计算正确", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const wdTotal = worldDesignData.questions.length;
      for (let i = 1; i <= 10; i++) {
        const id = `wd_noun_${String(i).padStart(3, "0")}`;
        ctx.app.recordView(id);
      }
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      const wd = page.data.bookProgress.find(b => b.id === "world-design");
      expect(wd.viewedCount).toBe(10);
      expect(wd.progress).toBe(Math.round((10 / wdTotal) * 100));
    });
  });

  describe("onShow 状态刷新", () => {
    test("页面重新显示时刷新统计数据", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();
      expect(page.data.studyStats.completedQuestions).toBe(0);

      ctx.app.globalData.studyRecord.completedQuestions = 20;
      page.onShow();

      expect(page.data.studyStats.completedQuestions).toBe(20);
    });

    test("onShow 刷新后登录状态同步", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();
      expect(page.data.isLoggedIn).toBe(false);

      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.userInfo = { nickName: "新用户" };
      page.onShow();

      expect(page.data.isLoggedIn).toBe(true);
      expect(page.data.userInfo.nickName).toBe("新用户");
    });
  });

  describe("退出登录", () => {
    test("确认退出后清除登录状态和学习记录", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.userInfo = { nickName: "测试用户" };
      ctx.app.globalData.studyRecord = {
        totalQuestions: 100,
        completedQuestions: 50,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001"],
        dailyStudy: { "2024-01-01": 5 },
        lastStudyDate: "2024-01-01"
      };
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.handleLogout();

      expect(ctx.app.globalData.isLoggedIn).toBe(false);
      expect(ctx.app.globalData.userInfo).toBeNull();
      expect(ctx.app.globalData.studyRecord.completedQuestions).toBe(0);
      expect(ctx.app.globalData.studyRecord.collectedQuestions).toEqual([]);
      expect(ctx.wx.removeStorageSync).toHaveBeenCalledWith("userInfo");
      expect(ctx.wx.removeStorageSync).toHaveBeenCalledWith("studyRecord");
      expect(ctx.wx.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "已退出登录" })
      );
    });

    test("退出后页面统计数据重置", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.completedQuestions = 30;
      ctx.app.globalData.studyRecord.collectedQuestions = ["wd_noun_001"];
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.handleLogout();

      expect(page.data.isLoggedIn).toBe(false);
      expect(page.data.studyStats.completedQuestions).toBe(0);
      expect(page.data.studyStats.collectedCount).toBe(0);
      expect(page.data.bookProgress.every(b => b.viewedCount === 0)).toBe(true);
    });

    test("退出登录后收藏夹和浏览记录清空", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.addCollection("wd_noun_001");
      ctx.app.addCollection("cc_noun_001");
      ctx.app.recordView("wd_noun_001");
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.handleLogout();

      expect(ctx.app.globalData.studyRecord.collectedQuestions).toEqual([]);
      expect(ctx.app.globalData.studyRecord.viewedQuestions).toEqual([]);
    });
  });

  describe("清除学习记录", () => {
    test("确认清除后重置学习记录", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord = {
        totalQuestions: 100,
        completedQuestions: 50,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001"],
        dailyStudy: { "2024-01-01": 5 },
        lastStudyDate: "2024-01-01"
      };
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.clearStudyRecord();

      expect(ctx.app.globalData.studyRecord.completedQuestions).toBe(0);
      expect(ctx.app.globalData.studyRecord.collectedQuestions).toEqual([]);
      expect(ctx.app.globalData.studyRecord.viewedQuestions).toEqual([]);
      expect(ctx.app.globalData.studyRecord.dailyStudy).toEqual({});
      expect(page.data.studyStats.completedQuestions).toBe(0);
      expect(page.data.bookProgress.every(b => b.viewedCount === 0)).toBe(true);
    });
  });

  describe("菜单点击", () => {
    test("点击收藏菜单跳转收藏页", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      const collectionItem = page.data.menuItems.find(m => m.id === "collection");
      page.handleMenuClick(makeEvent({ item: collectionItem }));

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: "/pages/collection/collection"
      });
    });

    test("点击学习记录弹出历史记录", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.studyRecord.dailyStudy = {
        "2024-01-01": 5,
        "2024-01-02": 3
      };
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      const historyItem = page.data.menuItems.find(m => m.id === "history");
      page.handleMenuClick(makeEvent({ item: historyItem }));

      expect(ctx.wx.showModal).toHaveBeenCalled();
    });
  });

  describe("分享", () => {
    test("onShareAppMessage 返回分享信息", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/profile/profile.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      const share = page.onShareAppMessage();
      expect(share.title).toBeTruthy();
      expect(share.path).toBe("/pages/index/index");
    });
  });
});
