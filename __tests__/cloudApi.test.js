const cloudApi = require("../utils/cloudApi");
const facts = require("./helpers/dataFacts");

describe("cloudApi - 本地模式 getLocalQuestions 分页与筛选", () => {
  test("默认返回第一页 20 题，total 为筛选后全量 97", async () => {
    const res = await cloudApi.getCloudQuestions();
    expect(res.source).toBe("local");
    expect(res.success).toBe(true);
    expect(res.data.length).toBe(20);
    expect(res.total).toBe(facts.TOTAL);
  });

  test("分页 skip/limit 正确切片且不重叠", async () => {
    const page1 = await cloudApi.getCloudQuestions({ skip: 0, limit: 20 });
    const page2 = await cloudApi.getCloudQuestions({ skip: 20, limit: 20 });
    expect(page1.data.length).toBe(20);
    expect(page2.data.length).toBe(20);
    const ids1 = new Set(page1.data.map(q => q.id));
    expect(page2.data.some(q => ids1.has(q.id))).toBe(false);
  });

  test("最后一页返回剩余题目（97 = 20*4 + 17）", async () => {
    const last = await cloudApi.getCloudQuestions({ skip: 80, limit: 20 });
    expect(last.data.length).toBe(17);
    expect(last.total).toBe(facts.TOTAL);
  });

  test("按 bookId 过滤，total 为该书全量", async () => {
    const res = await cloudApi.getCloudQuestions({ bookId: "design-art", limit: 100 });
    expect(res.total).toBe(28);
    expect(res.data.length).toBe(28);
    expect(res.data.every(q => q.bookId === "design-art")).toBe(true);
  });

  test("按 type 过滤，noun 共 76 题", async () => {
    const res = await cloudApi.getCloudQuestions({ type: "noun", limit: 200 });
    expect(res.total).toBe(facts.TYPES.noun);
    expect(res.data.every(q => q.type === "noun")).toBe(true);
  });

  test("按 chapter 过滤（配合 bookId）", async () => {
    const res = await cloudApi.getCloudQuestions({ bookId: "world-design", chapter: 1, limit: 100 });
    expect(res.data.length).toBeGreaterThan(0);
    expect(res.data.every(q => q.chapter === 1 && q.bookId === "world-design")).toBe(true);
  });
});

describe("cloudApi - 本地搜索/高频/单题", () => {
  test("searchLocalQuestions 命中题干/答案/keywords", async () => {
    const res = await cloudApi.searchQuestions("工艺美术运动");
    expect(res.source).toBe("local");
    expect(res.data.length).toBeGreaterThan(0);
  });

  test("本地搜索不覆盖 relatedPeople（与 api.js 的已知差异）", async () => {
    // 约翰·拉斯金 仅出现在 wd_noun_001 的 relatedPeople，本地搜索应搜不到
    const res = await cloudApi.searchQuestions("约翰·拉斯金", { limit: 200 });
    expect(res.data.some(q => q.id === "wd_noun_001")).toBe(false);
  });

  test("getHighFrequencyQuestions 按考频降序返回", async () => {
    const res = await cloudApi.getHighFrequencyQuestions(10);
    expect(res.source).toBe("local");
    expect(res.data.length).toBe(10);
    for (let i = 1; i < res.data.length; i++) {
      expect(res.data[i - 1].examFrequency).toBeGreaterThanOrEqual(res.data[i].examFrequency);
    }
  });

  test("getQuestionById 命中真实题目 / 未命中 success=false", async () => {
    const hit = await cloudApi.getQuestionById("cc_noun_001");
    expect(hit.success).toBe(true);
    expect(hit.data.id).toBe("cc_noun_001");
    const miss = await cloudApi.getQuestionById("no_such_id");
    expect(miss.success).toBe(false);
    expect(miss.data).toBeNull();
  });

  test("getRandomQuestion 从筛选集合中取题", () => {
    const res = cloudApi.getRandomQuestion({ bookId: "chinese-craft", type: "noun" });
    expect(res.success).toBe(true);
    expect(res.data.bookId).toBe("chinese-craft");
    expect(res.data.type).toBe("noun");
  });
});

describe("cloudApi - 本地统计结构", () => {
  test("getStatistics（本地）返回 totalQuestions 与每本书题型分布", async () => {
    const res = await cloudApi.getStatistics();
    expect(res.source).toBe("local");
    expect(res.data.totalQuestions).toBe(facts.TOTAL);
    const wd = res.data.bookStats["world-design"];
    expect(wd.total).toBe(35);
    expect(wd.noun + wd.short + wd.essay).toBe(35);
  });
});

describe("cloudApi - 云端模式（wx.cloud 可用）", () => {
  beforeEach(() => {
    getApp().globalData.cloudReady = true;
    wx.__enableCloud();
  });

  test("getCloudQuestions 走云端：source=cloud，按考频降序", async () => {
    const res = await cloudApi.getCloudQuestions({ limit: 20 });
    expect(res.source).toBe("cloud");
    expect(res.data.length).toBe(20);
    for (let i = 1; i < res.data.length; i++) {
      expect(res.data[i - 1].examFrequency).toBeGreaterThanOrEqual(res.data[i].examFrequency);
    }
  });

  test("云端 total 为当前页 data.length（与本地 total=全量 的已知差异）", async () => {
    const res = await cloudApi.getCloudQuestions({ bookId: "design-art", limit: 20 });
    expect(res.source).toBe("cloud");
    // 云端实现用 result.data.length 作为 total，故等于本页数量而非 28
    expect(res.total).toBe(res.data.length);
    expect(res.total).toBe(20);
  });

  test("云端多条件 where（bookId + type）叠加过滤", async () => {
    const res = await cloudApi.getCloudQuestions({ bookId: "world-design", type: "noun", limit: 100 });
    expect(res.source).toBe("cloud");
    expect(res.data.every(q => q.bookId === "world-design" && q.type === "noun")).toBe(true);
  });

  test("云端搜索使用 RegExp/or/elemMatch 命中题干", async () => {
    const res = await cloudApi.searchQuestions("工艺美术运动", { limit: 50 });
    expect(res.source).toBe("cloud");
    expect(res.data.length).toBeGreaterThan(0);
  });

  test("云端 getQuestionById 命中 id 字段", async () => {
    const res = await cloudApi.getQuestionById("wd_noun_001");
    expect(res.source).toBe("cloud");
    expect(res.data.id).toBe("wd_noun_001");
  });

  test("云端 getStatistics 读取 statistics/global 文档", async () => {
    const res = await cloudApi.getStatistics();
    expect(res.source).toBe("cloud");
    expect(res.data.totalQuestions).toBe(facts.TOTAL);
  });

  test("同步用户记录：首次 add，再次 update", async () => {
    const first = await cloudApi.syncUserRecord("openid-1", { completedQuestions: 3 });
    expect(first.success).toBe(true);
    const got1 = await cloudApi.getUserRecord("openid-1");
    expect(got1.data.completedQuestions).toBe(3);

    const second = await cloudApi.syncUserRecord("openid-1", { completedQuestions: 9 });
    expect(second.success).toBe(true);
    const got2 = await cloudApi.getUserRecord("openid-1");
    expect(got2.data.completedQuestions).toBe(9);
  });
});

describe("cloudApi - 本地与云端返回结构一致性", () => {
  test("同一查询在本地/云端返回相同的 data 字段结构与 id 集合", async () => {
    const localRes = await cloudApi.getCloudQuestions({ bookId: "design-art", limit: 100 });

    getApp().globalData.cloudReady = true;
    wx.__enableCloud();
    const cloudRes = await cloudApi.getCloudQuestions({ bookId: "design-art", limit: 100 });

    expect(localRes.source).toBe("local");
    expect(cloudRes.source).toBe("cloud");

    // 云端文档多了 _id，其余核心字段应一致
    const coreFields = facts.REQUIRED_FIELDS;
    const localIds = new Set(localRes.data.map(q => q.id));
    const cloudIds = new Set(cloudRes.data.map(q => q.id));
    expect(cloudIds).toEqual(localIds);

    const sample = cloudRes.data[0];
    coreFields.forEach(f => expect(sample[f]).toBeDefined());
  });

  test("统一响应信封：success / data / source 字段齐全", async () => {
    const res = await cloudApi.getCloudQuestions();
    expect(res).toHaveProperty("success", true);
    expect(res).toHaveProperty("data");
    expect(res).toHaveProperty("source");
    expect(Array.isArray(res.data)).toBe(true);
  });
});
