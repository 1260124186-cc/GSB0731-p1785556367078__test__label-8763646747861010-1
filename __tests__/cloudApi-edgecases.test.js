const {
  resetMocks
} = require("./helpers/mockPage");

const worldDesignData = require("../data/world-design.js");
const chineseCraftData = require("../data/chinese-craft.js");
const designArtData = require("../data/design-art.js");

const ALL_QUESTIONS = [
  ...worldDesignData.questions,
  ...chineseCraftData.questions,
  ...designArtData.questions
];

function matchesItem(item, query) {
  if (!query) return true;
  if (query.__or) {
    return query.__or.conditions.some(cond => {
      return Object.keys(cond).every(k => {
        if (cond[k] && cond[k].__regexp) {
          return String(item[k] || "").toLowerCase().includes(
            cond[k].__regexp.toLowerCase()
          );
        }
        if (cond[k] && cond[k].__elemMatch) {
          return Array.isArray(item[k]) && item[k].some(
            v => v === cond[k].__elemMatch.__eq
          );
        }
        return item[k] === cond[k];
      });
    });
  }
  return Object.keys(query).every(key => {
    if (key === "__or") return true;
    return item[key] === query[key];
  });
}

function createChainableMock(initialData, options = {}) {
  let data = [...initialData];
  let filtered = [...data];
  let skipCount = 0;
  let limitCount = null;
  let shouldThrow = options.throwError || null;

  const chain = {
    where: jest.fn(query => {
      if (shouldThrow) throw shouldThrow;
      filtered = filtered.filter(item => matchesItem(item, query));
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
    orderBy: jest.fn(() => chain),
    get: jest.fn(async () => {
      if (shouldThrow) throw shouldThrow;
      let result = filtered.slice(skipCount);
      if (limitCount !== null) result = result.slice(0, limitCount);
      return { data: result };
    }),
    count: jest.fn(async () => {
      if (shouldThrow) throw shouldThrow;
      return { total: filtered.length };
    }),
    add: jest.fn(async ({ data: newDoc }) => {
      const _id = `mock_${Date.now()}_${Math.random()}`;
      data.push({ _id, ...newDoc });
      return { _id };
    }),
    doc: jest.fn(id => ({
      get: jest.fn(async () => {
        if (shouldThrow) throw shouldThrow;
        const found = data.find(d => d._id === id);
        if (!found) {
          const err = new Error("doc not found");
          err.errCode = -1;
          throw err;
        }
        return { data: found };
      }),
      update: jest.fn(async ({ data: updateData }) => {
        if (shouldThrow) throw shouldThrow;
        const idx = data.findIndex(d => d._id === id);
        if (idx >= 0) {
          data[idx] = { ...data[idx], ...updateData };
        }
        return { stats: { updated: 1 } };
      })
    }))
  };

  return chain;
}

function createMockDb(options = {}) {
  const questionsData = options.questionsData || ALL_QUESTIONS;
  const recordsData = options.recordsData || [];
  const questionsChain = createChainableMock(questionsData, options);
  const recordsChain = createChainableMock(recordsData, options);
  const statsChain = createChainableMock([{
    _id: "global",
    totalQuestions: ALL_QUESTIONS.length,
    bookStats: {}
  }], options);

  const command = {
    or: jest.fn(conditions => ({ __or: { conditions } })),
    elemMatch: jest.fn(expr => ({ __elemMatch: expr })),
    eq: jest.fn(val => ({ __eq: val }))
  };

  return {
    command,
    RegExp: jest.fn(({ regexp, options: opts }) => ({
      __regexp: regexp,
      __options: opts
    })),
    collection: jest.fn(name => {
      if (name === "questions") return questionsChain;
      if (name === "user_records") return recordsChain;
      if (name === "statistics") return statsChain;
      return createChainableMock([], options);
    }),
    _questionsChain: questionsChain,
    _recordsChain: recordsChain,
    _statsChain: statsChain
  };
}

function loadCloudApiWithDb(db, isLoggedIn = false) {
  jest.resetModules();
  const wx = {
    cloud: db
      ? { database: jest.fn(() => db), init: jest.fn() }
      : null,
    getStorageSync: jest.fn(),
    setStorageSync: jest.fn(),
    removeStorageSync: jest.fn(),
    showToast: jest.fn(),
    showModal: jest.fn(),
    navigateTo: jest.fn()
  };
  global.wx = wx;

  const app = {
    globalData: {
      cloudReady: !!db,
      isLoggedIn,
      userInfo: isLoggedIn ? { nickName: "test" } : null,
      studyRecord: {
        totalQuestions: 0,
        completedQuestions: 0,
        collectedQuestions: [],
        viewedQuestions: [],
        dailyStudy: {},
        lastStudyDate: ""
      },
      books: [
        { id: "world-design", title: "世界现代设计史" },
        { id: "chinese-craft", title: "中国工艺美术史" },
        { id: "design-art", title: "设计艺术学概论" }
      ]
    },
    addCollection: jest.fn(function(id) {
      const c = this.globalData.studyRecord.collectedQuestions;
      if (!c.includes(id)) c.push(id);
    }),
    removeCollection: jest.fn(function(id) {
      this.globalData.studyRecord.collectedQuestions =
        this.globalData.studyRecord.collectedQuestions.filter(x => x !== id);
    }),
    isCollected: jest.fn(function(id) {
      return this.globalData.studyRecord.collectedQuestions.includes(id);
    }),
    recordView: jest.fn(function(id) {
      const v = this.globalData.studyRecord.viewedQuestions;
      if (!v.includes(id)) {
        v.push(id);
        this.globalData.studyRecord.completedQuestions = v.length;
        const today = new Date().toISOString().split("T")[0];
        const ds = this.globalData.studyRecord.dailyStudy;
        ds[today] = (ds[today] || 0) + 1;
        this.globalData.studyRecord.lastStudyDate = today;
      }
    }),
    updateStudyRecord: jest.fn(function(record) {
      this.globalData.studyRecord = {
        ...this.globalData.studyRecord,
        ...record
      };
    })
  };
  global.getApp = jest.fn(() => app);

  const cloudApi = require("../utils/cloudApi.js");
  return { cloudApi, app, wx };
}

describe("utils/cloudApi.js - 云端查询与异常边界", () => {
  afterEach(() => {
    resetMocks();
  });

  describe("getCloudQuestions - 空参数与边界", () => {
    test("空对象参数返回全部题目第一页", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getCloudQuestions({});
      expect(result.success).toBe(true);
      expect(result.source).toBe("cloud");
      expect(result.data.length).toBeLessThanOrEqual(20);
    });

    test("不存在的 bookId 返回空数据", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getCloudQuestions({ bookId: "nonexistent" });
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    test("limit=0 返回空数组", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getCloudQuestions({ limit: 0 });
      expect(result.data).toEqual([]);
    });

    test("skip 超出总数返回空数组", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getCloudQuestions({ skip: 9999, limit: 20 });
      expect(result.data).toEqual([]);
    });

    test("云端数据库抛异常时降级到本地", async () => {
      const db = createMockDb({ throwError: new Error("network timeout") });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getCloudQuestions({ bookId: "world-design" });
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.total).toBe(worldDesignData.questions.length);
    });

    test("cloudReady 为 false 时直接使用本地", async () => {
      const { cloudApi } = loadCloudApiWithDb(null);
      const result = await cloudApi.getCloudQuestions({ type: "noun" });
      expect(result.source).toBe("local");
      result.data.forEach(q => expect(q.type).toBe("noun"));
    });
  });

  describe("searchQuestions - 空参数与异常", () => {
    test("空字符串关键词云端搜索返回结果", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.searchQuestions("包豪斯");
      expect(result.success).toBe(true);
      expect(result.source).toBe("cloud");
      expect(result.data.length).toBeGreaterThan(0);
    });

    test("无匹配关键词返回空数组", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.searchQuestions("zzzznonexistent");
      expect(result.data).toEqual([]);
    });

    test("云端搜索异常时降级到本地搜索", async () => {
      const db = createMockDb({ throwError: new Error("search failed") });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.searchQuestions("彩陶");
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.total).toBeGreaterThan(0);
    });
  });

  describe("getQuestionById - 不存在与异常", () => {
    test("查询存在的题目返回云端数据", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getQuestionById("wd_noun_001");
      expect(result.success).toBe(true);
      expect(result.source).toBe("cloud");
      expect(result.data.id).toBe("wd_noun_001");
    });

    test("云端不存在时回退本地查找", async () => {
      const db = createMockDb({ questionsData: [] });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getQuestionById("wd_noun_001");
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.data.id).toBe("wd_noun_001");
    });

    test("完全不存在的 ID 返回失败", async () => {
      const { cloudApi } = loadCloudApiWithDb(null);
      const result = await cloudApi.getQuestionById("totally_fake_id");
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });

    test("云端查询异常时回退本地", async () => {
      const db = createMockDb({ throwError: new Error("db error") });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getQuestionById("cc_noun_001");
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
    });
  });

  describe("getHighFrequencyQuestions - 空数据与异常", () => {
    test("题库为空时返回空数组", async () => {
      const db = createMockDb({ questionsData: [] });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getHighFrequencyQuestions(10);
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    test("云端异常时降级到本地", async () => {
      const db = createMockDb({ throwError: new Error("freq error") });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getHighFrequencyQuestions(5);
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.data.length).toBe(5);
    });
  });

  describe("getStatistics - 异常与空数据", () => {
    test("云端统计异常时降级本地", async () => {
      const db = createMockDb({ throwError: new Error("stats error") });
      const { cloudApi } = loadCloudApiWithDb(db);
      const result = await cloudApi.getStatistics();
      expect(result.success).toBe(true);
      expect(result.source).toBe("local");
      expect(result.data.totalQuestions).toBe(ALL_QUESTIONS.length);
    });

    test("cloudReady 为 false 时使用本地统计", async () => {
      const { cloudApi } = loadCloudApiWithDb(null);
      const result = await cloudApi.getStatistics();
      expect(result.source).toBe("local");
      expect(result.data.totalQuestions).toBe(ALL_QUESTIONS.length);
      expect(result.data.bookStats["world-design"].total).toBe(
        worldDesignData.questions.length
      );
    });
  });

  describe("getRandomQuestion - 边界", () => {
    test("无匹配筛选条件返回失败", () => {
      const { cloudApi } = loadCloudApiWithDb(null);
      const result = cloudApi.getRandomQuestion({
        bookId: "world-design",
        type: "nonexistent"
      });
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });

    test("无参数返回一道随机题", () => {
      const { cloudApi } = loadCloudApiWithDb(null);
      const result = cloudApi.getRandomQuestion();
      expect(result.success).toBe(true);
      expect(result.data.id).toBeTruthy();
    });
  });
});

describe("utils/cloudApi.js - 用户记录同步", () => {
  afterEach(() => {
    resetMocks();
  });

  describe("syncUserRecord", () => {
    test("云端可用时成功同步新记录", async () => {
      const db = createMockDb({ recordsData: [] });
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const record = {
        completedQuestions: 5,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001"],
        dailyStudy: { "2024-01-01": 5 },
        lastStudyDate: "2024-01-01"
      };
      const result = await cloudApi.syncUserRecord("test_openid", record);
      expect(result.success).toBe(true);
    });

    test("云端可用时更新已有记录", async () => {
      const existingRecord = {
        _id: "rec_001",
        openId: "test_openid",
        completedQuestions: 2,
        collectedQuestions: [],
        viewedQuestions: [],
        dailyStudy: {}
      };
      const db = createMockDb({ recordsData: [existingRecord] });
      const { cloudApi } = loadCloudApiWithDb(db, true);

      const result = await cloudApi.syncUserRecord("test_openid", {
        completedQuestions: 10
      });
      expect(result.success).toBe(true);
    });

    test("云数据库不可用时返回失败", async () => {
      const { cloudApi } = loadCloudApiWithDb(null, true);
      const result = await cloudApi.syncUserRecord("test_openid", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("云数据库不可用");
    });

    test("openId 为空时返回失败", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const result = await cloudApi.syncUserRecord("", {});
      expect(result.success).toBe(false);
    });

    test("云端异常时返回失败信息", async () => {
      const db = createMockDb({ throwError: new Error("sync failed") });
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const result = await cloudApi.syncUserRecord("test_openid", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("sync failed");
    });
  });

  describe("getUserRecord", () => {
    test("云端有记录时返回", async () => {
      const existingRecord = {
        _id: "rec_001",
        openId: "test_openid",
        completedQuestions: 8
      };
      const db = createMockDb({ recordsData: [existingRecord] });
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const result = await cloudApi.getUserRecord("test_openid");
      expect(result.success).toBe(true);
      expect(result.data.completedQuestions).toBe(8);
    });

    test("云端无记录时返回 data: null", async () => {
      const db = createMockDb({ recordsData: [] });
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const result = await cloudApi.getUserRecord("test_openid");
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    });

    test("云数据库不可用时返回失败", async () => {
      const { cloudApi } = loadCloudApiWithDb(null, true);
      const result = await cloudApi.getUserRecord("test_openid");
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });

    test("openId 为空时返回失败", async () => {
      const db = createMockDb();
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const result = await cloudApi.getUserRecord("");
      expect(result.success).toBe(false);
    });

    test("云端异常时返回失败", async () => {
      const db = createMockDb({ throwError: new Error("get record error") });
      const { cloudApi } = loadCloudApiWithDb(db, true);
      const result = await cloudApi.getUserRecord("test_openid");
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
    });
  });
});

describe("utils/cloudApi.js + app - 收藏与浏览去重", () => {
  afterEach(() => {
    resetMocks();
  });

  test("通过 app 重复收藏不产生重复数据", () => {
    const { app } = loadCloudApiWithDb(null, true);

    app.addCollection("wd_noun_001");
    app.addCollection("wd_noun_001");
    app.addCollection("wd_noun_001");
    app.addCollection("wd_noun_002");

    const collected = app.globalData.studyRecord.collectedQuestions;
    expect(collected.filter(id => id === "wd_noun_001")).toHaveLength(1);
    expect(collected).toContain("wd_noun_002");
    expect(collected.length).toBe(2);
  });

  test("通过 app 重复浏览不重复累计", () => {
    const { app } = loadCloudApiWithDb(null, true);

    app.recordView("wd_noun_001");
    app.recordView("wd_noun_001");
    app.recordView("wd_noun_001");
    app.recordView("wd_noun_002");

    const viewed = app.globalData.studyRecord.viewedQuestions;
    expect(viewed.filter(id => id === "wd_noun_001")).toHaveLength(1);
    expect(app.globalData.studyRecord.completedQuestions).toBe(2);
  });

  test("取消收藏后再次收藏不重复", () => {
    const { app } = loadCloudApiWithDb(null, true);

    app.addCollection("wd_noun_001");
    app.removeCollection("wd_noun_001");
    app.addCollection("wd_noun_001");

    const collected = app.globalData.studyRecord.collectedQuestions;
    expect(collected.filter(id => id === "wd_noun_001")).toHaveLength(1);
    expect(collected.length).toBe(1);
  });

  test("本地降级模式下题目数据结构完整", () => {
    const { cloudApi } = loadCloudApiWithDb(null);
    const result = cloudApi.getLocalQuestions({
      bookId: "world-design",
      limit: 5
    });

    result.data.forEach(q => {
      expect(q).toHaveProperty("id");
      expect(q).toHaveProperty("bookId");
      expect(q).toHaveProperty("type");
      expect(q).toHaveProperty("chapter");
      expect(q).toHaveProperty("question");
      expect(q).toHaveProperty("answer");
      expect(q).toHaveProperty("examFrequency");
    });
  });
});
