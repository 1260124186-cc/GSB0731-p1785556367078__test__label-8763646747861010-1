const {
  setupPageTest,
  makeEvent,
  resetMocks
} = require("../helpers/mockPage");

describe("pages/collection - 收藏夹页状态同步", () => {
  afterEach(() => {
    resetMocks();
  });

  describe("未登录状态", () => {
    test("未登录时显示未登录状态", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.isLoggedIn).toBe(false);
      expect(page.data.isLoading).toBe(false);
      expect(page.data.collections).toEqual([]);
    });

    test("点击登录跳转登录页", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.handleLogin();

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: "/pages/login/login"
      });
    });
  });

  describe("已登录收藏列表", () => {
    test("加载收藏题目列表", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "cc_noun_001",
        "da_noun_001"
      ];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.collections.length).toBe(3);
      expect(page.data.filteredCollections.length).toBe(3);
      page.data.collections.forEach(q => {
        expect(q.isCollected).toBe(true);
        expect(q.bookTitle).toBeTruthy();
      });
    });

    test("收藏为空时显示空列表", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.collections).toEqual([]);
      expect(page.data.filteredCollections).toEqual([]);
    });

    test("收藏列表按最近收藏倒序排列", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "cc_noun_001",
        "da_noun_001"
      ];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.collections[0].id).toBe("da_noun_001");
      expect(page.data.collections[2].id).toBe("wd_noun_001");
    });

    test("无效的收藏ID被过滤", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "invalid_id"
      ];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      expect(page.data.collections.length).toBe(1);
      expect(page.data.collections[0].id).toBe("wd_noun_001");
    });
  });

  describe("收藏筛选", () => {
    let ctx;
    let page;

    beforeEach(() => {
      ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "wd_short_001",
        "cc_noun_001",
        "cc_essay_001",
        "da_noun_001"
      ];
      const config = ctx.loadPage("pages/collection/collection.js");
      page = ctx.createInstance(config);
      page.onLoad();
    });

    test("按书籍筛选", () => {
      page.switchBookFilter(makeEvent({ filter: "world-design" }));

      page.data.filteredCollections.forEach(q => {
        expect(q.bookId).toBe("world-design");
      });
      expect(page.data.filteredCollections.length).toBe(2);
    });

    test("按题型筛选", () => {
      page.switchTypeFilter(makeEvent({ filter: "essay" }));

      page.data.filteredCollections.forEach(q => {
        expect(q.type).toBe("essay");
      });
    });

    test("组合书籍和题型筛选", () => {
      page.switchBookFilter(makeEvent({ filter: "world-design" }));
      page.switchTypeFilter(makeEvent({ filter: "noun" }));

      expect(page.data.filteredCollections.length).toBe(1);
      expect(page.data.filteredCollections[0].id).toBe("wd_noun_001");
    });

    test("筛选「全部」恢复所有收藏", () => {
      page.switchBookFilter(makeEvent({ filter: "world-design" }));
      expect(page.data.filteredCollections.length).toBe(2);

      page.switchBookFilter(makeEvent({ filter: "all" }));
      expect(page.data.filteredCollections.length).toBe(5);
    });
  });

  describe("取消收藏", () => {
    test("取消收藏后从列表移除", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "cc_noun_001"
      ];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.removeCollection(makeEvent({ id: "wd_noun_001" }));

      expect(
        ctx.app.globalData.studyRecord.collectedQuestions
      ).not.toContain("wd_noun_001");
      expect(
        page.data.collections.find(q => q.id === "wd_noun_001")
      ).toBeUndefined();
      expect(ctx.wx.showToast).toHaveBeenCalled();
    });

    test("重复取消收藏不产生异常", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = ["wd_noun_001"];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.removeCollection(makeEvent({ id: "wd_noun_001" }));
      page.removeCollection(makeEvent({ id: "wd_noun_001" }));

      expect(ctx.app.globalData.studyRecord.collectedQuestions).toEqual([]);
    });
  });

  describe("清空收藏", () => {
    test("清空所有收藏", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = [
        "wd_noun_001",
        "cc_noun_001"
      ];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.clearAllCollections();

      expect(ctx.app.globalData.studyRecord.collectedQuestions).toEqual([]);
      expect(page.data.collections).toEqual([]);
      expect(page.data.filteredCollections).toEqual([]);
    });

    test("收藏夹为空时清空提示", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.clearAllCollections();

      expect(ctx.wx.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "收藏夹为空" })
      );
    });
  });

  describe("onShow 状态刷新", () => {
    test("页面重新显示时刷新收藏列表", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();
      expect(page.data.collections.length).toBe(0);

      ctx.app.addCollection("wd_noun_001");
      ctx.app.addCollection("cc_noun_001");
      page.onShow();

      expect(page.data.collections.length).toBe(2);
    });

    test("onShow 时同步登录状态", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();
      expect(page.data.isLoggedIn).toBe(false);

      ctx.app.globalData.isLoggedIn = true;
      page.onShow();
      expect(page.data.isLoggedIn).toBe(true);
    });
  });

  describe("跳转详情", () => {
    test("点击收藏题目跳转详情", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.globalData.studyRecord.collectedQuestions = ["wd_noun_001"];
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      page.navigateToDetail(makeEvent({ id: "wd_noun_001" }));

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("questionId=wd_noun_001")
      });
    });
  });

  describe("下拉刷新", () => {
    test("下拉刷新重新加载收藏", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/collection/collection.js");
      const page = ctx.createInstance(config);
      page.onLoad();

      ctx.app.addCollection("wd_noun_001");
      page.onPullDownRefresh();

      expect(page.data.collections.length).toBe(1);
      expect(ctx.wx.stopPullDownRefresh).toHaveBeenCalled();
    });
  });
});
