const { createPage } = require("./helpers/pageHarness");

const PAGE = "pages/questionDetail/questionDetail";

// loadQuestion schedules setTimeout(navigateBack, 1500) when a question is
// missing; use fake timers so no real timer leaks past the test run.
jest.useFakeTimers();

describe("questionDetail 页面 - 浏览记录与重复打开", () => {
  let page;
  beforeEach(() => {
    getApp().globalData.isLoggedIn = true;
    page = createPage(PAGE);
  });

  test("登录后打开题目：记录浏览、completedQuestions+1、当日计数+1", () => {
    page.onLoad({ questionId: "wd_noun_001" });
    const rec = getApp().globalData.studyRecord;
    expect(rec.viewedQuestions).toContain("wd_noun_001");
    expect(rec.completedQuestions).toBe(1);
    const today = new Date().toISOString().split("T")[0];
    expect(rec.dailyStudy[today]).toBe(1);
    expect(page.data.question.id).toBe("wd_noun_001");
  });

  test("重复打开同一题：viewedQuestions 不重复累计、completedQuestions 不变", () => {
    page.onLoad({ questionId: "wd_noun_001" });
    // 再次加载同题（如通过相关题/返回）
    page.loadQuestion("wd_noun_001");
    page.loadQuestion("wd_noun_001");
    const rec = getApp().globalData.studyRecord;
    expect(rec.viewedQuestions.filter(id => id === "wd_noun_001").length).toBe(1);
    expect(rec.completedQuestions).toBe(1);
  });

  test("未登录打开题目：不记录浏览、不计入学习进度", () => {
    getApp().globalData.isLoggedIn = false;
    page.onLoad({ questionId: "wd_noun_001" });
    const rec = getApp().globalData.studyRecord;
    expect(rec.viewedQuestions).toEqual([]);
    expect(rec.completedQuestions).toBe(0);
    expect(page.data.isCollected).toBe(false);
  });

  test("打开不存在的题目：提示并返回", () => {
    page.onLoad({ questionId: "ghost_999" });
    expect(wx.__calls.toast.some(t => t.title === "题目不存在")).toBe(true);
    expect(page.data.question).toBeNull();
  });
});

describe("questionDetail 页面 - 上下题跳转", () => {
  let page;
  beforeEach(() => {
    getApp().globalData.isLoggedIn = true;
    page = createPage(PAGE);
  });

  test("同书同题型内计算 prev/next；首题无上一题", () => {
    page.onLoad({ questionId: "wd_noun_001" });
    expect(page.data.prevQuestion).toBeNull();
    expect(page.data.nextQuestion.id).toBe("wd_noun_002");
    expect(page.data.currentIndex).toBe(0);
    expect(page.data.totalCount).toBe(26); // world-design 名词解释共 26 题
  });

  test("goNext / goPrev 在题目间跳转并同步 currentIndex", () => {
    page.onLoad({ questionId: "wd_noun_001" });
    page.goNext();
    expect(page.data.question.id).toBe("wd_noun_002");
    expect(page.data.currentIndex).toBe(1);
    expect(page.data.prevQuestion.id).toBe("wd_noun_001");

    page.goPrev();
    expect(page.data.question.id).toBe("wd_noun_001");
    expect(page.data.currentIndex).toBe(0);
  });

  test("跳转到下一题会记录新题的浏览（进度累加）", () => {
    page.onLoad({ questionId: "wd_noun_001" });
    page.goNext();
    const rec = getApp().globalData.studyRecord;
    expect(rec.viewedQuestions).toEqual(expect.arrayContaining(["wd_noun_001", "wd_noun_002"]));
    expect(rec.completedQuestions).toBe(2);
  });
});

describe("questionDetail 页面 - 收藏与登录态", () => {
  let page;
  beforeEach(() => {
    getApp().globalData.isLoggedIn = true;
    page = createPage(PAGE);
    page.onLoad({ questionId: "wd_noun_001" });
  });

  test("toggleCollection 收藏/取消，无重复数据", () => {
    page.toggleCollection();
    expect(page.data.isCollected).toBe(true);
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);

    page.toggleCollection();
    expect(page.data.isCollected).toBe(false);
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual([]);

    // 收藏两次同一题不产生重复
    page.toggleCollection();
    page.data.isCollected = false; // 模拟状态被外部覆盖
    getApp().addCollection("wd_noun_001");
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
  });

  test("onShow 同步收藏态：其它页取消收藏后重显应变为未收藏", () => {
    getApp().addCollection("wd_noun_001");
    page.onShow();
    expect(page.data.isCollected).toBe(true);

    getApp().removeCollection("wd_noun_001");
    page.onShow();
    expect(page.data.isCollected).toBe(false);
  });

  test("退出登录后 onShow：收藏态清零、isLoggedIn=false", () => {
    getApp().addCollection("wd_noun_001");
    page.onShow();
    expect(page.data.isCollected).toBe(true);

    getApp().logout();
    page.onShow();
    expect(page.data.isLoggedIn).toBe(false);
    expect(page.data.isCollected).toBe(false);
  });

  test("未登录点击收藏：弹登录提示，不写入收藏", () => {
    getApp().logout();
    page.data.isLoggedIn = false;
    page.toggleCollection();
    expect(wx.__calls.modal.length).toBe(1);
    expect(getApp().globalData.studyRecord.collectedQuestions).toEqual([]);
  });
});
