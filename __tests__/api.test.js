/* eslint-env jest */
/**
 * utils/api.js 单元测试
 * 覆盖：题目筛选、章节筛选、题型筛选、关键词搜索、
 *       每日一题、考频排序、收藏/浏览列表、学习统计。
 * 全部基于三份真实题库数据计算期望值。
 *
 * 注意：api.js 顶层有 const app = getApp()，
 * 因此必须在 require 之前准备好 global.getApp 和 global.wx。
 */
const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const allQuestions = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];

const defaultStudyRecord = () => ({
  totalQuestions: 0,
  completedQuestions: 0,
  collectedQuestions: [],
  viewedQuestions: [],
  dailyStudy: {},
  lastStudyDate: ""
});

// require api.js 之前先挂好小程序全局对象
const appInstance = {
  globalData: {
    cloudReady: false,
    studyRecord: defaultStudyRecord()
  }
};
global.getApp = jest.fn(() => appInstance);
global.wx = {
  setStorageSync: jest.fn(),
  getStorageSync: jest.fn(() => ""),
  removeStorageSync: jest.fn()
};

const api = require("../utils/api.js");

const ids = list => list.map(q => q.id);
const searchTextOf = q =>
  `${q.question} ${q.answer} ${(q.keywords || []).join(" ")} ${(q.relatedPeople || []).join(" ")} ${q.year || ""}`.toLowerCase();

beforeEach(() => {
  appInstance.globalData.studyRecord = defaultStudyRecord();
  jest.clearAllMocks();
});

describe("getAllQuestions / getQuestionsByBook（题目筛选）", () => {
  test("getAllQuestions 返回三本书全部 97 道题，顺序为 世界现代设计史 → 中国工艺美术史 → 设计艺术学概论", () => {
    const result = api.getAllQuestions();
    expect(result).toHaveLength(97);
    expect(ids(result)).toEqual([
      ...ids(worldDesign.questions),
      ...ids(chineseCraft.questions),
      ...ids(designArt.questions)
    ]);
  });

  test.each([
    ["world-design", worldDesign.questions],
    ["chinese-craft", chineseCraft.questions],
    ["design-art", designArt.questions]
  ])("getQuestionsByBook('%s') 返回对应书的全部题目", (bookId, expected) => {
    const result = api.getQuestionsByBook(bookId);
    expect(ids(result)).toEqual(ids(expected));
    result.forEach(q => expect(q.bookId).toBe(bookId));
  });

  test("未知 bookId 返回空数组", () => {
    expect(api.getQuestionsByBook("not-a-book")).toEqual([]);
    expect(api.getQuestionsByBook("")).toEqual([]);
  });
});

describe("getQuestionsByType（题型筛选）", () => {
  test.each([
    ["world-design", "noun", 26],
    ["world-design", "short", 6],
    ["world-design", "essay", 3],
    ["chinese-craft", "noun", 28],
    ["chinese-craft", "short", 4],
    ["chinese-craft", "essay", 2],
    ["design-art", "noun", 22],
    ["design-art", "short", 4],
    ["design-art", "essay", 2]
  ])("%s 的 %s 题共 %i 道，且全部为该题型", (bookId, type, count) => {
    const result = api.getQuestionsByType(bookId, type);
    expect(result).toHaveLength(count);
    result.forEach(q => {
      expect(q.bookId).toBe(bookId);
      expect(q.type).toBe(type);
    });
  });

  test("type 为空时返回该书全部题目", () => {
    expect(api.getQuestionsByType("world-design")).toHaveLength(35);
    expect(api.getQuestionsByType("world-design", "")).toHaveLength(35);
  });

  test("未知题型返回空数组", () => {
    expect(api.getQuestionsByType("world-design", "choice")).toEqual([]);
  });
});

describe("getQuestionsByChapter（章节筛选）", () => {
  test.each([
    ["world-design", 1, 6, "现代设计的萌芽"],
    ["world-design", 4, 9, "现代主义设计"],
    ["chinese-craft", 2, 6, "商周时期的工艺美术"],
    ["chinese-craft", 9, 2, "清代的工艺美术"],
    ["design-art", 1, 7, "设计的本质与概念"],
    ["design-art", 6, 2, "设计批评与设计史论"]
  ])("%s 第 %i 章共 %i 道题，chapterName 均为「%s」", (bookId, chapter, count, chapterName) => {
    const result = api.getQuestionsByChapter(bookId, chapter);
    expect(result).toHaveLength(count);
    result.forEach(q => {
      expect(q.chapter).toBe(chapter);
      expect(q.chapterName).toBe(chapterName);
      expect(q.bookId).toBe(bookId);
    });
  });

  test("章节筛选不会跨书串题（三本书都有第 1、2 章）", () => {
    const ccChapter1 = api.getQuestionsByChapter("chinese-craft", 1);
    expect(ccChapter1).toHaveLength(5);
    ccChapter1.forEach(q => expect(q.bookId).toBe("chinese-craft"));
  });

  test("chapter 为空时返回该书全部题目", () => {
    expect(api.getQuestionsByChapter("design-art")).toHaveLength(28);
  });

  test("不存在的章节返回空数组", () => {
    expect(api.getQuestionsByChapter("world-design", 99)).toEqual([]);
  });
});

describe("getQuestionById", () => {
  test.each(["wd_noun_001", "cc_noun_003", "da_essay_001", "wd_short_003"])(
    "能通过真实 ID「%s」取到对应题目",
    id => {
      const q = api.getQuestionById(id);
      expect(q).not.toBeNull();
      expect(q.id).toBe(id);
      expect(allQuestions).toContainEqual(q);
    }
  );

  test("不存在的 ID 返回 null", () => {
    expect(api.getQuestionById("wd_noun_999")).toBeNull();
    expect(api.getQuestionById("")).toBeNull();
  });
});

describe("searchQuestions（关键词搜索）", () => {
  test("按题干搜索「彩陶」：4 道结果全部属于中国工艺美术史", () => {
    const results = api.searchQuestions("彩陶");
    expect(results).toHaveLength(4);
    results.forEach(q => {
      expect(q.bookId).toBe("chinese-craft");
      expect(searchTextOf(q)).toContain("彩陶");
    });
  });

  test("按 keywords 数组命中：「蛋壳陶」只命中 cc_noun_003", () => {
    const results = api.searchQuestions("蛋壳陶");
    expect(ids(results)).toEqual(["cc_noun_003"]);
  });

  test("按 relatedPeople 命中：「穆夏」只出现在 wd_noun_005 的 relatedPeople 中", () => {
    const q = allQuestions.find(x => x.id === "wd_noun_005");
    expect(q.question).not.toContain("穆夏");
    expect(q.answer).not.toContain("穆夏");
    expect(q.keywords.join(" ")).not.toContain("穆夏");
    expect(q.relatedPeople.join(" ")).toContain("穆夏");

    const results = api.searchQuestions("穆夏");
    expect(ids(results)).toEqual(["wd_noun_005"]);
  });

  test("按 year 字段命中：「1896」的结果包含 da_noun_004", () => {
    const results = api.searchQuestions("1896");
    expect(ids(results)).toContain("da_noun_004");
    results.forEach(q => expect(searchTextOf(q)).toContain("1896"));
  });

  test("英文关键词大小写不敏感：「arts and crafts」命中 wd_noun_001", () => {
    const results = api.searchQuestions("arts and crafts");
    expect(ids(results)).toContain("wd_noun_001");
    results.forEach(q => expect(searchTextOf(q)).toContain("arts and crafts"));
  });

  test("「包豪斯」跨书命中 10 道题，加 bookId 过滤后只剩设计艺术学概论的 2 道", () => {
    const all = api.searchQuestions("包豪斯");
    expect(all).toHaveLength(10);

    const filtered = api.searchQuestions("包豪斯", { bookId: "design-art" });
    expect(ids(filtered).sort()).toEqual(["da_essay_001", "da_noun_004"]);
  });

  test("组合过滤：关键词 + 题型", () => {
    const results = api.searchQuestions("包豪斯", { type: "essay" });
    expect(ids(results).sort()).toEqual(["da_essay_001", "wd_essay_001", "wd_essay_003"]);
  });

  test("difficulty 过滤", () => {
    const results = api.searchQuestions("", { difficulty: 3 });
    expect(results.length).toBeGreaterThan(0);
    results.forEach(q => expect(q.difficulty).toBe(3));
  });

  test("bookId 为 'all' 时不过滤书籍", () => {
    expect(api.searchQuestions("", { bookId: "all" })).toHaveLength(97);
  });

  test("关键词为空且无过滤时返回全部 97 道题", () => {
    expect(api.searchQuestions("")).toHaveLength(97);
  });

  test("无匹配关键词返回空数组", () => {
    expect(api.searchQuestions("绝不存在的关键词xyz")).toEqual([]);
  });
});

describe("getDailyQuestion（每日一题）", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  const expectedForDate = date => {
    const dayOfYear = Math.floor(
      (date - new Date(date.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24)
    );
    return allQuestions[dayOfYear % allQuestions.length];
  };

  test.each([
    ["2026-01-01", new Date(2026, 0, 1, 12)],
    ["2026-02-29 这种平年日期顺延", new Date(2026, 1, 28, 12)],
    ["2026-08-02", new Date(2026, 7, 2, 12)],
    ["2026-12-31", new Date(2026, 11, 31, 12)]
  ])("固定日期 %s 返回按「年内第几天 % 97」计算出的真实题目", (label, date) => {
    jest.useFakeTimers();
    jest.setSystemTime(date);

    const q = api.getDailyQuestion();
    const expected = expectedForDate(new Date());
    expect(q.id).toBe(expected.id);
    expect(allQuestions).toContainEqual(q);
  });

  test("同一天内多次调用结果稳定", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 2, 12));
    const first = api.getDailyQuestion();
    const second = api.getDailyQuestion();
    expect(first.id).toBe(second.id);
  });

  test("一年内每日一题覆盖全部 97 道题，且周期为 97 天", () => {
    jest.useFakeTimers();
    const seen = new Set();
    const byDay = [];
    for (let i = 0; i < 365; i++) {
      jest.setSystemTime(new Date(2026, 0, 1 + i, 12));
      const q = api.getDailyQuestion();
      seen.add(q.id);
      byDay.push(q.id);
    }
    expect(seen.size).toBe(97);
    // 第 1 天与第 98 天（相差 97 天）应为同一题
    expect(byDay[0]).toBe(byDay[97]);
  });
});

describe("getHighFrequencyQuestions（考频排序）", () => {
  test("只返回 examFrequency >= 4 的题，且按考频降序", () => {
    const results = api.getHighFrequencyQuestions();
    expect(results.length).toBeGreaterThan(0);
    results.forEach(q => expect(q.examFrequency).toBeGreaterThanOrEqual(4));
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].examFrequency).toBeGreaterThanOrEqual(results[i].examFrequency);
    }
  });

  test("结果与真实数据中按考频降序计算出的期望一致", () => {
    const expected = allQuestions
      .filter(q => q.examFrequency >= 4)
      .sort((a, b) => b.examFrequency - a.examFrequency)
      .slice(0, 20);
    expect(ids(api.getHighFrequencyQuestions())).toEqual(ids(expected));
  });

  test("count 参数控制返回数量", () => {
    expect(api.getHighFrequencyQuestions(5)).toHaveLength(5);
  });

  test("count 超过命中总数时返回全部命中题（86 道 freq>=4）", () => {
    const results = api.getHighFrequencyQuestions(200);
    expect(results).toHaveLength(allQuestions.filter(q => q.examFrequency >= 4).length);
  });
});

describe("getCollectedQuestions / getViewedQuestions", () => {
  test("收藏列表按收藏时间倒序返回真实题目对象", () => {
    appInstance.globalData.studyRecord.collectedQuestions = [
      "wd_noun_001", "cc_noun_001", "da_noun_001"
    ];
    const results = api.getCollectedQuestions();
    expect(ids(results)).toEqual(["da_noun_001", "cc_noun_001", "wd_noun_001"]);
    results.forEach(q => expect(allQuestions).toContainEqual(q));
  });

  test("收藏 ID 中混入不存在的 ID 时会被过滤", () => {
    appInstance.globalData.studyRecord.collectedQuestions = ["wd_noun_001", "ghost_id"];
    expect(ids(api.getCollectedQuestions())).toEqual(["wd_noun_001"]);
  });

  test("浏览列表保持浏览顺序并过滤无效 ID", () => {
    appInstance.globalData.studyRecord.viewedQuestions = ["cc_noun_003", "ghost_id", "wd_noun_011"];
    expect(ids(api.getViewedQuestions())).toEqual(["cc_noun_003", "wd_noun_011"]);
  });

  test("空记录时返回空数组", () => {
    expect(api.getCollectedQuestions()).toEqual([]);
    expect(api.getViewedQuestions()).toEqual([]);
  });
});

describe("getStatistics（学习统计）", () => {
  test("全新记录：总数 97，各书 35/34/28，完成数均为 0", () => {
    const stats = api.getStatistics();
    expect(stats.totalQuestions).toBe(97);
    expect(stats.completedQuestions).toBe(0);
    expect(stats.collectedCount).toBe(0);
    expect(stats.studyDays).toBe(0);
    expect(stats.todayCount).toBe(0);
    expect(stats.bookStats).toHaveLength(3);
    expect(stats.bookStats.map(b => [b.bookId, b.total, b.completed])).toEqual([
      ["world-design", 35, 0],
      ["chinese-craft", 34, 0],
      ["design-art", 28, 0]
    ]);
  });

  test("有浏览/收藏/每日学习记录时统计正确", () => {
    const today = new Date().toISOString().split("T")[0];
    appInstance.globalData.studyRecord = {
      totalQuestions: 0,
      completedQuestions: 3,
      collectedQuestions: ["wd_noun_001", "cc_noun_001"],
      viewedQuestions: ["wd_noun_001", "wd_noun_002", "cc_noun_001"],
      dailyStudy: { [today]: 3, "2026-01-01": 5 },
      lastStudyDate: today
    };

    const stats = api.getStatistics();
    expect(stats.totalQuestions).toBe(97);
    expect(stats.completedQuestions).toBe(3);
    expect(stats.collectedCount).toBe(2);
    expect(stats.studyDays).toBe(2);
    expect(stats.todayCount).toBe(3);

    const byBook = Object.fromEntries(stats.bookStats.map(b => [b.bookId, b]));
    expect(byBook["world-design"].completed).toBe(2);
    expect(byBook["chinese-craft"].completed).toBe(1);
    expect(byBook["design-art"].completed).toBe(0);
    expect(byBook["world-design"].title).toBe("世界现代设计史");
  });

  test("viewedQuestions 中的无效 ID 不计入任何书的完成数", () => {
    appInstance.globalData.studyRecord.viewedQuestions = ["ghost_id", "da_noun_001"];
    const stats = api.getStatistics();
    const byBook = Object.fromEntries(stats.bookStats.map(b => [b.bookId, b]));
    expect(byBook["design-art"].completed).toBe(1);
    expect(byBook["world-design"].completed).toBe(0);
    expect(byBook["chinese-craft"].completed).toBe(0);
  });

  test("跨日期学习记录：studyDays 按自然日个数计，todayCount 只算当天", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-08-01T10:00:00Z"));
    const today = new Date().toISOString().split("T")[0];
    expect(today).toBe("2026-08-01");

    appInstance.globalData.studyRecord = {
      ...defaultStudyRecord(),
      dailyStudy: { "2026-07-30": 5, "2026-07-31": 3, [today]: 2 }
    };

    const stats = api.getStatistics();
    expect(stats.studyDays).toBe(3);
    expect(stats.todayCount).toBe(2);

    jest.useRealTimers();
  });
});
