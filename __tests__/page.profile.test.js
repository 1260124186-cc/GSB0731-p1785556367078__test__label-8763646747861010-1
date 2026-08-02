const { createPage } = require("./helpers/pageHarness");

const PAGE = "pages/profile/profile";

describe("profile 页面 - 学习统计与书籍进度", () => {
  test("初始统计：总题数 97，其余为 0，未登录", () => {
    const page = createPage(PAGE);
    page.onLoad();
    expect(page.data.isLoggedIn).toBe(false);
    expect(page.data.studyStats.totalQuestions).toBe(97);
    expect(page.data.studyStats.completedQuestions).toBe(0);
    expect(page.data.studyStats.collectedCount).toBe(0);
    expect(page.data.studyStats.studyDays).toBe(0);
  });

  test("统计跟随学习记录：完成数/收藏数/学习天数/今日数", () => {
    const today = new Date().toISOString().split("T")[0];
    getApp().globalData.studyRecord.completedQuestions = 5;
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001", "cc_noun_001"];
    getApp().globalData.studyRecord.dailyStudy = { "2026-01-01": 3, [today]: 4 };
    const page = createPage(PAGE);
    page.onShow();
    expect(page.data.studyStats.completedQuestions).toBe(5);
    expect(page.data.studyStats.collectedCount).toBe(2);
    expect(page.data.studyStats.studyDays).toBe(2);
    expect(page.data.studyStats.todayCount).toBe(4);
  });

  test("bookProgress 按书统计已浏览题数与百分比", () => {
    getApp().globalData.studyRecord.viewedQuestions = ["wd_noun_001", "wd_noun_002", "cc_noun_001"];
    const page = createPage(PAGE);
    page.onShow();
    const byId = Object.fromEntries(page.data.bookProgress.map(b => [b.id, b]));
    expect(byId["world-design"].viewedCount).toBe(2);
    expect(byId["world-design"].totalCount).toBe(35);
    expect(byId["world-design"].progress).toBe(Math.round((2 / 35) * 100));
    expect(byId["chinese-craft"].viewedCount).toBe(1);
    expect(byId["design-art"].viewedCount).toBe(0);
  });

  test("重复浏览不影响进度累计（已看题去重）", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().recordView("wd_noun_001");
    getApp().recordView("wd_noun_001");
    const page = createPage(PAGE);
    page.onShow();
    const wd = page.data.bookProgress.find(b => b.id === "world-design");
    expect(wd.viewedCount).toBe(1);
  });
});

describe("profile 页面 - 退出登录", () => {
  test("退出登录：清空登录态、学习记录归零、统计刷新", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.userInfo = { nickName: "考研人" };
    getApp().globalData.studyRecord.completedQuestions = 8;
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001"];
    getApp().globalData.studyRecord.viewedQuestions = ["wd_noun_001"];

    const page = createPage(PAGE);
    page.onShow();
    expect(page.data.isLoggedIn).toBe(true);

    page.handleLogout(); // showModal 默认确认
    expect(getApp().globalData.isLoggedIn).toBe(false);
    expect(getApp().globalData.userInfo).toBeNull();
    expect(page.data.isLoggedIn).toBe(false);
    // 统计被刷新为归零
    expect(page.data.studyStats.completedQuestions).toBe(0);
    expect(page.data.studyStats.collectedCount).toBe(0);
    expect(wx.getStorageSync("studyRecord")).toBe(""); // 已从存储移除
  });

  test("退出登录：取消则保持登录态与记录", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.studyRecord.completedQuestions = 8;
    const page = createPage(PAGE);
    page.onShow();

    wx.__setModalResult({ confirm: false, cancel: true });
    page.handleLogout();
    expect(getApp().globalData.isLoggedIn).toBe(true);
    expect(getApp().globalData.studyRecord.completedQuestions).toBe(8);
  });

  test("退出登录后再次进入：书籍进度回到 0", () => {
    getApp().globalData.isLoggedIn = true;
    getApp().globalData.studyRecord.viewedQuestions = ["wd_noun_001", "wd_noun_002"];
    const page = createPage(PAGE);
    page.onShow();
    expect(page.data.bookProgress.find(b => b.id === "world-design").viewedCount).toBe(2);

    page.handleLogout();
    page.onShow();
    expect(page.data.bookProgress.find(b => b.id === "world-design").viewedCount).toBe(0);
  });

  test("学习记录菜单：无记录时展示空提示", () => {
    const page = createPage(PAGE);
    page.onShow();
    page.showHistory();
    expect(wx.__calls.modal[0].content).toContain("暂无学习记录");
  });
});
