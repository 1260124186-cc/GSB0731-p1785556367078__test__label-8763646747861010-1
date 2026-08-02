const { createPage } = require("./helpers/pageHarness");

const PAGE = "pages/questionList/questionList";

// questionList.loadMore uses setTimeout(300) to append a page of questions.
jest.useFakeTimers();

function loadList(page, options) {
  page.onLoad(options);
  // initData -> loadMore schedules a 300ms timer; flush it.
  jest.runOnlyPendingTimers();
}

describe("questionList 页面 - 加载/分页/筛选/状态同步", () => {
  let page;
  beforeEach(() => {
    page = createPage(PAGE);
  });

  test("onLoad 载入某本书全部题目并首屏分页展示", () => {
    loadList(page, { bookId: "world-design" });
    expect(page.data.questions.length).toBe(35);
    expect(page.data.displayQuestions.length).toBe(20); // pageSize
    expect(page.data.hasMore).toBe(true);
    expect(page.data.pageTitle).toBe("世界现代设计史");
  });

  test("按题型进入：只载入该题型题目", () => {
    loadList(page, { bookId: "world-design", type: "noun" });
    expect(page.data.questions.every(q => q.type === "noun")).toBe(true);
    expect(page.data.questions.length).toBe(26);
    expect(page.data.pageTitle).toBe("名词解释");
  });

  test("按章节进入：只载入该章节题目", () => {
    loadList(page, { bookId: "world-design", chapter: "1" });
    expect(page.data.questions.every(q => q.chapter === 1)).toBe(true);
    expect(page.data.questions.length).toBe(6);
    expect(page.data.pageTitle).toBe("第1章");
  });

  test("未登录时初始所有题目均为未学习（unread 筛选=全部）", () => {
    loadList(page, { bookId: "world-design" });
    page.switchFilter({ currentTarget: { dataset: { filter: "unread" } } });
    jest.runOnlyPendingTimers();
    expect(page.data.currentFilter).toBe("unread");
    expect(page.data.filteredQuestions.length).toBe(35);
    expect(page.data.filteredQuestions.every(q => !q.isViewed)).toBe(true);
  });

  test("已收藏筛选：只显示已收藏题目", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001", "wd_noun_003"];
    loadList(page, { bookId: "world-design" });
    page.switchFilter({ currentTarget: { dataset: { filter: "collected" } } });
    jest.runOnlyPendingTimers();
    expect(page.data.filteredQuestions.map(q => q.id).sort()).toEqual(["wd_noun_001", "wd_noun_003"]);
  });

  test("浏览记录联动：已浏览的题目在 unread 筛选中被排除", () => {
    getApp().globalData.studyRecord.viewedQuestions = ["wd_noun_001"];
    loadList(page, { bookId: "world-design" });
    page.switchFilter({ currentTarget: { dataset: { filter: "unread" } } });
    jest.runOnlyPendingTimers();
    expect(page.data.filteredQuestions.some(q => q.id === "wd_noun_001")).toBe(false);
    expect(page.data.filteredQuestions.length).toBe(34);
  });
});

describe("questionList 页面 - 收藏切换与页面重显", () => {
  let page;
  beforeEach(() => {
    getApp().globalData.isLoggedIn = true;
    page = createPage(PAGE);
    loadList(page, { bookId: "world-design" });
  });

  test("点击收藏：写入全局、列表状态同步、无重复数据", () => {
    page.toggleCollection({ currentTarget: { dataset: { id: "wd_noun_001", index: 0 } } });
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
    expect(page.data.displayQuestions[0].isCollected).toBe(true);

    // 再次点击同一项应为取消收藏（不产生重复）
    page.toggleCollection({ currentTarget: { dataset: { id: "wd_noun_001", index: 0 } } });
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.displayQuestions[0].isCollected).toBe(false);
  });

  test("未登录点击收藏：弹登录提示且不写入收藏", () => {
    getApp().globalData.isLoggedIn = false;
    page.toggleCollection({ currentTarget: { dataset: { id: "wd_noun_001", index: 0 } } });
    expect(wx.__calls.modal.length).toBe(1);
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual([]);
  });

  test("onShow 重显：从其它页新增的收藏会同步到当前列表", () => {
    // 模拟在详情页收藏了 wd_noun_002
    getApp().addCollection("wd_noun_002");
    page.onShow();
    const q = page.data.questions.find(x => x.id === "wd_noun_002");
    expect(q.isCollected).toBe(true);
  });

  test("onShow 在已有数据时不重置分页（displayQuestions 保留）", () => {
    const before = page.data.displayQuestions.length;
    page.onShow();
    expect(page.data.displayQuestions.length).toBe(before);
  });
});

describe("questionList 页面 - 触底加载更多", () => {
  test("onReachBottom 追加下一页且不重复", () => {
    const page = createPage(PAGE);
    loadList(page, { bookId: "world-design" });
    expect(page.data.displayQuestions.length).toBe(20);

    page.onReachBottom();
    jest.runOnlyPendingTimers();
    expect(page.data.displayQuestions.length).toBe(35); // 剩余 15
    expect(page.data.hasMore).toBe(false);

    const ids = page.data.displayQuestions.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
