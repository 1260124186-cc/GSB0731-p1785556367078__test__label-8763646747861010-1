/* eslint-env jest */
/**
 * utils/cloudApi.js 单元测试
 * 覆盖：本地降级路径的筛选/搜索/分页/考频排序/统计，
 *       云端路径（mock wx.cloud.database）的查询构造与返回结构，
 *       以及本地与云端返回结构的一致性。
 * 全部基于三份真实题库数据计算期望值。
 */
const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const allQuestions = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];

const ids = list => list.map(q => q.id);

// 用真实题目模拟云端文档（云端读回会多 _id 等系统字段）
const asCloudDocs = questions =>
  questions.map((q, i) => ({
    _id: "cloud_doc_" + i,
    ...q,
    createTime: new Date("2026-01-01T00:00:00.000Z"),
    updateTime: new Date("2026-01-01T00:00:00.000Z")
  }));

/**
 * 构造云端数据库 mock。
 * query 对象支持 where/skip/limit/orderBy 链式调用，get/count 返回 Promise，
 * doc/add 用于 statistics 与 user_records 集合。
 */
function createMockDb({ getData = [], docGetData = null } = {}) {
  const query = {};
  ["where", "skip", "limit", "orderBy"].forEach(name => {
    query[name] = jest.fn(() => query);
  });
  query.get = jest.fn().mockResolvedValue({ data: getData });
  query.count = jest.fn().mockResolvedValue({ total: getData.length });
  const doc = {
    get: jest.fn().mockResolvedValue({ data: docGetData }),
    update: jest.fn().mockResolvedValue({}),
    remove: jest.fn().mockResolvedValue({})
  };
  query.doc = jest.fn(() => doc);
  query.add = jest.fn().mockResolvedValue({});

  const db = {
    collection: jest.fn(() => query),
    command: {
      or: jest.fn(conditions => ({ $or: conditions })),
      elemMatch: jest.fn(cond => ({ $elemMatch: cond })),
      eq: jest.fn(value => ({ $eq: value }))
    },
    RegExp: jest.fn(({ regexp, options }) => ({ regexp, options }))
  };
  return { db, query, doc };
}

function useLocalMode() {
  global.getApp = jest.fn(() => ({ globalData: { cloudReady: false } }));
  global.wx = {};
}

function useCloudMode(db) {
  global.getApp = jest.fn(() => ({ globalData: { cloudReady: true } }));
  global.wx = { cloud: { database: jest.fn(() => db) } };
}

const cloudApi = require("../utils/cloudApi.js");

beforeEach(() => {
  useLocalMode();
});

describe("本地模式：getLocalQuestions（题目/章节/题型筛选 + 分页）", () => {
  test("不带条件返回全部 97 道题（默认前 20 条），total 为 97", () => {
    const result = cloudApi.getLocalQuestions();
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data).toHaveLength(20);
    expect(result.total).toBe(97);
  });

  test("按书筛选：world-design 共 35 道", () => {
    const result = cloudApi.getLocalQuestions({ bookId: "world-design", limit: 100 });
    expect(result.total).toBe(35);
    result.data.forEach(q => expect(q.bookId).toBe("world-design"));
  });

  test("按题型筛选：chinese-craft 的 noun 题共 28 道", () => {
    const result = cloudApi.getLocalQuestions({ bookId: "chinese-craft", type: "noun" });
    expect(result.total).toBe(28);
    result.data.forEach(q => expect(q.type).toBe("noun"));
  });

  test("按章节筛选：world-design 第 4 章共 9 道", () => {
    const result = cloudApi.getLocalQuestions({ bookId: "world-design", chapter: 4 });
    expect(result.total).toBe(9);
    result.data.forEach(q => {
      expect(q.chapter).toBe(4);
      expect(q.chapterName).toBe("现代主义设计");
    });
  });

  test("题型 + 章节组合筛选", () => {
    const expected = chineseCraft.questions.filter(q => q.chapter === 2 && q.type === "noun");
    const result = cloudApi.getLocalQuestions({ bookId: "chinese-craft", type: "noun", chapter: 2 });
    expect(ids(result.data)).toEqual(ids(expected));
    expect(result.total).toBe(expected.length);
  });

  test("分页：第 1 页 20 条、第 2 页 15 条，两页不重叠且拼成完整书单", () => {
    const page1 = cloudApi.getLocalQuestions({ bookId: "world-design", skip: 0, limit: 20 });
    const page2 = cloudApi.getLocalQuestions({ bookId: "world-design", skip: 20, limit: 20 });
    expect(page1.data).toHaveLength(20);
    expect(page2.data).toHaveLength(15);
    expect(page1.total).toBe(35);
    expect(page2.total).toBe(35);
    expect(ids(page1.data).concat(ids(page2.data))).toEqual(ids(worldDesign.questions));
  });

  test("分页：skip 超过总数返回空数组但 total 正确", () => {
    const result = cloudApi.getLocalQuestions({ bookId: "design-art", skip: 100, limit: 20 });
    expect(result.data).toEqual([]);
    expect(result.total).toBe(28);
  });

  test("筛选后再分页：跨书 type=essay 共 7 道，limit 5 只取前 5 道", () => {
    const result = cloudApi.getLocalQuestions({ type: "essay", skip: 0, limit: 5 });
    expect(result.total).toBe(7);
    expect(result.data).toHaveLength(5);
    result.data.forEach(q => expect(q.type).toBe("essay"));
  });
});

// searchLocalQuestions 未导出，通过 searchQuestions 在本地模式下的降级路径测试
describe("本地模式：searchQuestions 降级搜索（关键词搜索）", () => {
  test("题干/答案/keywords 均能命中，返回结构与列表接口一致", async () => {
    const result = await cloudApi.searchQuestions("彩陶");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.total).toBe(4);
    expect(result.data).toHaveLength(4);
  });

  test("keywords 子串命中：「蛋壳陶」只命中 cc_noun_003", async () => {
    const result = await cloudApi.searchQuestions("蛋壳陶");
    expect(ids(result.data)).toEqual(["cc_noun_003"]);
  });

  test("大小写不敏感：「arts and crafts」命中 wd_noun_001", async () => {
    const result = await cloudApi.searchQuestions("ARTS AND CRAFTS");
    expect(ids(result.data)).toContain("wd_noun_001");
  });

  test("bookId / type 过滤", async () => {
    const byBook = await cloudApi.searchQuestions("包豪斯", { bookId: "design-art" });
    expect(ids(byBook.data).sort()).toEqual(["da_essay_001", "da_noun_004"]);

    const byType = await cloudApi.searchQuestions("包豪斯", { type: "essay" });
    expect(ids(byType.data).sort()).toEqual(["da_essay_001", "wd_essay_001", "wd_essay_003"]);
  });

  test("搜索分页：「设计」命中数多，skip/limit 正确切片且 total 为命中总数", async () => {
    const page1 = await cloudApi.searchQuestions("设计", { skip: 0, limit: 10 });
    const page2 = await cloudApi.searchQuestions("设计", { skip: 10, limit: 10 });
    expect(page1.data).toHaveLength(10);
    expect(page1.total).toBeGreaterThan(10);
    expect(page2.total).toBe(page1.total);
    const overlap = ids(page1.data).filter(id => ids(page2.data).includes(id));
    expect(overlap).toEqual([]);
  });

  test("与 api.js 本地搜索的一致性：云端降级搜索结果是 api 搜索结果的子集", async () => {
    // api.js 的 searchQuestions 额外搜索 relatedPeople 和 year，
    // 因此 cloudApi 本地搜索的命中一定都能在 api 搜索中命中
    const apiSearchTextOf = q =>
      `${q.question} ${q.answer} ${q.keywords.join(" ")} ${q.relatedPeople.join(" ")} ${q.year || ""}`.toLowerCase();
    for (const keyword of ["彩陶", "包豪斯", "莫里斯", "功能"]) {
      const localResult = await cloudApi.searchQuestions(keyword, { limit: 100 });
      const apiResultIds = new Set(
        allQuestions.filter(q => apiSearchTextOf(q).includes(keyword.toLowerCase())).map(q => q.id)
      );
      ids(localResult.data).forEach(id => expect(apiResultIds.has(id)).toBe(true));
    }
  });
});

// getLocalQuestionById / getLocalHighFrequencyQuestions / getLocalStatistics 均未导出，
// 通过各自导出的包装函数在本地模式下的降级路径测试
describe("本地模式：按 ID 查询 / 考频排序 / 统计 / 随机题", () => {
  test("getQuestionById 本地命中与未命中", async () => {
    const hit = await cloudApi.getQuestionById("cc_noun_003");
    expect(hit.success).toBe(true);
    expect(hit.source).toBe("local");
    expect(hit.data.id).toBe("cc_noun_003");

    const miss = await cloudApi.getQuestionById("ghost_id");
    expect(miss.success).toBe(false);
    expect(miss.data).toBeNull();
  });

  test("getHighFrequencyQuestions 本地按考频降序取前 N 条（不设 4 分门槛）", async () => {
    const result = await cloudApi.getHighFrequencyQuestions(10);
    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(10);
    expect(result.data[0].examFrequency).toBe(5);
    for (let i = 1; i < result.data.length; i++) {
      expect(result.data[i - 1].examFrequency).toBeGreaterThanOrEqual(result.data[i].examFrequency);
    }
  });

  test("limit 超过高频题数量时会包含 examFrequency=3 的题", async () => {
    const freqGE4 = allQuestions.filter(q => q.examFrequency >= 4).length;
    const result = await cloudApi.getHighFrequencyQuestions(freqGE4 + 5);
    expect(result.data).toHaveLength(freqGE4 + 5);
    expect(result.data[result.data.length - 1].examFrequency).toBe(3);
  });

  test("getStatistics 本地按书统计总数和各题型数量", async () => {
    const result = await cloudApi.getStatistics();
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data.totalQuestions).toBe(97);
    expect(result.data.bookStats).toEqual({
      "world-design": { total: 35, noun: 26, short: 6, essay: 3 },
      "chinese-craft": { total: 34, noun: 28, short: 4, essay: 2 },
      "design-art": { total: 28, noun: 22, short: 4, essay: 2 }
    });
  });

  test("getRandomQuestion 按书/题型过滤后随机取题", () => {
    for (let i = 0; i < 20; i++) {
      const result = cloudApi.getRandomQuestion({ bookId: "world-design", type: "essay" });
      expect(result.success).toBe(true);
      expect(result.data.bookId).toBe("world-design");
      expect(result.data.type).toBe("essay");
    }
  });

  test("getRandomQuestion 无匹配时返回失败", () => {
    const result = cloudApi.getRandomQuestion({ bookId: "not-a-book" });
    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
  });
});

describe("云端不可用时的降级", () => {
  test("cloudReady=false 时 getCloudQuestions 走本地数据，结构与直接调用一致", async () => {
    const viaFallback = await cloudApi.getCloudQuestions({ bookId: "world-design", skip: 0, limit: 10 });
    const direct = cloudApi.getLocalQuestions({ bookId: "world-design", skip: 0, limit: 10 });
    expect(viaFallback).toEqual(direct);
    expect(viaFallback.source).toBe("local");
  });

});

describe("云端模式：查询构造与返回结构", () => {
  test("getCloudQuestions 构造正确的 where/skip/limit/orderBy 并返回云端结构", async () => {
    const cloudDocs = asCloudDocs(chineseCraft.questions.filter(q => q.type === "noun").slice(0, 20));
    const { db, query } = createMockDb({ getData: cloudDocs });
    useCloudMode(db);

    const result = await cloudApi.getCloudQuestions({
      bookId: "chinese-craft", type: "noun", chapter: 2, skip: 20, limit: 20
    });

    expect(db.collection).toHaveBeenCalledWith("questions");
    expect(query.where).toHaveBeenCalledWith({ bookId: "chinese-craft" });
    expect(query.where).toHaveBeenCalledWith({ type: "noun" });
    expect(query.where).toHaveBeenCalledWith({ chapter: 2 });
    expect(query.skip).toHaveBeenCalledWith(20);
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(query.orderBy).toHaveBeenCalledWith("examFrequency", "desc");

    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data).toEqual(cloudDocs);
  });

  test("云端返回结构与本地返回结构字段一致（success/data/total/source）", async () => {
    const cloudDocs = asCloudDocs(worldDesign.questions.slice(0, 20));
    const { db } = createMockDb({ getData: cloudDocs });
    useCloudMode(db);

    const cloudResult = await cloudApi.getCloudQuestions({ bookId: "world-design" });
    const localResult = cloudApi.getLocalQuestions({ bookId: "world-design" });
    expect(Object.keys(cloudResult).sort()).toEqual(Object.keys(localResult).sort());

    // 云端文档剥掉系统字段后，题目字段与本地完全一致
    cloudResult.data.forEach((doc, i) => {
      const question = { ...doc };
      delete question._id;
      delete question.createTime;
      delete question.updateTime;
      expect(question).toEqual(worldDesign.questions[i]);
    });
  });

  test("云端查询异常时降级为本地数据，返回结构不变", async () => {
    const { db, query } = createMockDb();
    query.get.mockRejectedValue(new Error("network error"));
    useCloudMode(db);

    const result = await cloudApi.getCloudQuestions({ bookId: "world-design", limit: 5 });
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.data).toHaveLength(5);
    expect(result.total).toBe(35);
  });

  test("searchQuestions 云端路径使用 RegExp 模糊匹配并带过滤条件", async () => {
    const cloudDocs = asCloudDocs(chineseCraft.questions.filter(q => q.question.includes("彩陶")));
    const { db, query } = createMockDb({ getData: cloudDocs });
    useCloudMode(db);

    const result = await cloudApi.searchQuestions("彩陶", { bookId: "chinese-craft", type: "noun", skip: 0, limit: 10 });

    expect(db.RegExp).toHaveBeenCalledWith({ regexp: "彩陶", options: "i" });
    expect(db.command.or).toHaveBeenCalled();
    expect(query.where).toHaveBeenCalledWith({ bookId: "chinese-craft" });
    expect(query.where).toHaveBeenCalledWith({ type: "noun" });
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data).toEqual(cloudDocs);
  });

  test("searchQuestions 云端异常时降级为本地搜索", async () => {
    const { db, query } = createMockDb();
    query.get.mockRejectedValue(new Error("network error"));
    useCloudMode(db);

    const result = await cloudApi.searchQuestions("彩陶");
    expect(result.source).toBe("local");
    expect(result.total).toBe(4);
  });

  test("getQuestionById：云端命中返回 cloud，未命中降级到本地仍能按真实 ID 找到", async () => {
    const hitDocs = asCloudDocs([worldDesign.questions[0]]);
    const { db, query } = createMockDb({ getData: hitDocs });
    useCloudMode(db);

    const hit = await cloudApi.getQuestionById("wd_noun_001");
    expect(query.where).toHaveBeenCalledWith({ id: "wd_noun_001" });
    expect(hit.success).toBe(true);
    expect(hit.source).toBe("cloud");
    expect(hit.data.id).toBe("wd_noun_001");

    query.get.mockResolvedValue({ data: [] });
    const fallback = await cloudApi.getQuestionById("cc_noun_003");
    expect(fallback.success).toBe(true);
    expect(fallback.source).toBe("local");
    expect(fallback.data.id).toBe("cc_noun_003");
  });

  test("getHighFrequencyQuestions 云端路径按 examFrequency 降序取前 N 条", async () => {
    const cloudDocs = asCloudDocs(
      [...allQuestions].sort((a, b) => b.examFrequency - a.examFrequency).slice(0, 10)
    );
    const { db, query } = createMockDb({ getData: cloudDocs });
    useCloudMode(db);

    const result = await cloudApi.getHighFrequencyQuestions(10);
    expect(query.orderBy).toHaveBeenCalledWith("examFrequency", "desc");
    expect(query.limit).toHaveBeenCalledWith(10);
    expect(result.source).toBe("cloud");
    expect(result.data).toEqual(cloudDocs);
  });

  test("getStatistics 云端读取 statistics/global 文档，异常时降级为本地统计", async () => {
    const cloudStats = { id: "global", total: 97, books: {} };
    const { db, query } = createMockDb({ docGetData: cloudStats });
    useCloudMode(db);

    const cloudResult = await cloudApi.getStatistics();
    expect(db.collection).toHaveBeenCalledWith("statistics");
    expect(query.doc).toHaveBeenCalledWith("global");
    expect(cloudResult).toEqual({ success: true, data: cloudStats, source: "cloud" });
  });
});

describe("学习记录云端同步", () => {
  const record = {
    completedQuestions: 3,
    collectedQuestions: ["wd_noun_001", "cc_noun_001"],
    viewedQuestions: ["wd_noun_001", "wd_noun_002", "cc_noun_001"]
  };

  test("无云数据库或未登录时 syncUserRecord / getUserRecord 返回失败", async () => {
    expect(await cloudApi.syncUserRecord("", record)).toEqual({
      success: false,
      message: "云数据库不可用或未登录"
    });
    expect(await cloudApi.getUserRecord("")).toEqual({ success: false, data: null });
  });

  test("首次同步（云端无记录）走 add，已有记录走 update", async () => {
    const { db, query, doc } = createMockDb({ getData: [] });
    useCloudMode(db);

    const added = await cloudApi.syncUserRecord("openid_1", record);
    expect(added.success).toBe(true);
    expect(db.collection).toHaveBeenCalledWith("user_records");
    expect(query.add).toHaveBeenCalled();
    const addArg = query.add.mock.calls[0][0];
    expect(addArg.data.openId).toBe("openid_1");
    expect(addArg.data.collectedQuestions).toEqual(record.collectedQuestions);

    query.get.mockResolvedValue({ data: [{ _id: "rec_1", openId: "openid_1", ...record }] });
    const updated = await cloudApi.syncUserRecord("openid_1", record);
    expect(updated.success).toBe(true);
    expect(query.doc).toHaveBeenCalledWith("rec_1");
    expect(doc.update).toHaveBeenCalled();
  });

  test("getUserRecord 云端有记录返回数据，无记录返回 null", async () => {
    const existing = { _id: "rec_1", openId: "openid_1", ...record };
    const { db, query } = createMockDb({ getData: [existing] });
    useCloudMode(db);

    const found = await cloudApi.getUserRecord("openid_1");
    expect(query.where).toHaveBeenCalledWith({ openId: "openid_1" });
    expect(found).toEqual({ success: true, data: existing });

    query.get.mockResolvedValue({ data: [] });
    expect(await cloudApi.getUserRecord("openid_1")).toEqual({ success: true, data: null });
  });

  test("syncUserRecord / getUserRecord 云端异常时返回失败结构", async () => {
    const { db, query } = createMockDb();
    query.get.mockRejectedValue(new Error("network down"));
    useCloudMode(db);

    expect(await cloudApi.syncUserRecord("openid_1", record)).toEqual({
      success: false,
      message: "network down"
    });
    expect(await cloudApi.getUserRecord("openid_1")).toEqual({ success: false, data: null });
  });
});

describe("边界与异常", () => {
  test("空参数：云端模式按默认 skip=0 / limit=20 构造查询", async () => {
    const { db, query } = createMockDb({ getData: asCloudDocs(allQuestions.slice(0, 20)) });
    useCloudMode(db);

    await cloudApi.getCloudQuestions();
    expect(query.skip).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(20);
  });

  test("云端返回空数据：原样返回空数组，不误判为失败而降级", async () => {
    const { db } = createMockDb({ getData: [] });
    useCloudMode(db);

    const result = await cloudApi.getCloudQuestions({ bookId: "world-design" });
    expect(result.success).toBe(true);
    expect(result.source).toBe("cloud");
    expect(result.data).toEqual([]);
    expect(result.total).toBe(0);
  });

  test("getStatistics / getHighFrequencyQuestions 云端异常时降级本地", async () => {
    const { db, query, doc } = createMockDb();
    useCloudMode(db);

    doc.get.mockRejectedValueOnce(new Error("doc missing"));
    const stats = await cloudApi.getStatistics();
    expect(stats.source).toBe("local");
    expect(stats.data.totalQuestions).toBe(97);

    query.get.mockRejectedValueOnce(new Error("query failed"));
    const highFreq = await cloudApi.getHighFrequencyQuestions(10);
    expect(highFreq.source).toBe("local");
    expect(highFreq.data[0].examFrequency).toBe(5);
  });

  test("错误分页（本地）：负数 skip 因 slice 负索引回绕返回空页（现状固定）", () => {
    const result = cloudApi.getLocalQuestions({ skip: -5, limit: 20 });
    expect(result.data).toEqual([]);
    expect(result.total).toBe(97);
  });

  test("错误分页（本地）：limit 为 0 返回空页，limit 超大返回全部", () => {
    const zeroLimit = cloudApi.getLocalQuestions({ limit: 0 });
    expect(zeroLimit.data).toEqual([]);
    expect(zeroLimit.total).toBe(97);

    const hugeLimit = cloudApi.getLocalQuestions({ limit: 1000 });
    expect(hugeLimit.data).toHaveLength(97);
    expect(hugeLimit.total).toBe(97);
  });

  test("skip 恰好等于总数返回空页", () => {
    const result = cloudApi.getLocalQuestions({ skip: 97, limit: 20 });
    expect(result.data).toEqual([]);
    expect(result.total).toBe(97);
  });

  test("searchQuestions 空关键词：本地搜索返回全部题目（现状，UI 层已拦截空关键词）", async () => {
    const result = await cloudApi.searchQuestions("");
    expect(result.success).toBe(true);
    expect(result.source).toBe("local");
    expect(result.total).toBe(97);
    expect(result.data).toHaveLength(20);
  });

  test("getQuestionById 空 ID / undefined 返回失败结构", async () => {
    expect(await cloudApi.getQuestionById("")).toEqual({
      success: false,
      data: null,
      source: "local"
    });
    expect(await cloudApi.getQuestionById(undefined)).toEqual({
      success: false,
      data: null,
      source: "local"
    });
  });
});
