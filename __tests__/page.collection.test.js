const { createPage } = require("./helpers/pageHarness");

const PAGE = "pages/collection/collection";

describe("collection 页面 - 登录态与收藏列表", () => {
  test("未登录：不加载收藏，isLoggedIn=false", () => {
    const page = createPage(PAGE);
    page.onLoad();
    expect(page.data.isLoggedIn).toBe(false);
    expect(page.data.collections).toEqual([]);
    expect(page.data.isLoading).toBe(false);
  });

  test("登录后按收藏倒序展示真实题目并带书名", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001", "cc_noun_001"];
    const page = createPage(PAGE);
    page.onShow();
    expect(page.data.collections.map(q => q.id)).toEqual(["cc_noun_001", "wd_noun_001"]);
    expect(page.data.collections[0].bookTitle.length).toBeGreaterThan(0);
    expect(page.data.collections.every(q => q.isCollected)).toBe(true);
  });

  test("失效 ID 会被过滤掉", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001", "ghost_999"];
    const page = createPage(PAGE);
    page.onShow();
    expect(page.data.collections.map(q => q.id)).toEqual(["wd_noun_001"]);
  });
});

describe("collection 页面 - 移除/清空与状态一致性", () => {
  let page;
  beforeEach(() => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001", "cc_noun_001", "da_noun_001"];
    page = createPage(PAGE);
    page.onShow();
  });

  test("移除单条：确认后从全局与列表同时删除", () => {
    page.removeCollection({ currentTarget: { dataset: { id: "cc_noun_001" } } });
    expect(getApp().globalData.studyRecord.collectedQuestions).not.toContain("cc_noun_001");
    expect(page.data.collections.some(q => q.id === "cc_noun_001")).toBe(false);
  });

  test("移除单条：取消则保留", () => {
    wx.__setModalResult({ confirm: false, cancel: true });
    page.removeCollection({ currentTarget: { dataset: { id: "cc_noun_001" } } });
    expect(getApp().globalData.studyRecord.collectedQuestions).toContain("cc_noun_001");
  });

  test("清空全部：确认后全局与列表清零", () => {
    page.clearAllCollections();
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.collections).toEqual([]);
    expect(page.data.filteredCollections).toEqual([]);
  });

  test("书籍/题型筛选联动 filteredCollections", () => {
    page.switchBookFilter({ currentTarget: { dataset: { filter: "world-design" } } });
    expect(page.data.filteredCollections.every(q => q.bookId === "world-design")).toBe(true);
    page.switchTypeFilter({ currentTarget: { dataset: { filter: "noun" } } });
    expect(page.data.filteredCollections.every(q => q.type === "noun" && q.bookId === "world-design")).toBe(true);
  });

  test("onShow 重显：其它页新增收藏后列表刷新", () => {
    getApp().addCollection("da_short_001");
    page.onShow();
    expect(page.data.collections.some(q => q.id === "da_short_001")).toBe(true);
  });
});
