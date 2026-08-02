// Tests for cloudfunctions/getQuestions/index.js against the mocked
// wx-server-sdk (see __tests__/helpers/serverSdk.js). Exercises normal paths
// plus empty params, bad pagination, missing questions, and DB failures.
const cloud = require("wx-server-sdk"); // mapped to serverSdk mock
const { main } = require("../cloudfunctions/getQuestions/index");
const facts = require("./helpers/dataFacts");

beforeEach(() => {
  cloud.__reset();
});

describe("云函数 getQuestions - action: getQuestions", () => {
  test("空参数：默认第一页 20 条，total=全量 97，hasMore=true", async () => {
    const res = await main({ action: "getQuestions" });
    expect(res.success).toBe(true);
    expect(res.data.length).toBe(20);
    expect(res.total).toBe(facts.TOTAL);
    expect(res.hasMore).toBe(true);
  });

  test("按 bookId 过滤：total 为该书全量，hasMore 正确", async () => {
    const res = await main({ action: "getQuestions", params: { bookId: "design-art", limit: 20 } });
    expect(res.total).toBe(28);
    expect(res.data.length).toBe(20);
    expect(res.hasMore).toBe(true);
    expect(res.data.every(q => q.bookId === "design-art")).toBe(true);
  });

  test("按 examFrequency 降序、id 升序排序", async () => {
    const res = await main({ action: "getQuestions", params: { bookId: "world-design", limit: 100 } });
    for (let i = 1; i < res.data.length; i++) {
      const prev = res.data[i - 1];
      const cur = res.data[i];
      expect(prev.examFrequency).toBeGreaterThanOrEqual(cur.examFrequency);
      if (prev.examFrequency === cur.examFrequency) {
        expect(prev.id <= cur.id).toBe(true);
      }
    }
  });

  test("错误分页 - skip 越界：返回空数据但 total 仍为全量，hasMore=false", async () => {
    const res = await main({ action: "getQuestions", params: { skip: 1000, limit: 20 } });
    expect(res.data).toEqual([]);
    expect(res.total).toBe(facts.TOTAL);
    expect(res.hasMore).toBe(false);
  });

  test("错误分页 - limit=0：返回空数据，hasMore 依据 total 判断", async () => {
    const res = await main({ action: "getQuestions", params: { skip: 0, limit: 0 } });
    expect(res.data).toEqual([]);
    expect(res.total).toBe(facts.TOTAL);
    expect(res.hasMore).toBe(true); // 0 < 97
  });

  test("最后一页：hasMore=false", async () => {
    const res = await main({ action: "getQuestions", params: { skip: 80, limit: 20 } });
    expect(res.data.length).toBe(17);
    expect(res.hasMore).toBe(false);
  });
});

describe("云函数 getQuestions - action: searchQuestions", () => {
  test("命中题干/关键词", async () => {
    const res = await main({ action: "searchQuestions", params: { keyword: "工艺美术运动", limit: 50 } });
    expect(res.success).toBe(true);
    expect(res.data.length).toBeGreaterThan(0);
  });

  test("云函数搜索覆盖 relatedPeople（约翰·拉斯金 命中 wd_noun_001）", async () => {
    const res = await main({ action: "searchQuestions", params: { keyword: "约翰·拉斯金", limit: 50 } });
    expect(res.data.some(q => q.id === "wd_noun_001")).toBe(true);
  });

  test("空关键词：返回失败提示", async () => {
    const res = await main({ action: "searchQuestions", params: {} });
    expect(res.success).toBe(false);
    expect(res.message).toBe("请输入搜索关键词");
  });
});

describe("云函数 getQuestions - action: getQuestionById", () => {
  test("命中真实题目", async () => {
    const res = await main({ action: "getQuestionById", params: { questionId: "cc_noun_001" } });
    expect(res.success).toBe(true);
    expect(res.data.id).toBe("cc_noun_001");
  });

  test("缺少 questionId：失败提示", async () => {
    const res = await main({ action: "getQuestionById", params: {} });
    expect(res.success).toBe(false);
    expect(res.message).toBe("缺少题目ID");
  });

  test("不存在的题目：success=false，题目不存在", async () => {
    const res = await main({ action: "getQuestionById", params: { questionId: "ghost_999" } });
    expect(res.success).toBe(false);
    expect(res.message).toBe("题目不存在");
  });
});

describe("云函数 getQuestions - action: getStatistics / getHighFrequency", () => {
  test("统计汇总总数与每本书题型数量", async () => {
    const res = await main({ action: "getStatistics" });
    expect(res.success).toBe(true);
    expect(res.data.total).toBe(facts.TOTAL);
    expect(res.data.books["world-design"].total).toBe(35);
    const wdBook = res.data.books["world-design"];
    expect(wdBook.noun + wdBook.short + wdBook.essay).toBe(35);
  });

  test("高频题按 examFrequency 降序，limit 生效", async () => {
    const res = await main({ action: "getHighFrequency", params: { limit: 10 } });
    expect(res.data.length).toBe(10);
    for (let i = 1; i < res.data.length; i++) {
      expect(res.data[i - 1].examFrequency).toBeGreaterThanOrEqual(res.data[i].examFrequency);
    }
  });
});

describe("云函数 getQuestions - action: batchImport", () => {
  test("导入新题成功，重复 id 走更新分支", async () => {
    const res = await main({
      action: "batchImport",
      params: { questions: [{ id: "wd_noun_001", question: "更新" }, { id: "new_x_001", question: "新题" }] }
    });
    expect(res.success).toBe(true);
    expect(res.data.success).toBe(2);
    expect(res.data.failed).toBe(0);
  });

  test("无效题目数据：失败提示", async () => {
    const res = await main({ action: "batchImport", params: {} });
    expect(res.success).toBe(false);
    expect(res.message).toBe("无效的题目数据");
  });
});

describe("云函数 getQuestions - 异常与未知操作", () => {
  test("未知 action：返回未知操作", async () => {
    const res = await main({ action: "noSuchAction" });
    expect(res.success).toBe(false);
    expect(res.message).toBe("未知操作");
  });

  test("云数据库查询失败：被 try/catch 兜住返回 success=false", async () => {
    cloud.__failNext("count");
    const res = await main({ action: "getQuestions" });
    expect(res.success).toBe(false);
    expect(res.message).toContain("云数据库连接失败");
  });

  test("get 失败时同样兜底为 success=false", async () => {
    cloud.__failNext("get");
    const res = await main({ action: "getQuestionById", params: { questionId: "wd_noun_001" } });
    expect(res.success).toBe(false);
  });
});
