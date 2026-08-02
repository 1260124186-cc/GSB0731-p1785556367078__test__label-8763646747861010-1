const api = require("../utils/api");
const facts = require("./helpers/dataFacts");

describe("api - 题库读取与书籍/章节/题型筛选", () => {
  test("getAllQuestions 返回全部 97 题（三本书合并）", () => {
    expect(api.getAllQuestions().length).toBe(facts.TOTAL);
  });

  test("getQuestionsByBook 按书返回对应数量", () => {
    expect(api.getQuestionsByBook("world-design").length).toBe(35);
    expect(api.getQuestionsByBook("chinese-craft").length).toBe(34);
    expect(api.getQuestionsByBook("design-art").length).toBe(28);
  });

  test("getQuestionsByBook 未知书籍返回空数组", () => {
    expect(api.getQuestionsByBook("not-exist")).toEqual([]);
  });

  test("getQuestionsByType 按题型筛选，不传 type 返回整本", () => {
    const wdNoun = api.getQuestionsByType("world-design", "noun");
    expect(wdNoun.length).toBeGreaterThan(0);
    expect(wdNoun.every(q => q.type === "noun" && q.bookId === "world-design")).toBe(true);
    expect(api.getQuestionsByType("world-design").length).toBe(35);
  });

  test("getQuestionsByChapter 按章节筛选，不传 chapter 返回整本", () => {
    const ch1 = api.getQuestionsByChapter("world-design", 1);
    expect(ch1.length).toBeGreaterThan(0);
    expect(ch1.every(q => q.chapter === 1)).toBe(true);
    expect(api.getQuestionsByChapter("world-design").length).toBe(35);
  });

  test("getQuestionById 命中真实题目，未命中返回 null", () => {
    const q = api.getQuestionById("wd_noun_001");
    expect(q).not.toBeNull();
    expect(q.bookId).toBe("world-design");
    expect(q.type).toBe("noun");
    expect(api.getQuestionById("nope_000")).toBeNull();
  });
});

describe("api - 关键词搜索", () => {
  test("按关键词命中题干/答案/keywords", () => {
    const results = api.searchQuestions("工艺美术运动");
    expect(results.length).toBeGreaterThan(0);
    results.forEach(q => {
      const hay = `${q.question} ${q.answer} ${(q.keywords || []).join(" ")}`;
      expect(hay).toContain("工艺美术运动");
    });
  });

  test("搜索覆盖 relatedPeople（约翰·拉斯金 仅在 relatedPeople 时也能命中）", () => {
    // wd_noun_001 的 relatedPeople 含 约翰·拉斯金，但题干/答案/keywords 不含该词
    const results = api.searchQuestions("约翰·拉斯金");
    expect(results.some(q => q.id === "wd_noun_001")).toBe(true);
  });

  test("搜索覆盖 year（1880-1910 仅出现在 year 字段也能命中）", () => {
    const results = api.searchQuestions("1880-1910");
    expect(results.some(q => q.id === "wd_noun_001")).toBe(true);
  });

  test("空关键词返回全部题目", () => {
    expect(api.searchQuestions("").length).toBe(facts.TOTAL);
  });

  test("搜索可叠加 bookId / type 过滤", () => {
    const results = api.searchQuestions("设计", { bookId: "design-art", type: "noun" });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every(q => q.bookId === "design-art" && q.type === "noun")).toBe(true);
  });

  test("bookId=all / type=all 视为不过滤", () => {
    const all = api.searchQuestions("设计", { bookId: "all", type: "all" });
    const none = api.searchQuestions("设计");
    expect(all.length).toBe(none.length);
  });

  test("无匹配关键词返回空数组", () => {
    expect(api.searchQuestions("绝不可能存在的词ZZZ")).toEqual([]);
  });
});

describe("api - 每日一题", () => {
  test("返回一道真实题目，且当天稳定不变", () => {
    const a = api.getDailyQuestion();
    const b = api.getDailyQuestion();
    expect(a).toBeDefined();
    expect(a.id).toBe(b.id);
    expect(api.getAllQuestions().some(q => q.id === a.id)).toBe(true);
  });

  test("按当天序号取模，索引落在 0..96 内", () => {
    const today = new Date();
    const dayOfYear = Math.floor((today - new Date(today.getFullYear(), 0, 0)) / 86400000);
    const expected = api.getAllQuestions()[dayOfYear % facts.TOTAL];
    expect(api.getDailyQuestion().id).toBe(expected.id);
  });
});

describe("api - 考频排序（高频题）", () => {
  test("只返回 examFrequency>=4 的题，且按考频降序", () => {
    const list = api.getHighFrequencyQuestions(20);
    expect(list.length).toBe(20);
    list.forEach(q => expect(q.examFrequency).toBeGreaterThanOrEqual(4));
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].examFrequency).toBeGreaterThanOrEqual(list[i].examFrequency);
    }
  });

  test("count 超过高频题总数时，最多返回 86 道", () => {
    const list = api.getHighFrequencyQuestions(1000);
    expect(list.length).toBe(facts.HIGH_FREQ_COUNT);
  });
});

describe("api - 随机题", () => {
  test("getRandomQuestions 返回指定数量且来自筛选集合", () => {
    const list = api.getRandomQuestions(5, { bookId: "chinese-craft" });
    expect(list.length).toBe(5);
    expect(list.every(q => q.bookId === "chinese-craft")).toBe(true);
  });
});

describe("api - 学习统计", () => {
  test("初始统计：总题数 97，其余为 0", () => {
    const stats = api.getStatistics();
    expect(stats.totalQuestions).toBe(facts.TOTAL);
    expect(stats.completedQuestions).toBe(0);
    expect(stats.collectedCount).toBe(0);
    expect(stats.studyDays).toBe(0);
    expect(stats.todayCount).toBe(0);
  });

  test("bookStats 反映每本书总数与已看题数", () => {
    const appInst = getApp();
    appInst.globalData.studyRecord.viewedQuestions = ["wd_noun_001", "wd_noun_002", "cc_noun_001"];
    appInst.globalData.studyRecord.completedQuestions = 3;
    appInst.globalData.studyRecord.collectedQuestions = ["da_noun_001"];

    const stats = api.getStatistics();
    expect(stats.completedQuestions).toBe(3);
    expect(stats.collectedCount).toBe(1);

    const byId = Object.fromEntries(stats.bookStats.map(b => [b.bookId, b]));
    expect(byId["world-design"].total).toBe(35);
    expect(byId["world-design"].completed).toBe(2);
    expect(byId["chinese-craft"].total).toBe(34);
    expect(byId["chinese-craft"].completed).toBe(1);
    expect(byId["design-art"].total).toBe(28);
    expect(byId["design-art"].completed).toBe(0);
  });

  test("todayCount / studyDays 跟随 dailyStudy", () => {
    const today = new Date().toISOString().split("T")[0];
    getApp().globalData.studyRecord.dailyStudy = { "2026-01-01": 3, [today]: 5 };
    const stats = api.getStatistics();
    expect(stats.studyDays).toBe(2);
    expect(stats.todayCount).toBe(5);
  });
});

describe("api - 收藏与浏览列表", () => {
  test("getCollectedQuestions 按收藏顺序倒序返回真实题目", () => {
    getApp().globalData.studyRecord.collectedQuestions = ["wd_noun_001", "cc_noun_001"];
    const list = api.getCollectedQuestions();
    expect(list.map(q => q.id)).toEqual(["cc_noun_001", "wd_noun_001"]);
  });

  test("getViewedQuestions 过滤掉不存在的 ID", () => {
    getApp().globalData.studyRecord.viewedQuestions = ["wd_noun_001", "ghost_999"];
    const list = api.getViewedQuestions();
    expect(list.map(q => q.id)).toEqual(["wd_noun_001"]);
  });
});
