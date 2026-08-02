const {
  setupPageTest,
  makeEvent,
  resetMocks
} = require("../helpers/mockPage");

const worldDesignData = require("../../data/world-design.js");

describe("pages/questionList - 题目列表页状态同步", () => {
  let ctx;
  let page;

  beforeEach(() => {
    jest.useFakeTimers();
    ctx = setupPageTest();
    const config = ctx.loadPage("pages/questionList/questionList.js");
    page = ctx.createInstance(config);
    page.onLoad({ bookId: "world-design" });
    jest.advanceTimersByTime(300);
  });

  afterEach(() => {
    jest.useRealTimers();
    resetMocks();
  });

  describe("初始化与数据加载", () => {
    test("加载 world-design 全部题目并标记未学习/未收藏", () => {
      expect(page.data.questions.length).toBe(worldDesignData.questions.length);
      page.data.questions.forEach(q => {
        expect(q.bookId).toBe("world-design");
        expect(q.isCollected).toBe(false);
        expect(q.isViewed).toBe(false);
      });
    });

    test("默认显示第一页（20条）", () => {
      expect(page.data.displayQuestions.length).toBe(20);
      expect(page.data.currentPage).toBe(2);
      expect(page.data.hasMore).toBe(true);
    });

    test("每页题目带有 isCollected 和 isViewed 状态", () => {
      page.data.displayQuestions.forEach(q => {
        expect(q).toHaveProperty("isCollected");
        expect(q).toHaveProperty("isViewed");
      });
    });

    test("设置导航栏标题为书名", () => {
      expect(ctx.wx.setNavigationBarTitle).toHaveBeenCalledWith({
        title: "世界现代设计史"
      });
    });
  });

  describe("分页加载", () => {
    test("触底加载更多题目", () => {
      const firstPageCount = page.data.displayQuestions.length;
      page.onReachBottom();
      jest.advanceTimersByTime(300);

      expect(page.data.displayQuestions.length).toBeGreaterThan(firstPageCount);
    });

    test("加载完全部题目后 hasMore 为 false", () => {
      for (let i = 0; i < 5; i++) {
        page.onReachBottom();
        jest.advanceTimersByTime(300);
      }
      expect(page.data.displayQuestions.length).toBe(
        worldDesignData.questions.length
      );
      expect(page.data.hasMore).toBe(false);
    });

    test("加载中时重复触发 loadMore 不会重复加载", () => {
      page.setData.mockClear();
      page.data.isLoading = true;
      page.loadMore();
      jest.advanceTimersByTime(300);
      expect(page.data.displayQuestions.length).toBe(20);
    });
  });

  describe("筛选 - 全部/未学习/已收藏", () => {
    test("切换到「未学习」筛选只显示未浏览题目", () => {
      const viewedIds = ["wd_noun_001", "wd_noun_002"];
      ctx.app.globalData.studyRecord.viewedQuestions = viewedIds;
      page.onShow();

      page.switchFilter(makeEvent({ filter: "unread" }));
      jest.advanceTimersByTime(300);

      page.data.displayQuestions.forEach(q => {
        expect(viewedIds).not.toContain(q.id);
        expect(q.isViewed).toBe(false);
      });
    });

    test("切换到「已收藏」筛选只显示收藏题目", () => {
      ctx.app.globalData.studyRecord.collectedQuestions = ["wd_noun_001", "wd_noun_003"];
      page.onShow();

      page.switchFilter(makeEvent({ filter: "collected" }));
      jest.advanceTimersByTime(300);

      page.data.displayQuestions.forEach(q => {
        expect(q.isCollected).toBe(true);
      });
    });

    test("切换回「全部」显示所有题目", () => {
      page.switchFilter(makeEvent({ filter: "unread" }));
      jest.advanceTimersByTime(300);

      page.switchFilter(makeEvent({ filter: "all" }));
      jest.advanceTimersByTime(300);

      expect(page.data.displayQuestions.length).toBeGreaterThan(0);
    });
  });

  describe("收藏状态同步", () => {
    test("未登录时点击收藏弹出登录提示", () => {
      ctx.app.globalData.isLoggedIn = false;
      page.onShow();

      page.toggleCollection(makeEvent({ id: "wd_noun_001", index: 0 }));

      expect(ctx.wx.showModal).toHaveBeenCalled();
      expect(ctx.wx._navigationHistory).toContain("/pages/login/login");
    });

    test("登录后收藏题目，列表状态立即更新", () => {
      ctx.app.globalData.isLoggedIn = true;
      page.onShow();

      page.toggleCollection(makeEvent({ id: "wd_noun_001", index: 0 }));

      expect(ctx.app.globalData.studyRecord.collectedQuestions).toContain("wd_noun_001");
      expect(page.data.displayQuestions[0].isCollected).toBe(true);
      expect(ctx.wx.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "已收藏" })
      );
    });

    test("重复收藏同一题目不会产生重复数据", () => {
      ctx.app.globalData.isLoggedIn = true;
      page.onShow();

      page.toggleCollection(makeEvent({ id: "wd_noun_001", index: 0 }));
      page.toggleCollection(makeEvent({ id: "wd_noun_001", index: 0 }));
      page.toggleCollection(makeEvent({ id: "wd_noun_001", index: 0 }));

      const collected = ctx.app.globalData.studyRecord.collectedQuestions;
      expect(collected.filter(id => id === "wd_noun_001")).toHaveLength(1);
    });

    test("取消收藏后列表状态更新", () => {
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.addCollection("wd_noun_001");
      page.onShow();

      page.toggleCollection(makeEvent({ id: "wd_noun_001", index: 0 }));

      expect(
        ctx.app.globalData.studyRecord.collectedQuestions
      ).not.toContain("wd_noun_001");
      expect(page.data.displayQuestions[0].isCollected).toBe(false);
    });
  });

  describe("onShow 状态刷新", () => {
    test("页面重新显示时刷新收藏和浏览状态", () => {
      ctx.app.globalData.isLoggedIn = true;
      ctx.app.addCollection("wd_noun_005");
      ctx.app.recordView("wd_noun_010");

      page.onShow();

      const collectedQ = page.data.questions.find(q => q.id === "wd_noun_005");
      const viewedQ = page.data.questions.find(q => q.id === "wd_noun_010");
      expect(collectedQ.isCollected).toBe(true);
      expect(viewedQ.isViewed).toBe(true);
    });

    test("onShow 时题目列表为空则重新初始化", () => {
      page.setData({ questions: [] });
      page.onShow();
      jest.advanceTimersByTime(300);
      expect(page.data.questions.length).toBe(worldDesignData.questions.length);
    });
  });

  describe("按题型和章节筛选", () => {
    test("onLoad 传入 type 参数只显示该题型", () => {
      const ctx2 = setupPageTest();
      const config2 = ctx2.loadPage("pages/questionList/questionList.js");
      const page2 = ctx2.createInstance(config2);
      page2.onLoad({ bookId: "world-design", type: "essay" });
      jest.advanceTimersByTime(300);

      page2.data.questions.forEach(q => expect(q.type).toBe("essay"));
      resetMocks();
    });

    test("onLoad 传入 chapter 参数只显示该章节", () => {
      const ctx2 = setupPageTest();
      const config2 = ctx2.loadPage("pages/questionList/questionList.js");
      const page2 = ctx2.createInstance(config2);
      page2.onLoad({ bookId: "world-design", chapter: "1" });
      jest.advanceTimersByTime(300);

      page2.data.questions.forEach(q => expect(q.chapter).toBe(1));
      resetMocks();
    });
  });

  describe("跳转到题目详情", () => {
    test("点击题目跳转到详情页并携带 questionId", () => {
      page.navigateToDetail(makeEvent({ id: "wd_noun_001", index: 0 }));

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("questionId=wd_noun_001")
      });
    });
  });

  describe("下拉刷新", () => {
    test("下拉刷新重新加载数据", () => {
      page.onPullDownRefresh();
      jest.advanceTimersByTime(300);
      expect(page.data.questions.length).toBe(worldDesignData.questions.length);
      expect(ctx.wx.stopPullDownRefresh).toHaveBeenCalled();
    });
  });
});
