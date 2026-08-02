// app.js calls App({...}) at require time; our global App() captures the
// options object into global.__appOptions, which is the app instance.
require("../app");
const appInstance = global.__appOptions;

describe("app - 学习记录与统计副作用", () => {
  beforeEach(() => {
    // app.js methods read/write getApp().globalData.studyRecord, which
    // jest.afterEnv resets. Point the instance's globalData at the shared one.
    appInstance.globalData.studyRecord = getApp().globalData.studyRecord;
  });

  test("recordView 记录新题：completedQuestions 递增、当日计数 +1", () => {
    appInstance.recordView("wd_noun_001");
    const rec = appInstance.globalData.studyRecord;
    const today = new Date().toISOString().split("T")[0];
    expect(rec.viewedQuestions).toContain("wd_noun_001");
    expect(rec.completedQuestions).toBe(1);
    expect(rec.dailyStudy[today]).toBe(1);
    expect(rec.lastStudyDate).toBe(today);
  });

  test("recordView 重复浏览同题：completedQuestions 不再增长（去重）", () => {
    appInstance.recordView("wd_noun_001");
    appInstance.recordView("wd_noun_001");
    const rec = appInstance.globalData.studyRecord;
    expect(rec.viewedQuestions.filter(id => id === "wd_noun_001").length).toBe(1);
    expect(rec.completedQuestions).toBe(1);
  });

  test("recordView 每日计数按现状每次都自增（不区分新旧题）", () => {
    // 已知实现差异：dailyStudy 每次调用都 +1，即便是重复题目。
    appInstance.recordView("wd_noun_001");
    appInstance.recordView("wd_noun_001");
    appInstance.recordView("cc_noun_001");
    const today = new Date().toISOString().split("T")[0];
    expect(appInstance.globalData.studyRecord.dailyStudy[today]).toBe(3);
    // 但去重后已看题仅 2 道
    expect(appInstance.globalData.studyRecord.completedQuestions).toBe(2);
  });

  test("收藏：add / isCollected / remove 一致", () => {
    expect(appInstance.isCollected("wd_noun_002")).toBe(false);
    appInstance.addCollection("wd_noun_002");
    expect(appInstance.isCollected("wd_noun_002")).toBe(true);
    // 重复收藏不产生重复项
    appInstance.addCollection("wd_noun_002");
    expect(appInstance.globalData.studyRecord.collectedQuestions.filter(id => id === "wd_noun_002").length).toBe(1);
    appInstance.removeCollection("wd_noun_002");
    expect(appInstance.isCollected("wd_noun_002")).toBe(false);
  });

  test("updateStudyRecord 合并字段并写入本地存储", () => {
    appInstance.updateStudyRecord({ lastStudyDate: "2026-08-02" });
    expect(appInstance.globalData.studyRecord.lastStudyDate).toBe("2026-08-02");
    expect(wx.getStorageSync("studyRecord").lastStudyDate).toBe("2026-08-02");
  });
});
