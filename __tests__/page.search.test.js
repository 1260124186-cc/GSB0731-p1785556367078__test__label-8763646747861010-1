const { createPage } = require("./helpers/pageHarness");

const PAGE = "pages/search/search";

// doSearch appends results after setTimeout(300).
jest.useFakeTimers();

function search(page, keyword) {
  page.setData({ keyword });
  page.doSearch();
  jest.runOnlyPendingTimers();
}

describe("search 页面 - 搜索历史", () => {
  let page;
  beforeEach(() => {
    page = createPage(PAGE);
    page.onLoad();
  });

  test("首次搜索写入历史（最新在前）", () => {
    search(page, "包豪斯");
    expect(page.data.searchHistory[0]).toBe("包豪斯");
    expect(wx.getStorageSync("searchHistory")).toEqual(["包豪斯"]);
  });

  test("重复关键词去重且置顶，不产生重复历史", () => {
    search(page, "包豪斯");
    search(page, "青铜器");
    search(page, "包豪斯");
    expect(page.data.searchHistory).toEqual(["包豪斯", "青铜器"]);
  });

  test("历史最多保留 10 条", () => {
    for (let i = 0; i < 12; i++) {
      search(page, `关键词${i}`);
    }
    expect(page.data.searchHistory.length).toBe(10);
    expect(page.data.searchHistory[0]).toBe("关键词11");
  });

  test("onLoad 从本地存储恢复历史", () => {
    wx.setStorageSync("searchHistory", ["瓷器", "漆器"]);
    const fresh = createPage(PAGE);
    fresh.onLoad();
    expect(fresh.data.searchHistory).toEqual(["瓷器", "漆器"]);
  });

  test("清空历史：确认后清空 data 与存储", () => {
    search(page, "包豪斯");
    page.clearHistory();
    expect(page.data.searchHistory).toEqual([]);
    expect(wx.getStorageSync("searchHistory")).toBe("");
  });

  test("清空历史：取消则保留", () => {
    search(page, "包豪斯");
    wx.__setModalResult({ confirm: false, cancel: true });
    page.clearHistory();
    expect(page.data.searchHistory).toEqual(["包豪斯"]);
  });
});

describe("search 页面 - 搜索结果与筛选", () => {
  let page;
  beforeEach(() => {
    page = createPage(PAGE);
    page.onLoad();
  });

  test("命中题干/关键词返回结果并带上书名", () => {
    search(page, "工艺美术运动");
    expect(page.data.searchResults.length).toBeGreaterThan(0);
    expect(page.data.searchResults[0].bookTitle.length).toBeGreaterThan(0);
  });

  test("搜索覆盖 relatedPeople（约翰·拉斯金 命中 wd_noun_001）", () => {
    search(page, "约翰·拉斯金");
    expect(page.data.searchResults.some(q => q.id === "wd_noun_001")).toBe(true);
  });

  test("空关键词提示且不搜索", () => {
    page.setData({ keyword: "   " });
    page.doSearch();
    expect(wx.__calls.toast.some(t => t.title === "请输入搜索关键词")).toBe(true);
    expect(page.data.hasSearched).toBe(false);
  });

  test("切换书籍筛选后自动重搜且只保留该书结果", () => {
    search(page, "设计");
    page.switchBookFilter({ currentTarget: { dataset: { filter: "design-art" } } });
    jest.runOnlyPendingTimers();
    expect(page.data.searchResults.every(q => q.bookId === "design-art")).toBe(true);
  });
});

describe("search 页面 - 收藏态跨页同步", () => {
  let page;
  beforeEach(() => {
    getApp().globalData.isLoggedIn = true;
    page = createPage(PAGE);
    page.onLoad();
    search(page, "工艺美术运动");
  });

  test("列表内收藏写入全局且当前结果状态同步", () => {
    const idx = page.data.searchResults.findIndex(q => q.id === "wd_noun_001");
    page.toggleCollection({ currentTarget: { dataset: { id: "wd_noun_001", index: idx } } });
    expect(getApp().globalData.studyRecord.collectedQuestions).toContain("wd_noun_001");
    expect(page.data.searchResults[idx].isCollected).toBe(true);
  });

  test("onShow 重显：其它页收藏的题目会刷新为已收藏", () => {
    const target = page.data.searchResults[0].id;
    getApp().addCollection(target);
    page.onShow();
    expect(page.data.searchResults[0].isCollected).toBe(true);
  });
});
