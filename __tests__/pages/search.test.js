const {
  setupPageTest,
  makeEvent,
  resetMocks
} = require("../helpers/mockPage");

describe("pages/search - 搜索页状态同步", () => {
  let ctx;
  let page;

  beforeEach(() => {
    jest.useFakeTimers();
    ctx = setupPageTest({ searchHistory: ["包豪斯", "青铜器"] });
    const config = ctx.loadPage("pages/search/search.js");
    page = ctx.createInstance(config);
    page.onLoad();
  });

  afterEach(() => {
    jest.useRealTimers();
    resetMocks();
  });

  describe("搜索历史", () => {
    test("onLoad 从本地存储加载搜索历史", () => {
      expect(page.data.searchHistory).toEqual(["包豪斯", "青铜器"]);
    });

    test("搜索时保存关键词到历史（去重并置顶）", () => {
      page.setData({ keyword: "包豪斯" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      expect(page.data.searchHistory[0]).toBe("包豪斯");
      expect(
        page.data.searchHistory.filter(h => h === "包豪斯")
      ).toHaveLength(1);
      expect(ctx.wx.setStorageSync).toHaveBeenCalledWith(
        "searchHistory",
        expect.arrayContaining(["包豪斯"])
      );
    });

    test("新搜索关键词插入历史顶部", () => {
      page.setData({ keyword: "瓷器" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      expect(page.data.searchHistory[0]).toBe("瓷器");
      expect(page.data.searchHistory).toContain("包豪斯");
    });

    test("搜索历史最多保留10条", () => {
      for (let i = 0; i < 15; i++) {
        page.setData({ keyword: `关键词${i}` });
        page.doSearch();
      }
      jest.advanceTimersByTime(300);

      expect(page.data.searchHistory.length).toBeLessThanOrEqual(10);
    });

    test("清空搜索历史", () => {
      page.clearHistory();

      expect(page.data.searchHistory).toEqual([]);
      expect(ctx.wx.removeStorageSync).toHaveBeenCalledWith("searchHistory");
    });

    test("点击历史关键词触发搜索", () => {
      page.onHistoryTap(makeEvent({ keyword: "青铜器" }));
      jest.advanceTimersByTime(300);

      expect(page.data.keyword).toBe("青铜器");
      expect(page.data.hasSearched).toBe(true);
      expect(page.data.searchResults.length).toBeGreaterThan(0);
    });

    test("点击热门关键词触发搜索", () => {
      page.onHotKeywordTap(makeEvent({ keyword: "包豪斯" }));
      jest.advanceTimersByTime(300);

      expect(page.data.keyword).toBe("包豪斯");
      expect(page.data.searchResults.length).toBeGreaterThan(0);
    });
  });

  describe("关键词搜索", () => {
    test("空关键词提示输入", () => {
      page.setData({ keyword: "" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      expect(ctx.wx.showToast).toHaveBeenCalled();
      expect(page.data.hasSearched).toBe(false);
    });

    test("搜索「包豪斯」返回相关题目", () => {
      page.setData({ keyword: "包豪斯" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      expect(page.data.searchResults.length).toBeGreaterThan(0);
      page.data.searchResults.forEach(q => {
        const text = `${q.question} ${q.answer} ${(q.keywords || []).join(" ")}`;
        expect(text.toLowerCase()).toContain("包豪斯");
      });
    });

    test("搜索结果包含书名和收藏状态", () => {
      page.setData({ keyword: "彩陶" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      page.data.searchResults.forEach(q => {
        expect(q).toHaveProperty("bookTitle");
        expect(q).toHaveProperty("isCollected");
        expect(q.bookId).toBe("chinese-craft");
      });
    });

    test("搜索无结果时返回空数组", () => {
      page.setData({ keyword: "不存在的关键词xyz123" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      expect(page.data.searchResults).toEqual([]);
    });
  });

  describe("搜索筛选", () => {
    beforeEach(() => {
      page.setData({ keyword: "设计" });
      page.doSearch();
      jest.advanceTimersByTime(300);
    });

    test("按书籍筛选搜索结果", () => {
      page.switchBookFilter(makeEvent({ filter: "design-art" }));
      jest.advanceTimersByTime(300);

      page.data.searchResults.forEach(q => {
        expect(q.bookId).toBe("design-art");
      });
    });

    test("按题型筛选搜索结果", () => {
      page.switchTypeFilter(makeEvent({ filter: "essay" }));
      jest.advanceTimersByTime(300);

      page.data.searchResults.forEach(q => {
        expect(q.type).toBe("essay");
      });
    });

    test("组合书籍和题型筛选", () => {
      page.switchBookFilter(makeEvent({ filter: "world-design" }));
      jest.advanceTimersByTime(300);
      page.switchTypeFilter(makeEvent({ filter: "noun" }));
      jest.advanceTimersByTime(300);

      page.data.searchResults.forEach(q => {
        expect(q.bookId).toBe("world-design");
        expect(q.type).toBe("noun");
      });
    });

    test("未搜索时切换筛选不触发搜索", () => {
      const ctx2 = setupPageTest();
      const config2 = ctx2.loadPage("pages/search/search.js");
      const page2 = ctx2.createInstance(config2);
      page2.onLoad();

      page2.switchBookFilter(makeEvent({ filter: "world-design" }));
      jest.advanceTimersByTime(300);
      expect(page2.data.hasSearched).toBe(false);
      resetMocks();
    });
  });

  describe("收藏状态同步", () => {
    test("未登录时点击收藏弹出登录提示", () => {
      ctx.app.globalData.isLoggedIn = false;
      page.setData({ keyword: "设计" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      page.toggleCollection(makeEvent({ id: "wd_noun_012", index: 0 }));

      expect(ctx.wx.showModal).toHaveBeenCalled();
    });

    test("登录后收藏搜索结果中的题目", () => {
      ctx.app.globalData.isLoggedIn = true;
      page.setData({ keyword: "包豪斯" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      const targetId = page.data.searchResults[0].id;
      page.toggleCollection(makeEvent({ id: targetId, index: 0 }));

      expect(ctx.app.globalData.studyRecord.collectedQuestions).toContain(targetId);
      expect(page.data.searchResults[0].isCollected).toBe(true);
    });

    test("onShow 刷新收藏状态", () => {
      ctx.app.globalData.isLoggedIn = true;
      page.setData({ keyword: "包豪斯" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      const targetId = page.data.searchResults[0].id;
      ctx.app.addCollection(targetId);
      page.onShow();

      expect(page.data.searchResults[0].isCollected).toBe(true);
    });

    test("重复收藏不产生重复数据", () => {
      ctx.app.globalData.isLoggedIn = true;
      page.setData({ keyword: "包豪斯" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      const targetId = page.data.searchResults[0].id;
      page.toggleCollection(makeEvent({ id: targetId, index: 0 }));
      page.toggleCollection(makeEvent({ id: targetId, index: 0 }));
      page.toggleCollection(makeEvent({ id: targetId, index: 0 }));

      const collected = ctx.app.globalData.studyRecord.collectedQuestions;
      expect(collected.filter(id => id === targetId)).toHaveLength(1);
    });
  });

  describe("输入与清空", () => {
    test("onInputChange 更新关键词", () => {
      page.onInputChange({ detail: { value: "测试" } });
      expect(page.data.keyword).toBe("测试");
    });

    test("clearInput 清空关键词和结果", () => {
      page.setData({ keyword: "设计", hasSearched: true });
      page.clearInput();

      expect(page.data.keyword).toBe("");
      expect(page.data.searchResults).toEqual([]);
      expect(page.data.hasSearched).toBe(false);
    });
  });

  describe("跳转详情", () => {
    test("点击搜索结果跳转题目详情", () => {
      page.setData({ keyword: "彩陶" });
      page.doSearch();
      jest.advanceTimersByTime(300);

      page.navigateToDetail(makeEvent({ id: "cc_noun_001" }));

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("questionId=cc_noun_001")
      });
    });
  });
});
