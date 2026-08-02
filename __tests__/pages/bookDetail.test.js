const {
  setupPageTest,
  makeEvent,
  resetMocks
} = require("../helpers/mockPage");

const worldDesignData = require("../../data/world-design.js");
const chineseCraftData = require("../../data/chinese-craft.js");
const designArtData = require("../../data/design-art.js");

describe("pages/bookDetail - 书籍详情页状态同步", () => {
  afterEach(() => {
    resetMocks();
  });

  describe("初始化数据", () => {
    test("加载 world-design 书籍信息和题型统计", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      expect(page.data.bookInfo.id).toBe("world-design");
      expect(page.data.bookInfo.title).toBe("世界现代设计史");
      expect(page.data.typeStats.noun).toBe(
        worldDesignData.questions.filter(q => q.type === "noun").length
      );
      expect(page.data.typeStats.short).toBe(
        worldDesignData.questions.filter(q => q.type === "short").length
      );
      expect(page.data.typeStats.essay).toBe(
        worldDesignData.questions.filter(q => q.type === "essay").length
      );
    });

    test("加载 chinese-craft 书籍信息", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "chinese-craft" });

      expect(page.data.bookInfo.title).toBe("中国工艺美术史");
      expect(page.data.typeStats.noun).toBe(
        chineseCraftData.questions.filter(q => q.type === "noun").length
      );
    });

    test("加载 design-art 书籍信息", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "design-art" });

      expect(page.data.bookInfo.title).toBe("设计艺术学概论");
      expect(page.data.typeStats.noun).toBe(
        designArtData.questions.filter(q => q.type === "noun").length
      );
    });

    test("questionTypes 包含三种题型及数量", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      expect(page.data.questionTypes).toHaveLength(3);
      const typeIds = page.data.questionTypes.map(t => t.id);
      expect(typeIds).toEqual(["noun", "short", "essay"]);
      page.data.questionTypes.forEach(t => {
        expect(t.count).toBeGreaterThan(0);
      });
    });
  });

  describe("章节列表", () => {
    test("按章节聚合题目数量", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      expect(page.data.chapters.length).toBeGreaterThan(0);
      page.data.chapters.forEach(ch => {
        expect(ch.chapter).toBeGreaterThanOrEqual(1);
        expect(ch.chapterName).toBeTruthy();
        expect(ch.count).toBeGreaterThan(0);
      });
    });

    test("章节按章号升序排列", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      for (let i = 1; i < page.data.chapters.length; i++) {
        expect(page.data.chapters[i].chapter).toBeGreaterThan(
          page.data.chapters[i - 1].chapter
        );
      }
    });

    test("每章题目数量之和等于总题数", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      const chapterTotal = page.data.chapters.reduce(
        (sum, ch) => sum + ch.count,
        0
      );
      expect(chapterTotal).toBe(worldDesignData.questions.length);
    });
  });

  describe("学习进度", () => {
    test("初始学习进度为0", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      expect(page.data.viewedCount).toBe(0);
      expect(page.data.studyProgress).toBe(0);
    });

    test("已浏览题目反映在学习进度中", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      ctx.app.recordView("wd_noun_001");
      ctx.app.recordView("wd_noun_002");
      ctx.app.recordView("wd_noun_003");
      page.updateProgress();

      expect(page.data.viewedCount).toBe(3);
      const expectedProgress = Math.round(
        (3 / worldDesignData.questions.length) * 100
      );
      expect(page.data.studyProgress).toBe(expectedProgress);
    });

    test("其他书的浏览记录不计入本书进度", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      ctx.app.recordView("cc_noun_001");
      ctx.app.recordView("da_noun_001");
      page.updateProgress();

      expect(page.data.viewedCount).toBe(0);
      expect(page.data.studyProgress).toBe(0);
    });

    test("onShow 刷新学习进度", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });
      expect(page.data.viewedCount).toBe(0);

      ctx.app.recordView("wd_noun_001");
      page.onShow();

      expect(page.data.viewedCount).toBe(1);
    });

    test("重复浏览同一题目不重复累计进度", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      ctx.app.recordView("wd_noun_001");
      ctx.app.recordView("wd_noun_001");
      ctx.app.recordView("wd_noun_001");
      page.updateProgress();

      expect(page.data.viewedCount).toBe(1);
    });
  });

  describe("页面跳转", () => {
    test("点击题型跳转到题目列表", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      page.navigateToQuestionList(makeEvent({ type: "noun" }));

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("bookId=world-design")
      });
      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("type=noun")
      });
    });

    test("点击章节跳转到题目列表", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      page.navigateToChapter(makeEvent({ chapter: 1 }));

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("chapter=1")
      });
    });

    test("随机练习跳转到随机模式列表", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/bookDetail/bookDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ bookId: "world-design" });

      page.startRandomStudy();

      expect(ctx.wx.navigateTo).toHaveBeenCalledWith({
        url: expect.stringContaining("mode=random")
      });
    });
  });
});
