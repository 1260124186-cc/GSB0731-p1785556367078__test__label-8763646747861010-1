const { createPage } = require("./helpers/pageHarness");

const PAGE = "pages/bookDetail/bookDetail";

describe("bookDetail 页面 - 题型/章节统计与学习进度", () => {
  test("初始化统计题型数量与章节列表", () => {
    const page = createPage(PAGE);
    page.onLoad({ bookId: "world-design" });
    // world-design: noun/short/essay 分布
    expect(page.data.typeStats.noun + page.data.typeStats.short + page.data.typeStats.essay).toBe(35);
    expect(page.data.chapters.map(c => c.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    // 每章 count 之和 = 全书题数
    const sum = page.data.chapters.reduce((s, c) => s + c.count, 0);
    expect(sum).toBe(35);
  });

  test("初始无浏览记录：进度为 0", () => {
    const page = createPage(PAGE);
    page.onLoad({ bookId: "design-art" });
    expect(page.data.viewedCount).toBe(0);
    expect(page.data.studyProgress).toBe(0);
  });

  test("学习进度按已浏览题目占比计算（四舍五入百分比）", () => {
    // design-art 共 28 题，浏览 7 题 -> 25%
    const da = require("../data/design-art.js").questions.slice(0, 7).map(q => q.id);
    getApp().globalData.studyRecord.viewedQuestions = da;
    const page = createPage(PAGE);
    page.onLoad({ bookId: "design-art" });
    expect(page.data.viewedCount).toBe(7);
    expect(page.data.studyProgress).toBe(25);
  });

  test("只统计本书的浏览题目，其它书的浏览不计入", () => {
    getApp().globalData.studyRecord.viewedQuestions = ["wd_noun_001", "cc_noun_001", "da_noun_001"];
    const page = createPage(PAGE);
    page.onLoad({ bookId: "design-art" });
    expect(page.data.viewedCount).toBe(1); // 仅 da_noun_001
  });

  test("onShow 重显：新增浏览记录后进度实时刷新", () => {
    const page = createPage(PAGE);
    page.onLoad({ bookId: "design-art" });
    expect(page.data.viewedCount).toBe(0);

    getApp().recordView("da_noun_001");
    page.onShow();
    expect(page.data.viewedCount).toBe(1);
    expect(page.data.studyProgress).toBe(Math.round((1 / 28) * 100));
  });

  test("进入题型/章节列表的跳转 URL 正确", () => {
    const page = createPage(PAGE);
    page.onLoad({ bookId: "world-design" });
    page.navigateToQuestionList({ currentTarget: { dataset: { type: "noun" } } });
    expect(wx.__calls.navigateTo[0].url).toContain("bookId=world-design");
    expect(wx.__calls.navigateTo[0].url).toContain("type=noun");

    page.navigateToChapter({ currentTarget: { dataset: { chapter: 2 } } });
    expect(wx.__calls.navigateTo[1].url).toContain("chapter=2");
  });
});
