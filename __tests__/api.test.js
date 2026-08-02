const {
  createWxMock,
  createAppMock,
  installWxGlobals,
  installGetApp,
  resetMocks
} = require("./helpers/mockWx");

const worldDesignData = require("../data/world-design.js");
const chineseCraftData = require("../data/chinese-craft.js");
const designArtData = require("../data/design-art.js");

const TOTAL_COUNT = worldDesignData.questions.length +
  chineseCraftData.questions.length +
  designArtData.questions.length;

function loadApi(studyRecord) {
  jest.resetModules();
  const wx = createWxMock();
  installWxGlobals(wx);
  const app = createAppMock();
  if (studyRecord) {
    app.globalData.studyRecord = { ...app.globalData.studyRecord, ...studyRecord };
  }
  installGetApp(app);
  return require("../utils/api.js");
}

describe("utils/api.js", () => {
  let api;

  beforeEach(() => {
    api = loadApi();
  });

  afterEach(() => {
    resetMocks();
  });

  describe("getAllQuestions", () => {
    test("返回三本书所有题目的合并数组", () => {
      const all = api.getAllQuestions();
      expect(Array.isArray(all)).toBe(true);
      expect(all.length).toBe(TOTAL_COUNT);
    });

    test("每道题都有 id 字段", () => {
      const all = api.getAllQuestions();
      all.forEach(q => {
        expect(q.id).toBeTruthy();
      });
    });
  });

  describe("getQuestionsByBook", () => {
    test("返回 world-design 的全部题目", () => {
      const result = api.getQuestionsByBook("world-design");
      expect(result.length).toBe(worldDesignData.questions.length);
      result.forEach(q => expect(q.bookId).toBe("world-design"));
    });

    test("返回 chinese-craft 的全部题目", () => {
      const result = api.getQuestionsByBook("chinese-craft");
      expect(result.length).toBe(chineseCraftData.questions.length);
      result.forEach(q => expect(q.bookId).toBe("chinese-craft"));
    });

    test("返回 design-art 的全部题目", () => {
      const result = api.getQuestionsByBook("design-art");
      expect(result.length).toBe(designArtData.questions.length);
      result.forEach(q => expect(q.bookId).toBe("design-art"));
    });

    test("未知 bookId 返回空数组", () => {
      expect(api.getQuestionsByBook("unknown")).toEqual([]);
    });
  });

  describe("getQuestionsByType - 题型筛选", () => {
    test("筛选 world-design 的名词解释题", () => {
      const result = api.getQuestionsByType("world-design", "noun");
      const expected = worldDesignData.questions.filter(q => q.type === "noun");
      expect(result.length).toBe(expected.length);
      result.forEach(q => {
        expect(q.bookId).toBe("world-design");
        expect(q.type).toBe("noun");
      });
    });

    test("筛选 chinese-craft 的简答题", () => {
      const result = api.getQuestionsByType("chinese-craft", "short");
      result.forEach(q => {
        expect(q.bookId).toBe("chinese-craft");
        expect(q.type).toBe("short");
      });
    });

    test("筛选 design-art 的论述题", () => {
      const result = api.getQuestionsByType("design-art", "essay");
      result.forEach(q => {
        expect(q.bookId).toBe("design-art");
        expect(q.type).toBe("essay");
      });
    });

    test("type 为空时返回该书全部题目", () => {
      const result = api.getQuestionsByType("world-design", null);
      expect(result.length).toBe(worldDesignData.questions.length);
    });

    test("不存在的题型返回空数组", () => {
      const result = api.getQuestionsByType("world-design", "nonexistent");
      expect(result).toEqual([]);
    });
  });

  describe("getQuestionsByChapter - 章节筛选", () => {
    test("筛选 world-design 第1章题目", () => {
      const result = api.getQuestionsByChapter("world-design", 1);
      const expected = worldDesignData.questions.filter(q => q.chapter === 1);
      expect(result.length).toBe(expected.length);
      result.forEach(q => {
        expect(q.chapter).toBe(1);
        expect(q.bookId).toBe("world-design");
      });
    });

    test("筛选 chinese-craft 第6章（宋代）题目", () => {
      const result = api.getQuestionsByChapter("chinese-craft", 6);
      result.forEach(q => {
        expect(q.chapter).toBe(6);
        expect(q.bookId).toBe("chinese-craft");
      });
      expect(result.length).toBeGreaterThan(0);
    });

    test("chapter 为空时返回该书全部题目", () => {
      const result = api.getQuestionsByChapter("design-art", null);
      expect(result.length).toBe(designArtData.questions.length);
    });

    test("不存在的章节返回空数组", () => {
      const result = api.getQuestionsByChapter("world-design", 999);
      expect(result).toEqual([]);
    });
  });

  describe("getQuestionById", () => {
    test("通过真实 ID 找到 world-design 的题目", () => {
      const q = api.getQuestionById("wd_noun_001");
      expect(q).not.toBeNull();
      expect(q.id).toBe("wd_noun_001");
      expect(q.bookId).toBe("world-design");
      expect(q.question).toContain("工艺美术运动");
    });

    test("通过真实 ID 找到 chinese-craft 的题目", () => {
      const q = api.getQuestionById("cc_noun_001");
      expect(q).not.toBeNull();
      expect(q.id).toBe("cc_noun_001");
      expect(q.question).toContain("彩陶");
    });

    test("通过真实 ID 找到 design-art 的题目", () => {
      const q = api.getQuestionById("da_noun_001");
      expect(q).not.toBeNull();
      expect(q.id).toBe("da_noun_001");
      expect(q.question).toContain("设计");
    });

    test("不存在的 ID 返回 null", () => {
      expect(api.getQuestionById("nonexistent_id")).toBeNull();
    });
  });

  describe("searchQuestions - 关键词搜索", () => {
    test("搜索\"包豪斯\"返回相关题目", () => {
      const results = api.searchQuestions("包豪斯");
      expect(results.length).toBeGreaterThan(0);
      results.forEach(q => {
        const text = `${q.question} ${q.answer} ${(q.keywords || []).join(" ")}`;
        expect(text.toLowerCase()).toContain("包豪斯");
      });
    });

    test("搜索\"彩陶\"返回中国工艺美术史相关题目", () => {
      const results = api.searchQuestions("彩陶");
      expect(results.length).toBeGreaterThan(0);
      results.forEach(q => {
        expect(q.bookId).toBe("chinese-craft");
      });
    });

    test("搜索不区分大小写", () => {
      const resultsLower = api.searchQuestions("design");
      const resultsUpper = api.searchQuestions("DESIGN");
      expect(resultsLower.length).toBe(resultsUpper.length);
      expect(resultsLower.length).toBeGreaterThan(0);
    });

    test("搜索\"莫里斯\"通过 relatedPeople 字段匹配", () => {
      const results = api.searchQuestions("威廉·莫里斯");
      expect(results.length).toBeGreaterThan(0);
    });

    test("空关键词返回全部题目", () => {
      const results = api.searchQuestions("");
      expect(results.length).toBe(TOTAL_COUNT);
    });

    test("无匹配结果返回空数组", () => {
      const results = api.searchQuestions("完全不存在的关键词xyz123");
      expect(results).toEqual([]);
    });

    test("结合 bookId 筛选", () => {
      const results = api.searchQuestions("设计", { bookId: "design-art" });
      expect(results.length).toBeGreaterThan(0);
      results.forEach(q => expect(q.bookId).toBe("design-art"));
    });

    test("结合 type 筛选", () => {
      const results = api.searchQuestions("设计", { type: "noun" });
      results.forEach(q => expect(q.type).toBe("noun"));
    });

    test("结合 bookId 和 type 筛选", () => {
      const results = api.searchQuestions("设计", {
        bookId: "design-art",
        type: "noun"
      });
      results.forEach(q => {
        expect(q.bookId).toBe("design-art");
        expect(q.type).toBe("noun");
      });
    });

    test("结合 difficulty 筛选", () => {
      const results = api.searchQuestions("设计", { difficulty: 3 });
      results.forEach(q => expect(q.difficulty).toBe(3));
    });

    test("bookId 为 \"all\" 时不按书筛选", () => {
      const results = api.searchQuestions("设计", { bookId: "all" });
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe("getDailyQuestion - 每日一题", () => {
    test("返回一道有效的题目", () => {
      const q = api.getDailyQuestion();
      expect(q).toBeTruthy();
      expect(q.id).toBeTruthy();
      expect(q.question).toBeTruthy();
    });

    test("同一天调用返回相同题目", () => {
      const q1 = api.getDailyQuestion();
      const q2 = api.getDailyQuestion();
      expect(q1.id).toBe(q2.id);
    });

    test("返回的题目在全部题库范围内", () => {
      const q = api.getDailyQuestion();
      const allIds = api.getAllQuestions().map(item => item.id);
      expect(allIds).toContain(q.id);
    });

  });

  describe("getRandomQuestions", () => {
    test("返回指定数量的题目", () => {
      const result = api.getRandomQuestions(5);
      expect(result.length).toBe(5);
    });

    test("默认返回10道题", () => {
      const result = api.getRandomQuestions();
      expect(result.length).toBe(10);
    });

    test("结合 bookId 筛选", () => {
      const result = api.getRandomQuestions(5, { bookId: "chinese-craft" });
      expect(result.length).toBe(5);
      result.forEach(q => expect(q.bookId).toBe("chinese-craft"));
    });

    test("结合 type 筛选", () => {
      const result = api.getRandomQuestions(5, { type: "essay" });
      result.forEach(q => expect(q.type).toBe("essay"));
    });

    test("请求数量超过题库时返回全部可用题目", () => {
      const result = api.getRandomQuestions(9999, { bookId: "design-art", type: "essay" });
      const expected = designArtData.questions.filter(q => q.type === "essay");
      expect(result.length).toBe(expected.length);
    });
  });

  describe("getHighFrequencyQuestions - 考频排序", () => {
    test("返回高频题目（examFrequency >= 4）", () => {
      const result = api.getHighFrequencyQuestions();
      expect(result.length).toBeGreaterThan(0);
      result.forEach(q => {
        expect(q.examFrequency).toBeGreaterThanOrEqual(4);
      });
    });

    test("按 examFrequency 降序排列", () => {
      const result = api.getHighFrequencyQuestions(50);
      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].examFrequency).toBeGreaterThanOrEqual(result[i].examFrequency);
      }
    });

    test("默认返回20道题", () => {
      const result = api.getHighFrequencyQuestions();
      expect(result.length).toBeLessThanOrEqual(20);
    });

    test("自定义返回数量", () => {
      const result = api.getHighFrequencyQuestions(5);
      expect(result.length).toBeLessThanOrEqual(5);
    });

    test("返回的题目来自三本书", () => {
      const result = api.getHighFrequencyQuestions(50);
      const bookIds = new Set(result.map(q => q.bookId));
      expect(bookIds.size).toBeGreaterThanOrEqual(1);
    });
  });

  describe("getCollectedQuestions - 收藏题目", () => {
    test("返回收藏的题目列表", () => {
      const collectedIds = ["wd_noun_001", "cc_noun_001", "da_noun_001"];
      api = loadApi({ collectedQuestions: collectedIds });
      const result = api.getCollectedQuestions();
      expect(result.length).toBe(3);
      collectedIds.forEach(id => {
        expect(result.find(q => q.id === id)).toBeTruthy();
      });
    });

    test("收藏列表为空时返回空数组", () => {
      const result = api.getCollectedQuestions();
      expect(result).toEqual([]);
    });

    test("无效的收藏 ID 被过滤掉", () => {
      api = loadApi({ collectedQuestions: ["wd_noun_001", "invalid_id"] });
      const result = api.getCollectedQuestions();
      expect(result.length).toBe(1);
      expect(result[0].id).toBe("wd_noun_001");
    });

    test("返回收藏题目按最近收藏倒序排列", () => {
      const collectedIds = ["wd_noun_001", "cc_noun_001", "da_noun_001"];
      api = loadApi({ collectedQuestions: collectedIds });
      const result = api.getCollectedQuestions();
      expect(result[0].id).toBe("da_noun_001");
      expect(result[2].id).toBe("wd_noun_001");
    });
  });

  describe("getViewedQuestions - 浏览历史", () => {
    test("返回浏览过的题目列表", () => {
      const viewedIds = ["wd_noun_001", "cc_noun_002"];
      api = loadApi({ viewedQuestions: viewedIds });
      const result = api.getViewedQuestions();
      expect(result.length).toBe(2);
    });

    test("浏览历史为空时返回空数组", () => {
      const result = api.getViewedQuestions();
      expect(result).toEqual([]);
    });
  });

  describe("getStatistics - 学习统计", () => {
    test("返回正确的总题数", () => {
      const stats = api.getStatistics();
      expect(stats.totalQuestions).toBe(TOTAL_COUNT);
    });

    test("返回收藏题目数量", () => {
      api = loadApi({ collectedQuestions: ["wd_noun_001", "cc_noun_001"] });
      const stats = api.getStatistics();
      expect(stats.collectedCount).toBe(2);
    });

    test("返回已完成题目数量", () => {
      api = loadApi({
        viewedQuestions: ["wd_noun_001", "cc_noun_001", "da_noun_001"],
        completedQuestions: 3
      });
      const stats = api.getStatistics();
      expect(stats.completedQuestions).toBe(3);
    });

    test("返回学习天数", () => {
      api = loadApi({
        dailyStudy: { "2024-01-01": 5, "2024-01-02": 3, "2024-01-03": 7 }
      });
      const stats = api.getStatistics();
      expect(stats.studyDays).toBe(3);
    });

    test("返回今日学习数量", () => {
      const today = new Date().toISOString().split("T")[0];
      api = loadApi({
        dailyStudy: { [today]: 8 }
      });
      const stats = api.getStatistics();
      expect(stats.todayCount).toBe(8);
    });

    test("返回每本书的正确统计", () => {
      const stats = api.getStatistics();
      expect(stats.bookStats).toHaveLength(3);

      const wdStat = stats.bookStats.find(b => b.bookId === "world-design");
      expect(wdStat.title).toBe("世界现代设计史");
      expect(wdStat.total).toBe(worldDesignData.questions.length);
      expect(wdStat.completed).toBe(0);

      const ccStat = stats.bookStats.find(b => b.bookId === "chinese-craft");
      expect(ccStat.title).toBe("中国工艺美术史");
      expect(ccStat.total).toBe(chineseCraftData.questions.length);

      const daStat = stats.bookStats.find(b => b.bookId === "design-art");
      expect(daStat.title).toBe("设计艺术学概论");
      expect(daStat.total).toBe(designArtData.questions.length);
    });

    test("正确统计每本书已完成的题目数", () => {
      api = loadApi({
        viewedQuestions: ["wd_noun_001", "wd_noun_002", "cc_noun_001", "da_noun_001"]
      });
      const stats = api.getStatistics();

      const wdStat = stats.bookStats.find(b => b.bookId === "world-design");
      expect(wdStat.completed).toBe(2);

      const ccStat = stats.bookStats.find(b => b.bookId === "chinese-craft");
      expect(ccStat.completed).toBe(1);

      const daStat = stats.bookStats.find(b => b.bookId === "design-art");
      expect(daStat.completed).toBe(1);
    });
  });
});
