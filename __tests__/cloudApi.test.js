const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const ALL_QUESTIONS = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];

function createMockCloudDb(initialQuestions = ALL_QUESTIONS) {
  const questions = initialQuestions.map((q, idx) => ({
    ...q,
    _id: `cloud_${String(idx + 1).padStart(4, "0")}`
  }));

  const statsDoc = { _id: "global", totalQuestions: questions.length };
  const records = [];

  function matchesConditions(item, condition) {
    if (!condition) return true;
    if (condition.__type === "or") {
      return condition.conditions.some(c => matchesConditions(item, c));
    }
    if (condition.__type === "and") {
      return condition.conditions.every(c => matchesConditions(item, c));
    }
    if (condition.__type === "elemMatch") {
      const arr = item[condition.field];
      return Array.isArray(arr) && arr.some(v => condition.command.__matches(v));
    }
    if (condition.__type === "eq") {
      return item[condition.field] === condition.value;
    }
    return Object.entries(condition).every(([key, value]) => {
      if (value && value.__type === "regexp") {
        return typeof item[key] === "string" && new RegExp(value.regexp, value.options).test(item[key]);
      }
      if (value && value.__type === "command") {
        return value.__matches(item[key]);
      }
      return item[key] === value;
    });
  }

  function createQuery(collectionName, initialConditions = []) {
    const conditions = [...initialConditions];
    let skipCount = 0;
    let limitCount = Infinity;
    const orderByFields = [];

    const builder = {
      where(cond) {
        conditions.push(cond);
        return builder;
      },
      skip(n) {
        skipCount = n;
        return builder;
      },
      limit(n) {
        limitCount = n;
        return builder;
      },
      orderBy(field, direction) {
        orderByFields.push({ field, direction });
        return builder;
      },
      async get() {
        let data = collectionStore[collectionName].filter(item =>
          conditions.every(c => matchesConditions(item, c))
        );

        orderByFields.forEach(({ field, direction }) => {
          data.sort((a, b) => {
            if (a[field] === b[field]) return 0;
            const cmp = a[field] > b[field] ? 1 : -1;
            return direction === "desc" ? -cmp : cmp;
          });
        });

        const total = data.length;
        data = data.slice(skipCount, skipCount + limitCount);
        return { data, total };
      },
      async count() {
        const data = collectionStore[collectionName].filter(item =>
          conditions.every(c => matchesConditions(item, c))
        );
        return { total: data.length };
      },
      async update({ data }) {
        return { updated: 1 };
      },
      async add({ data }) {
        const newItem = { _id: `new_${Date.now()}`, ...data };
        collectionStore[collectionName].push(newItem);
        return { _id: newItem._id };
      },
      doc(id) {
        return {
          async get() {
            const item = collectionStore[collectionName].find(i => i._id === id);
            if (!item) throw new Error("document not found");
            return { data: item };
          },
          async update({ data }) {
            return { updated: 1 };
          }
        };
      }
    };
    return builder;
  }

  const collectionStore = {
    questions: [...questions],
    statistics: [statsDoc],
    user_records: records
  };

  const db = {
    collection(name) {
      return createQuery(name);
    },
    command: {
      or(conditions) {
        return { __type: "or", conditions };
      },
      and(conditions) {
        return { __type: "and", conditions };
      },
      eq(value) {
        return { __type: "command", __matches: v => v === value };
      },
      elemMatch(command) {
        return (field) => ({ __type: "elemMatch", field, command });
      }
    },
    RegExp({ regexp, options }) {
      return { __type: "regexp", regexp, options };
    }
  };

  return {
    db,
    _store: collectionStore,
    setQuestions(newQuestions) {
      collectionStore.questions = newQuestions.map((q, idx) => ({
        ...q,
        _id: `cloud_${String(idx + 1).padStart(4, "0")}`
      }));
    }
  };
}

function createMockApp(cloudReady, cloudDb) {
  return {
    globalData: {
      cloudReady,
      userInfo: null,
      studyRecord: {
        totalQuestions: 0,
        completedQuestions: 0,
        collectedQuestions: [],
        viewedQuestions: [],
        dailyStudy: {},
        lastStudyDate: ""
      }
    }
  };
}

function loadCloudApi(cloudReady, cloudDb) {
  const app = createMockApp(cloudReady);
  global.getApp = () => app;
  global.wx = {
    cloud: cloudReady
      ? {
        init: jest.fn(),
        database: () => cloudDb.db
      }
      : undefined
  };

  let cloudApi;
  jest.isolateModules(() => {
    cloudApi = require("../utils/cloudApi.js");
  });
  return { cloudApi, app };
}

describe("utils/cloudApi.js - 本地模式数据结构", () => {
  let cloudApi;

  beforeEach(() => {
    cloudApi = loadCloudApi(false, null).cloudApi;
  });

  test("getLocalQuestions 默认返回结构正确", () => {
    const result = cloudApi.getLocalQuestions();
    expect(result).toEqual(
      expect.objectContaining({
        success: true,
        source: "local",
        total: 97,
        data: expect.any(Array)
      })
    );
    expect(result.data).toHaveLength(20);
  });

  test("getLocalQuestions 支持 bookId 过滤", () => {
    expect(cloudApi.getLocalQuestions({ bookId: "world-design" }).total).toBe(35);
    expect(cloudApi.getLocalQuestions({ bookId: "chinese-craft" }).total).toBe(34);
    expect(cloudApi.getLocalQuestions({ bookId: "design-art" }).total).toBe(28);
  });

  test("getLocalQuestions 支持 type 过滤并保持题目字段完整", () => {
    const result = cloudApi.getLocalQuestions({ bookId: "world-design", type: "essay" });
    expect(result.total).toBe(3);
    result.data.forEach(q => {
      expect(q.bookId).toBe("world-design");
      expect(q.type).toBe("essay");
      expect(q).toHaveProperty("id");
      expect(q).toHaveProperty("chapter");
      expect(q).toHaveProperty("question");
      expect(q).toHaveProperty("answer");
      expect(q).toHaveProperty("examFrequency");
    });
  });

  test("getLocalQuestions 支持 chapter 过滤", () => {
    const result = cloudApi.getLocalQuestions({ bookId: "world-design", chapter: 1 });
    result.data.forEach(q => {
      expect(q.chapter).toBe(1);
    });
  });

  test("getLocalQuestions 分页：skip/limit 正确切片且不重不漏", () => {
    const page1 = cloudApi.getLocalQuestions({ skip: 0, limit: 10 });
    const page2 = cloudApi.getLocalQuestions({ skip: 10, limit: 10 });
    const page3 = cloudApi.getLocalQuestions({ skip: 20, limit: 100 });

    expect(page1.data).toHaveLength(10);
    expect(page2.data).toHaveLength(10);
    expect(page3.data).toHaveLength(77);
    expect(page1.total).toBe(97);
    expect(page2.total).toBe(97);
    expect(page3.total).toBe(97);

    const ids = new Set([
      ...page1.data.map(q => q.id),
      ...page2.data.map(q => q.id),
      ...page3.data.map(q => q.id)
    ]);
    expect(ids.size).toBe(97);
  });

  test("getLocalQuestionById 能查到真实题目", async () => {
    const result = await cloudApi.getQuestionById("wd_noun_012");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.id).toBe("wd_noun_012");
  });

  test("getLocalHighFrequencyQuestions 默认返回 10 道并按考频降序", async () => {
    const result = await cloudApi.getHighFrequencyQuestions();
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.length).toBeLessThanOrEqual(10);
    for (let i = 1; i < result.data.length; i++) {
      expect(result.data[i - 1].examFrequency).toBeGreaterThanOrEqual(
        result.data[i].examFrequency
      );
    }
  });

  test("getLocalStatistics 返回三本书及总题量", async () => {
    const result = await cloudApi.getStatistics();
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.totalQuestions).toBe(97);
    expect(result.data.bookStats["world-design"]).toEqual({
      total: 35,
      noun: 26,
      short: 6,
      essay: 3
    });
    expect(result.data.bookStats["chinese-craft"]).toEqual({
      total: 34,
      noun: 28,
      short: 4,
      essay: 2
    });
    expect(result.data.bookStats["design-art"]).toEqual({
      total: 28,
      noun: 22,
      short: 4,
      essay: 2
    });
  });

  test("getRandomQuestion 在本地模式下返回随机题，结构完整", () => {
    const result = cloudApi.getRandomQuestion({ bookId: "world-design", type: "noun" });
    expect(result.success).toBe(true);
    expect(result.data).not.toBeNull();
    expect(result.data.bookId).toBe("world-design");
    expect(result.data.type).toBe("noun");
    expect(result.data).toHaveProperty("id");
    expect(result.data).toHaveProperty("question");
  });

  test("getRandomQuestion 无匹配时返回 success=false", () => {
    const result = cloudApi.getRandomQuestion({ bookId: "not-exist" });
    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
  });
});

describe("utils/cloudApi.js - 本地搜索", () => {
  let cloudApi;

  beforeEach(() => {
    cloudApi = loadCloudApi(false, null).cloudApi;
  });

  test("searchQuestions 能搜索题干", async () => {
    const result = await cloudApi.searchQuestions("包豪斯");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.total).toBeGreaterThan(0);
    result.data.forEach(q => {
      const hit =
        q.question.includes("包豪斯") ||
        q.answer.includes("包豪斯") ||
        (q.keywords || []).some(k => k.includes("包豪斯"));
      expect(hit).toBe(true);
    });
  });

  test("searchQuestions 支持 bookId/type 过滤", async () => {
    const result = await cloudApi.searchQuestions("设计", {
      bookId: "design-art",
      type: "essay"
    });
    result.data.forEach(q => {
      expect(q.bookId).toBe("design-art");
      expect(q.type).toBe("essay");
    });
  });

  test("searchQuestions 支持分页", async () => {
    const p1 = await cloudApi.searchQuestions("设计", { skip: 0, limit: 5 });
    const p2 = await cloudApi.searchQuestions("设计", { skip: 5, limit: 5 });
    expect(p1.data).toHaveLength(5);
    expect(p2.data).toHaveLength(5);
    expect(new Set([...p1.data.map(q => q.id), ...p2.data.map(q => q.id)]).size).toBe(10);
  });

  test("searchQuestions 大小写不敏感", async () => {
    const lower = await cloudApi.searchQuestions("design");
    const upper = await cloudApi.searchQuestions("DESIGN");
    expect(lower.total).toBe(upper.total);
    expect(lower.total).toBeGreaterThan(0);
  });
});

describe("utils/cloudApi.js - 云端可用时的调用与结构", () => {
  let mockCloud;
  let cloudApi;

  beforeEach(() => {
    mockCloud = createMockCloudDb();
    cloudApi = loadCloudApi(true, mockCloud).cloudApi;
  });

  test("getCloudQuestions 返回云端数据，结构含 success/data/source", async () => {
    const result = await cloudApi.getCloudQuestions({ limit: 10 });
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(Array.isArray(result.data)).toBe(true);
    expect(result.data.length).toBeLessThanOrEqual(10);
  });

  test("getCloudQuestions 支持 bookId/type/chapter 过滤", async () => {
    const byBook = await cloudApi.getCloudQuestions({ bookId: "world-design", limit: 100 });
    byBook.data.forEach(q => expect(q.bookId).toBe("world-design"));

    const byType = await cloudApi.getCloudQuestions({ type: "essay", limit: 100 });
    byType.data.forEach(q => expect(q.type).toBe("essay"));

    const byChapter = await cloudApi.getCloudQuestions({
      bookId: "world-design",
      chapter: 1,
      limit: 100
    });
    byChapter.data.forEach(q => expect(q.chapter).toBe(1));
  });

  test("getCloudQuestions 按 examFrequency 降序", async () => {
    const result = await cloudApi.getCloudQuestions({ limit: 20 });
    for (let i = 1; i < result.data.length; i++) {
      expect(result.data[i - 1].examFrequency).toBeGreaterThanOrEqual(
        result.data[i].examFrequency
      );
    }
  });

  test("云端返回的题目字段与本地题目结构一致", async () => {
    const result = await cloudApi.getCloudQuestions({ limit: 50 });
    result.data.forEach(q => {
      expect(q).toHaveProperty("id");
      expect(q).toHaveProperty("bookId");
      expect(q).toHaveProperty("chapter");
      expect(q).toHaveProperty("chapterName");
      expect(q).toHaveProperty("type");
      expect(q).toHaveProperty("difficulty");
      expect(q).toHaveProperty("question");
      expect(q).toHaveProperty("answer");
      expect(q).toHaveProperty("keywords");
      expect(q).toHaveProperty("relatedPeople");
      expect(q).toHaveProperty("year");
      expect(q).toHaveProperty("examFrequency");
    });
  });

  test("getQuestionById 云端模式返回真实题目", async () => {
    const result = await cloudApi.getQuestionById("cc_noun_022");
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data.id).toBe("cc_noun_022");
    expect(result.data.bookId).toBe("chinese-craft");
  });

  test("getQuestionById 云端无此题目时回退本地", async () => {
    const result = await cloudApi.getQuestionById("not_in_cloud");
    expect(result.success).toBe(false);
    expect(result.source).toBe("local");
    expect(result.data).toBeNull();
  });

  test("searchQuestions 云端模式可按关键词搜索", async () => {
    const result = await cloudApi.searchQuestions("包豪斯");
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data.length).toBeGreaterThan(0);
    result.data.forEach(q => {
      const text = `${q.question} ${q.answer} ${(q.keywords || []).join(" ")}`;
      expect(text).toContain("包豪斯");
    });
  });

  test("searchQuestions 云端模式支持 bookId 过滤", async () => {
    const result = await cloudApi.searchQuestions("设计", { bookId: "design-art" });
    result.data.forEach(q => expect(q.bookId).toBe("design-art"));
  });

  test("getHighFrequencyQuestions 云端模式按考频返回", async () => {
    const result = await cloudApi.getHighFrequencyQuestions(5);
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data).toHaveLength(5);
    for (let i = 1; i < result.data.length; i++) {
      expect(result.data[i - 1].examFrequency).toBeGreaterThanOrEqual(
        result.data[i].examFrequency
      );
    }
  });

  test("getStatistics 云端模式返回 statistics 文档", async () => {
    const result = await cloudApi.getStatistics();
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data.totalQuestions).toBe(97);
  });
});

describe("utils/cloudApi.js - 云端失败时回退本地", () => {
  test("getCloudQuestions 在云端抛错时回退到本地", async () => {
    const brokenDb = {
      collection() {
        throw new Error("cloud unavailable");
      }
    };
    const { cloudApi } = loadCloudApi(true, { db: brokenDb });
    const result = await cloudApi.getCloudQuestions({ limit: 10 });
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.total).toBe(97);
  });

  test("getStatistics 云端失败时回退本地统计", async () => {
    const brokenDb = {
      collection() {
        throw new Error("cloud unavailable");
      }
    };
    const { cloudApi } = loadCloudApi(true, { db: brokenDb });
    const result = await cloudApi.getStatistics();
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.totalQuestions).toBe(97);
  });
});

describe("utils/cloudApi.js - 用户记录同步", () => {
  test("syncUserRecord 在无云环境时返回失败", async () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = await cloudApi.syncUserRecord("openid-xxx", { completed: 1 });
    expect(result.success).toBe(false);
  });

  test("syncUserRecord 在云端可用时新增记录", async () => {
    const mockCloud = createMockCloudDb();
    const { cloudApi } = loadCloudApi(true, mockCloud);

    const result = await cloudApi.syncUserRecord("openid-new", {
      completedQuestions: 5
    });
    expect(result.success).toBe(true);
    expect(mockCloud._store.user_records.length).toBe(1);
    expect(mockCloud._store.user_records[0].openId).toBe("openid-new");
  });

  test("getUserRecord 未登录时返回失败", async () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = await cloudApi.getUserRecord(null);
    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
  });

  test("getUserRecord 云端有记录时返回该记录", async () => {
    const mockCloud = createMockCloudDb();
    mockCloud._store.user_records.push({
      _id: "rec_1",
      openId: "openid-1",
      completedQuestions: 8
    });
    const { cloudApi } = loadCloudApi(true, mockCloud);
    const result = await cloudApi.getUserRecord("openid-1");
    expect(result.success).toBe(true);
    expect(result.data.openId).toBe("openid-1");
  });

  test("getUserRecord 云端无记录时返回 success=true、data=null", async () => {
    const mockCloud = createMockCloudDb();
    const { cloudApi } = loadCloudApi(true, mockCloud);
    const result = await cloudApi.getUserRecord("openid-new");
    expect(result.success).toBe(true);
    expect(result.data).toBeNull();
  });

  test("syncUserRecord 已存在记录时执行 update 而非新增", async () => {
    const mockCloud = createMockCloudDb();
    mockCloud._store.user_records.push({
      _id: "rec_1",
      openId: "openid-1",
      completedQuestions: 1
    });
    const { cloudApi } = loadCloudApi(true, mockCloud);
    const result = await cloudApi.syncUserRecord("openid-1", {
      completedQuestions: 99
    });
    expect(result.success).toBe(true);
    expect(mockCloud._store.user_records).toHaveLength(1);
  });

  test("getRandomQuestion 支持 type 过滤", () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = cloudApi.getRandomQuestion({ type: "essay" });
    expect(result.success).toBe(true);
    expect(result.data.type).toBe("essay");
  });
});

describe("utils/cloudApi.js - 异常参数与空数据", () => {
  test("getLocalQuestions 未知 bookId 返回空数据", () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = cloudApi.getLocalQuestions({ bookId: "unknown" });
    expect(result.success).toBe(true);
    expect(result.total).toBe(0);
    expect(result.data).toEqual([]);
  });

  test("getLocalQuestions 无匹配 type/chapter 组合时返回空数据", () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = cloudApi.getLocalQuestions({
      bookId: "world-design",
      type: "essay",
      chapter: 2
    });
    expect(result.total).toBe(0);
    expect(result.data).toEqual([]);
  });

  test("getLocalQuestions 错误分页（skip 超过总数）返回空数组但 total 正确", () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = cloudApi.getLocalQuestions({ skip: 500, limit: 10 });
    expect(result.total).toBe(97);
    expect(result.data).toEqual([]);
  });

  test("getLocalQuestionById 通过 getQuestionById 本地路径返回 null", async () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = await cloudApi.getQuestionById("ghost_id");
    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
    expect(result.source).toBe("local");
  });

  test("getCloudQuestions 云端空集合返回空数组", async () => {
    const emptyCloud = createMockCloudDb([]);
    const { cloudApi } = loadCloudApi(true, emptyCloud);
    const result = await cloudApi.getCloudQuestions();
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.total).toBe(0);
    expect(result.data).toEqual([]);
  });

  test("searchQuestions 空关键词本地模式返回本地结果结构", async () => {
    const { cloudApi } = loadCloudApi(false, null);
    const result = await cloudApi.searchQuestions("");
    expect(result.success).toBe(true);
    expect(Array.isArray(result.data)).toBe(true);
    expect(result.total).toBe(97);
  });

  test("searchQuestions 云端查询抛错时降级到本地", async () => {
    const brokenDb = {
      collection() {
        return {
          where() {
            return this;
          },
          skip() {
            return this;
          },
          limit() {
            return this;
          },
          async get() {
            throw new Error("network error");
          }
        };
      },
      command: {
        or: () => ({ __cmd: "or" }),
        elemMatch: () => ({ __cmd: "elemMatch" }),
        eq: v => v
      },
      RegExp: () => ({})
    };
    const { cloudApi } = loadCloudApi(true, { db: brokenDb });
    const result = await cloudApi.searchQuestions("包豪斯");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.length).toBeGreaterThan(0);
  });

  test("getHighFrequencyQuestions 云端失败时回退本地", async () => {
    const brokenDb = {
      collection() {
        throw new Error("db down");
      }
    };
    const { cloudApi } = loadCloudApi(true, { db: brokenDb });
    const result = await cloudApi.getHighFrequencyQuestions(5);
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.length).toBeLessThanOrEqual(5);
  });

  test("getQuestionById 云端抛错时回退本地查到真实题目", async () => {
    const brokenDb = {
      collection() {
        throw new Error("db down");
      }
    };
    const { cloudApi } = loadCloudApi(true, { db: brokenDb });
    const result = await cloudApi.getQuestionById("wd_noun_001");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.id).toBe("wd_noun_001");
  });
});
