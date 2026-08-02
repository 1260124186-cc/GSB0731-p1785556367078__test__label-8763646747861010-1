// Focused tests for utils/cloudApi.js cloud-failure fallback and empty-data
// handling. Complements cloudApi.test.js (which covers the happy paths).
const cloudApi = require("../utils/cloudApi");

function enableCloud() {
  getApp().globalData.cloudReady = true;
  return wx.__enableCloud();
}

describe("cloudApi - 云端失败时降级到本地", () => {
  test("getCloudQuestions：云端 get 抛错 -> 返回 source=local 且数据完整", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.getCloudQuestions({ bookId: "design-art", limit: 100 });
    expect(res.source).toBe("local");
    expect(res.success).toBe(true);
    expect(res.total).toBe(28); // 本地降级：total 为全量
    expect(res.data.every(q => q.bookId === "design-art")).toBe(true);
  });

  test("searchQuestions：云端失败 -> 本地搜索兜底", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.searchQuestions("工艺美术运动", { limit: 50 });
    expect(res.source).toBe("local");
    expect(res.data.length).toBeGreaterThan(0);
  });

  test("getQuestionById：云端失败 -> 本地命中真实题目", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.getQuestionById("cc_noun_001");
    expect(res.source).toBe("local");
    expect(res.data.id).toBe("cc_noun_001");
  });

  test("getHighFrequencyQuestions：云端失败 -> 本地降序兜底", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.getHighFrequencyQuestions(5);
    expect(res.source).toBe("local");
    expect(res.data.length).toBe(5);
  });

  test("getStatistics：云端失败 -> 本地统计兜底", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.getStatistics();
    expect(res.source).toBe("local");
    expect(res.data.totalQuestions).toBe(97);
  });
});

describe("cloudApi - 云端返回空数据", () => {
  test("云端可用但无匹配：getCloudQuestions 返回空数组", async () => {
    enableCloud();
    const res = await cloudApi.getCloudQuestions({ bookId: "not-a-book", limit: 20 });
    expect(res.source).toBe("cloud");
    expect(res.data).toEqual([]);
    expect(res.total).toBe(0);
  });

  test("云端搜索无结果：data 为空数组、success=true", async () => {
    enableCloud();
    const res = await cloudApi.searchQuestions("绝无仅有的词ZZZ", { limit: 20 });
    expect(res.source).toBe("cloud");
    expect(res.data).toEqual([]);
  });

  test("云端 getQuestionById 未命中：回落本地也未命中 -> success=false", async () => {
    enableCloud();
    const res = await cloudApi.getQuestionById("ghost_999");
    // 云端查不到会 return getLocalQuestionById，本地也无此题
    expect(res.success).toBe(false);
    expect(res.data).toBeNull();
    expect(res.source).toBe("local");
  });
});

describe("cloudApi - 用户记录（云端不可用/未登录）", () => {
  test("本地模式（无 db）：syncUserRecord 返回不可用", async () => {
    getApp().globalData.cloudReady = false; // 本地模式
    const res = await cloudApi.syncUserRecord("openid-1", { completedQuestions: 1 });
    expect(res.success).toBe(false);
    expect(res.message).toContain("云数据库不可用");
  });

  test("云端可用但 openId 为空：syncUserRecord 返回不可用", async () => {
    enableCloud();
    const res = await cloudApi.syncUserRecord("", { completedQuestions: 1 });
    expect(res.success).toBe(false);
  });

  test("云端可用但 openId 为空：getUserRecord 返回 data=null", async () => {
    enableCloud();
    const res = await cloudApi.getUserRecord("");
    expect(res.success).toBe(false);
    expect(res.data).toBeNull();
  });

  test("云端同步写入失败：捕获异常返回 success=false", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.syncUserRecord("openid-1", { completedQuestions: 1 });
    expect(res.success).toBe(false);
  });

  test("getUserRecord 云端失败：返回 data=null", async () => {
    const cloud = enableCloud();
    cloud.__failAll();
    const res = await cloudApi.getUserRecord("openid-1");
    expect(res.success).toBe(false);
    expect(res.data).toBeNull();
  });
});

describe("cloudApi - 空参数与边界", () => {
  test("getCloudQuestions 空参数：默认分页 20 条", async () => {
    const res = await cloudApi.getCloudQuestions();
    expect(res.data.length).toBe(20);
  });

  test("getRandomQuestion 空集合：success=false", () => {
    const res = cloudApi.getRandomQuestion({ bookId: "not-a-book" });
    expect(res.success).toBe(false);
    expect(res.data).toBeNull();
  });
});
