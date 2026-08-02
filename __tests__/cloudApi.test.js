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

const ALL_LOCAL_QUESTIONS = [
  ...(worldDesignData.questions || []),
  ...(chineseCraftData.questions || []),
  ...(designArtData.questions || [])
];

function createMockDb(options = {}) {
  const collections = {};
  const command = {
    or: jest.fn(conditions => ({ __or: conditions })),
    elemMatch: jest.fn(expr => ({ __elemMatch: expr })),
    eq: jest.fn(val => val)
  };

  function createChainable(collectionName, initialData) {
    let filteredData = [...initialData];
    let skipCount = 0;
    let limitCount = 20;

    const chain = {
      where: jest.fn(query => {
        filteredData = filteredData.filter(item => {
          return Object.keys(query).every(key => {
            if (query[key] && query[key].__or) {
              return query[key].__or.some(cond => {
                return Object.keys(cond).every(k => {
                  if (cond[k] && cond[k].__regexp) {
                    return String(item[k] || "").toLowerCase().includes(cond[k].__regexp.toLowerCase());
                  }
                  if (cond[k] && cond[k].__elemMatch) {
                    return Array.isArray(item[k]) && item[k].some(v => v === cond[k].__elemMatch);
                  }
                  return item[k] === cond[k];
                });
              });
            }
            return item[key] === query[key];
          });
        });
        return chain;
      }),
      skip: jest.fn(n => {
        skipCount = n;
        return chain;
      }),
      limit: jest.fn(n => {
        limitCount = n;
        return chain;
      }),
      orderBy: jest.fn((field, order) => {
        filteredData.sort((a, b) => {
          if (order === "desc") {
            return (b[field] || 0) - (a[field] || 0);
          }
          return (a[field] || 0) - (b[field] || 0);
        });
        return chain;
      }),
      get: jest.fn(async () => {
        let result = filteredData;
        if (skipCount > 0) {
          result = result.slice(skipCount);
        }
        if (limitCount > 0) {
          result = result.slice(0, limitCount);
        }
        return { data: result };
      }),
      count: jest.fn(async () => ({ total: filteredData.length })),
      doc: jest.fn(() => ({
        get: jest.fn(async () => ({
          data: { id: "global", totalQuestions: ALL_LOCAL_QUESTIONS.length, bookStats: {} }
        })),
        update: jest.fn(async () => ({ stats: { updated: 1 } }))
      })),
      add: jest.fn(async () => ({ _id: "mock_id" })),
      update: jest.fn(async () => ({ stats: { updated: 1 } })),
      remove: jest.fn(async () => ({ stats: { removed: 1 } }))
    };

    return chain;
  }

  const db = {
    command,
    RegExp: jest.fn(({ regexp, options }) => ({ __regexp: regexp, __options: options })),
    collection: jest.fn(name => {
      if (!collections[name]) {
        const data = options.collections && options.collections[name]
          ? options.collections[name]
          : ALL_LOCAL_QUESTIONS;
        collections[name] = createChainable(name, data);
      }
      return collections[name];
    })
  };

  return db;
}

function loadCloudApi(cloudReady = false, dbMock = null) {
  jest.resetModules();
  const wx = createWxMock();

  if (cloudReady && dbMock) {
    wx.cloud = {
      database: jest.fn(() => dbMock),
      init: jest.fn()
    };
  } else if (cloudReady) {
    wx.cloud = {
      database: jest.fn(() => createMockDb()),
      init: jest.fn()
    };
  }

  installWxGlobals(wx);
  const app = createAppMock({ globalData: { cloudReady } });
  installGetApp(app);

  return require("../utils/cloudApi.js");
}

describe("utils/cloudApi.js - 本地数据模式", () => {
  let cloudApi;

  beforeEach(() => {
    cloudApi = loadCloudApi(false);
  });

  afterEach(() => {
    resetMocks();
  });

  describe("getLocalQuestions - 题目筛选与分页", () => {
    test("无筛选条件时返回全部题目（分页）", () => {
      const result = cloudApi.getLocalQuestions();
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.data.length).toBeLessThanOrEqual(20);
      expect(result.total).toBe(ALL_LOCAL_QUESTIONS.length);
    });

    test("按 bookId 筛选 world-design", () => {
      const result = cloudApi.getLocalQuestions({ bookId: "world-design" });
      expect(result.total).toBe(worldDesignData.questions.length);
      result.data.forEach(q => expect(q.bookId).toBe("world-design"));
    });

    test("按 bookId 筛选 chinese-craft", () => {
      const result = cloudApi.getLocalQuestions({ bookId: "chinese-craft" });
      expect(result.total).toBe(chineseCraftData.questions.length);
    });

    test("按 bookId 筛选 design-art", () => {
      const result = cloudApi.getLocalQuestions({ bookId: "design-art" });
      expect(result.total).toBe(designArtData.questions.length);
    });

    test("按 type 筛选名词解释", () => {
      const result = cloudApi.getLocalQuestions({ type: "noun" });
      const expectedCount = ALL_LOCAL_QUESTIONS.filter(q => q.type === "noun").length;
      expect(result.total).toBe(expectedCount);
      result.data.forEach(q => expect(q.type).toBe("noun"));
    });

    test("按 type 筛选简答题", () => {
      const result = cloudApi.getLocalQuestions({ type: "short" });
      result.data.forEach(q => expect(q.type).toBe("short"));
    });

    test("按 type 筛选论述题", () => {
      const result = cloudApi.getLocalQuestions({ type: "essay" });
      result.data.forEach(q => expect(q.type).toBe("essay"));
    });

    test("按 chapter 筛选章节", () => {
      const result = cloudApi.getLocalQuestions({ bookId: "world-design", chapter: 1 });
      const expected = worldDesignData.questions.filter(q => q.chapter === 1);
      expect(result.total).toBe(expected.length);
      result.data.forEach(q => expect(q.chapter).toBe(1));
    });

    test("组合 bookId + type + chapter 筛选", () => {
      const result = cloudApi.getLocalQuestions({
        bookId: "world-design",
        type: "noun",
        chapter: 1
      });
      result.data.forEach(q => {
        expect(q.bookId).toBe("world-design");
        expect(q.type).toBe("noun");
        expect(q.chapter).toBe(1);
      });
      expect(result.total).toBe(result.data.length);
    });

    test("分页 skip 和 limit 正常工作", () => {
      const page1 = cloudApi.getLocalQuestions({ skip: 0, limit: 10 });
      const page2 = cloudApi.getLocalQuestions({ skip: 10, limit: 10 });

      expect(page1.data.length).toBe(10);
      expect(page2.data.length).toBe(10);

      const page1Ids = page1.data.map(q => q.id);
      const page2Ids = page2.data.map(q => q.id);
      page1Ids.forEach(id => expect(page2Ids).not.toContain(id));
    });

    test("limit 大于剩余题目时只返回剩余题目", () => {
      const result = cloudApi.getLocalQuestions({ skip: 90, limit: 20 });
      expect(result.data.length).toBe(ALL_LOCAL_QUESTIONS.length - 90);
      expect(result.total).toBe(ALL_LOCAL_QUESTIONS.length);
    });
  });

  describe("getCloudQuestions - 云端不可用时回退本地", () => {
    test("cloudReady 为 false 时使用本地数据", async () => {
      const result = await cloudApi.getCloudQuestions({ bookId: "world-design" });
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.total).toBe(worldDesignData.questions.length);
    });

    test("云端查询支持分页参数", async () => {
      const result = await cloudApi.getCloudQuestions({ skip: 0, limit: 5 });
      expect(result.data.length).toBeLessThanOrEqual(5);
    });
  });

  describe("searchQuestions - 本地搜索（通过公开 API）", () => {
    test("按关键词搜索题目内容", async () => {
      const result = await cloudApi.searchQuestions("包豪斯");
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.total).toBeGreaterThan(0);
      result.data.forEach(q => {
        const text = `${q.question} ${q.answer}`.toLowerCase();
        const keywordMatch = (q.keywords || []).some(k =>
          k.toLowerCase().includes("包豪斯")
        );
        expect(text.includes("包豪斯") || keywordMatch).toBe(true);
      });
    });

    test("搜索支持 bookId 筛选", async () => {
      const result = await cloudApi.searchQuestions("设计", { bookId: "design-art" });
      result.data.forEach(q => expect(q.bookId).toBe("design-art"));
    });

    test("搜索支持 type 筛选", async () => {
      const result = await cloudApi.searchQuestions("设计", { type: "essay" });
      result.data.forEach(q => expect(q.type).toBe("essay"));
    });

    test("搜索支持分页", async () => {
      const result = await cloudApi.searchQuestions("设计", { skip: 0, limit: 3 });
      expect(result.data.length).toBeLessThanOrEqual(3);
    });

    test("搜索关键词匹配 keywords 数组", async () => {
      const result = await cloudApi.searchQuestions("唐三彩");
      expect(result.total).toBeGreaterThan(0);
      result.data.forEach(q => {
        expect(q.bookId).toBe("chinese-craft");
      });
    });

    test("无匹配结果返回空数组", async () => {
      const result = await cloudApi.searchQuestions("不存在的关键词xyz");
      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  describe("getQuestionById - 云端不可用时回退本地", () => {
    test("cloudReady 为 false 时使用本地数据", async () => {
      const result = await cloudApi.getQuestionById("cc_noun_001");
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.data.id).toBe("cc_noun_001");
    });

    test("不存在的ID返回失败", async () => {
      const result = await cloudApi.getQuestionById("nonexistent");
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe("getStatistics - 本地统计（通过公开 API）", () => {
    test("返回正确的总题数", async () => {
      const result = await cloudApi.getStatistics();
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.data.totalQuestions).toBe(ALL_LOCAL_QUESTIONS.length);
    });

    test("返回三本书的统计", async () => {
      const result = await cloudApi.getStatistics();
      expect(result.data.bookStats).toHaveProperty("world-design");
      expect(result.data.bookStats).toHaveProperty("chinese-craft");
      expect(result.data.bookStats).toHaveProperty("design-art");
    });

    test("每本书统计包含各题型数量", async () => {
      const result = await cloudApi.getStatistics();
      const { bookStats } = result.data;

      expect(bookStats["world-design"].total).toBe(worldDesignData.questions.length);
      expect(bookStats["world-design"].noun).toBe(
        worldDesignData.questions.filter(q => q.type === "noun").length
      );
      expect(bookStats["world-design"].short).toBe(
        worldDesignData.questions.filter(q => q.type === "short").length
      );
      expect(bookStats["world-design"].essay).toBe(
        worldDesignData.questions.filter(q => q.type === "essay").length
      );

      expect(bookStats["chinese-craft"].total).toBe(chineseCraftData.questions.length);
      expect(bookStats["design-art"].total).toBe(designArtData.questions.length);
    });

    test("各书题型数量之和等于总题数", async () => {
      const result = await cloudApi.getStatistics();
      Object.values(result.data.bookStats).forEach(stat => {
        expect(stat.noun + stat.short + stat.essay).toBe(stat.total);
      });
    });
  });

  describe("getHighFrequencyQuestions - 本地高频题（通过公开 API）", () => {
    test("按 examFrequency 降序排列", async () => {
      const result = await cloudApi.getHighFrequencyQuestions(10);
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");

      for (let i = 1; i < result.data.length; i++) {
        expect(result.data[i - 1].examFrequency).toBeGreaterThanOrEqual(
          result.data[i].examFrequency
        );
      }
    });

    test("返回指定数量的题目", async () => {
      const result = await cloudApi.getHighFrequencyQuestions(5);
      expect(result.data.length).toBe(5);
    });

    test("默认返回10道题", async () => {
      const result = await cloudApi.getHighFrequencyQuestions();
      expect(result.data.length).toBe(10);
    });
  });

  describe("getRandomQuestion - 随机题目", () => {
    test("返回一道随机题目", () => {
      const result = cloudApi.getRandomQuestion();
      expect(result.success).toBe(true);
      expect(result.data).toBeTruthy();
      expect(result.data.id).toBeTruthy();
    });

    test("支持 bookId 筛选", () => {
      const result = cloudApi.getRandomQuestion({ bookId: "chinese-craft" });
      expect(result.success).toBe(true);
      expect(result.data.bookId).toBe("chinese-craft");
    });

    test("支持 type 筛选", () => {
      const result = cloudApi.getRandomQuestion({ type: "essay" });
      expect(result.success).toBe(true);
      expect(result.data.type).toBe("essay");
    });

    test("支持 bookId + type 组合筛选", () => {
      const result = cloudApi.getRandomQuestion({
        bookId: "design-art",
        type: "noun"
      });
      expect(result.success).toBe(true);
      expect(result.data.bookId).toBe("design-art");
      expect(result.data.type).toBe("noun");
    });

    test("无匹配题目时返回失败", () => {
      const result = cloudApi.getRandomQuestion({
        bookId: "world-design",
        type: "nonexistent"
      });
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });
  });
});

describe("utils/cloudApi.js - 云端数据模式", () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    resetMocks();
  });

  test("getCloudQuestions 云端可用时返回云端数据", async () => {
    const mockQuestions = worldDesignData.questions.slice(0, 5);
    const db = createMockDb({
      collections: { questions: mockQuestions }
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getCloudQuestions({ bookId: "world-design" });
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data.length).toBeGreaterThan(0);
  });

  test("getCloudQuestions 云端异常时回退本地", async () => {
    const db = createMockDb();
    db.collection = jest.fn(() => {
      throw new Error("cloud error");
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getCloudQuestions({ bookId: "world-design" });
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.total).toBe(worldDesignData.questions.length);
  });

  test("getQuestionById 云端找到题目时返回云端数据", async () => {
    const mockQuestion = worldDesignData.questions[0];
    const db = createMockDb({
      collections: { questions: [mockQuestion] }
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getQuestionById("wd_noun_001");
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data.id).toBe("wd_noun_001");
  });

  test("getQuestionById 云端未找到时回退本地", async () => {
    const db = createMockDb({
      collections: { questions: [] }
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getQuestionById("wd_noun_001");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.id).toBe("wd_noun_001");
  });

  test("getQuestionById 云端异常时回退本地", async () => {
    const db = createMockDb();
    db.collection = jest.fn(() => {
      throw new Error("cloud error");
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getQuestionById("wd_noun_001");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
  });

  test("getHighFrequencyQuestions 云端可用时返回云端数据", async () => {
    const db = createMockDb({
      collections: { questions: ALL_LOCAL_QUESTIONS.slice(0, 10) }
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getHighFrequencyQuestions(5);
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
  });

  test("getHighFrequencyQuestions 云端异常时回退本地", async () => {
    const db = createMockDb();
    db.collection = jest.fn(() => {
      throw new Error("cloud error");
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getHighFrequencyQuestions(5);
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
  });

  test("getStatistics 云端可用时返回云端数据", async () => {
    const db = createMockDb();
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getStatistics();
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
  });

  test("getStatistics 云端异常时回退本地", async () => {
    const db = createMockDb();
    db.collection = jest.fn(() => {
      throw new Error("cloud error");
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.getStatistics();
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
  });

  test("searchQuestions 云端可用时返回云端数据", async () => {
    const db = createMockDb({
      collections: { questions: ALL_LOCAL_QUESTIONS.slice(0, 5) }
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.searchQuestions("设计", { limit: 5 });
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
  });

  test("searchQuestions 云端异常时回退本地", async () => {
    const db = createMockDb();
    db.collection = jest.fn(() => {
      throw new Error("cloud error");
    });
    const cloudApi = loadCloudApi(true, db);

    const result = await cloudApi.searchQuestions("彩陶");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
  });
});

describe("utils/cloudApi.js - 云端与本地数据结构一致性", () => {
  afterEach(() => {
    resetMocks();
  });

  test("本地题目的字段结构与云端导入结构一致", () => {
    const localQuestion = ALL_LOCAL_QUESTIONS[0];
    const expectedFields = [
      "id", "bookId", "chapter", "chapterName", "type",
      "difficulty", "question", "answer", "keywords",
      "relatedPeople", "year", "examFrequency"
    ];

    expectedFields.forEach(field => {
      expect(localQuestion).toHaveProperty(field);
    });
  });

  test("getLocalQuestions 和 getStatistics 的数据可对应", async () => {
    const cloudApi = loadCloudApi(false);

    const questionsResult = cloudApi.getLocalQuestions({ limit: 999 });
    const statsResult = await cloudApi.getStatistics();

    let typeCount = 0;
    Object.values(statsResult.data.bookStats).forEach(stat => {
      typeCount += stat.noun + stat.short + stat.essay;
    });

    expect(questionsResult.total).toBe(statsResult.data.totalQuestions);
    expect(typeCount).toBe(statsResult.data.totalQuestions);
  });

  test("所有本地题目的 bookId 都能对应到统计中的书籍", async () => {
    const cloudApi = loadCloudApi(false);
    const result = cloudApi.getLocalQuestions({ limit: 999 });
    const stats = await cloudApi.getStatistics();

    result.data.forEach(q => {
      expect(stats.data.bookStats).toHaveProperty(q.bookId);
    });
  });

  test("COLLECTION 常量包含正确的集合名", () => {
    const cloudApi = loadCloudApi(false);
    expect(cloudApi.COLLECTION).toEqual({
      QUESTIONS: "questions",
      USER_RECORDS: "user_records",
      STATISTICS: "statistics"
    });
  });
});
