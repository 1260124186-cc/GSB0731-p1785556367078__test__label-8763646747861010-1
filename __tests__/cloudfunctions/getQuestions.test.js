const {
  createMockWxServerSDK,
  callCloudFunction
} = require("../helpers/mockCloud");

const worldDesignData = require("../../data/world-design.js");
const chineseCraftData = require("../../data/chinese-craft.js");
const designArtData = require("../../data/design-art.js");

const ALL_QUESTIONS = [
  ...worldDesignData.questions,
  ...chineseCraftData.questions,
  ...designArtData.questions
];

function makeSdk() {
  return createMockWxServerSDK({
    questions: ALL_QUESTIONS
  });
}

const FUNC_PATH = "cloudfunctions/getQuestions/index.js";

describe("云函数 getQuestions", () => {
  describe("action 路由", () => {
    test("未知 action 返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "unknownAction", params: {} },
        makeSdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("未知操作");
    });

    test("缺少 action 时默认进入 switch 返回未知操作", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { params: {} },
        makeSdk()
      );
      expect(result.success).toBe(false);
    });
  });

  describe("getQuestions - 题目查询", () => {
    test("无参数时返回全部题目（默认分页20条）", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: {} },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data.length).toBeLessThanOrEqual(20);
      expect(result.total).toBe(ALL_QUESTIONS.length);
      expect(result.hasMore).toBe(true);
    });

    test("按 bookId 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { bookId: "chinese-craft", limit: 100 } },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.total).toBe(chineseCraftData.questions.length);
      result.data.forEach(q => expect(q.bookId).toBe("chinese-craft"));
    });

    test("按 type 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { type: "essay", limit: 100 } },
        makeSdk()
      );
      result.data.forEach(q => expect(q.type).toBe("essay"));
      expect(result.total).toBe(
        ALL_QUESTIONS.filter(q => q.type === "essay").length
      );
    });

    test("按 chapter 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { bookId: "world-design", chapter: 1, limit: 100 } },
        makeSdk()
      );
      result.data.forEach(q => {
        expect(q.bookId).toBe("world-design");
        expect(q.chapter).toBe(1);
      });
    });

    test("组合 bookId + type + chapter 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        {
          action: "getQuestions",
          params: { bookId: "world-design", type: "noun", chapter: 1, limit: 100 }
        },
        makeSdk()
      );
      result.data.forEach(q => {
        expect(q.bookId).toBe("world-design");
        expect(q.type).toBe("noun");
        expect(q.chapter).toBe(1);
      });
    });

    test("按 examFrequency 降序、id 升序排列", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { limit: 50 } },
        makeSdk()
      );
      for (let i = 1; i < result.data.length; i++) {
        const prev = result.data[i - 1];
        const curr = result.data[i];
        if (prev.examFrequency !== curr.examFrequency) {
          expect(prev.examFrequency).toBeGreaterThan(curr.examFrequency);
        } else {
          expect(prev.id <= curr.id).toBe(true);
        }
      }
    });

    test("不存在的 bookId 返回空数据但 total 为 0", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { bookId: "nonexistent-book" } },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.hasMore).toBe(false);
    });
  });

  describe("getQuestions - 分页", () => {
    test("skip 和 limit 正确分页", async () => {
      const sdk = makeSdk();

      const page1 = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { skip: 0, limit: 10 } },
        sdk
      );
      const page2 = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { skip: 10, limit: 10 } },
        sdk
      );

      expect(page1.result.data.length).toBe(10);
      expect(page2.result.data.length).toBe(10);

      const ids1 = page1.result.data.map(q => q.id);
      const ids2 = page2.result.data.map(q => q.id);
      ids1.forEach(id => expect(ids2).not.toContain(id));
    });

    test("最后一页 hasMore 为 false", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { skip: 90, limit: 20 } },
        makeSdk()
      );
      expect(result.hasMore).toBe(false);
    });

    test("skip 超出总数返回空数组", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { skip: 9999, limit: 20 } },
        makeSdk()
      );
      expect(result.data).toEqual([]);
      expect(result.hasMore).toBe(false);
    });

    test("limit=0 返回空数组但 total 正确", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { limit: 0 } },
        makeSdk()
      );
      expect(result.data).toEqual([]);
      expect(result.total).toBe(ALL_QUESTIONS.length);
    });
  });

  describe("searchQuestions - 搜索", () => {
    test("关键词搜索题目", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "searchQuestions", params: { keyword: "包豪斯", limit: 100 } },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data.length).toBeGreaterThan(0);
    });

    test("空关键词返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "searchQuestions", params: { keyword: "" } },
        makeSdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("关键词");
    });

    test("缺少 keyword 参数返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "searchQuestions", params: {} },
        makeSdk()
      );
      expect(result.success).toBe(false);
    });

    test("搜索支持 bookId 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "searchQuestions", params: { keyword: "设计", bookId: "design-art", limit: 100 } },
        makeSdk()
      );
      result.data.forEach(q => expect(q.bookId).toBe("design-art"));
    });

    test("搜索支持 type 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "searchQuestions", params: { keyword: "设计", type: "essay", limit: 100 } },
        makeSdk()
      );
      result.data.forEach(q => expect(q.type).toBe("essay"));
    });

    test("搜索无结果返回空数组", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "searchQuestions", params: { keyword: "不存在的关键词xyz123" } },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });
  });

  describe("getQuestionById - 按ID查询", () => {
    test("查询存在的题目", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestionById", params: { questionId: "wd_noun_001" } },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data.id).toBe("wd_noun_001");
      expect(result.data.question).toContain("工艺美术运动");
    });

    test("查询不存在的题目返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestionById", params: { questionId: "nonexistent_id" } },
        makeSdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("不存在");
    });

    test("缺少 questionId 返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestionById", params: {} },
        makeSdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("题目ID");
    });
  });

  describe("getStatistics - 统计", () => {
    test("返回三本书的题型统计", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getStatistics", params: {} },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data.total).toBe(ALL_QUESTIONS.length);
      expect(result.data.books).toHaveProperty("world-design");
      expect(result.data.books).toHaveProperty("chinese-craft");
      expect(result.data.books).toHaveProperty("design-art");

      const wd = result.data.books["world-design"];
      expect(wd.total).toBe(worldDesignData.questions.length);
      expect(wd.noun).toBe(
        worldDesignData.questions.filter(q => q.type === "noun").length
      );
      expect(wd.short + wd.noun + wd.essay).toBe(wd.total);
    });
  });

  describe("getHighFrequency - 高频题", () => {
    test("返回指定数量的高频题", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getHighFrequency", params: { limit: 5 } },
        makeSdk()
      );
      expect(result.success).toBe(true);
      expect(result.data.length).toBe(5);
      for (let i = 1; i < result.data.length; i++) {
        expect(result.data[i - 1].examFrequency).toBeGreaterThanOrEqual(
          result.data[i].examFrequency
        );
      }
    });

    test("支持按 bookId 筛选", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getHighFrequency", params: { limit: 50, bookId: "chinese-craft" } },
        makeSdk()
      );
      result.data.forEach(q => expect(q.bookId).toBe("chinese-craft"));
    });

    test("默认返回10条", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getHighFrequency", params: {} },
        makeSdk()
      );
      expect(result.data.length).toBe(10);
    });
  });

  describe("batchImport - 批量导入", () => {
    test("无效数据返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "batchImport", params: { questions: "not-an-array" } },
        makeSdk()
      );
      expect(result.success).toBe(false);
    });

    test("缺少 questions 字段返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "batchImport", params: {} },
        makeSdk()
      );
      expect(result.success).toBe(false);
    });

    test("新题目成功导入", async () => {
      const sdk = makeSdk();
      const newQuestions = [
        { id: "new_q_001", bookId: "world-design", type: "noun", question: "新题1", answer: "答案1" },
        { id: "new_q_002", bookId: "world-design", type: "short", question: "新题2", answer: "答案2" }
      ];
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "batchImport", params: { questions: newQuestions } },
        sdk
      );
      expect(result.success).toBe(true);
      expect(result.data.success).toBe(2);
      expect(result.data.failed).toBe(0);
    });

    test("已存在的题目执行更新而非重复添加", async () => {
      const sdk = makeSdk();
      const existing = ALL_QUESTIONS[0];
      const updated = { ...existing, question: "更新后的题目" };

      const before = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { limit: 100 } },
        sdk
      );
      expect(before.result.total).toBe(ALL_QUESTIONS.length);

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "batchImport", params: { questions: [updated] } },
        sdk
      );
      expect(result.success).toBe(true);
      expect(result.data.success).toBe(1);

      const after = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestionById", params: { questionId: existing.id } },
        sdk
      );
      expect(after.result.data.question).toBe("更新后的题目");

      const total = await callCloudFunction(
        FUNC_PATH,
        { action: "getStatistics", params: {} },
        sdk
      );
      expect(total.result.data.total).toBe(ALL_QUESTIONS.length);
    });
  });

  describe("异常处理", () => {
    test("数据库查询抛异常时返回失败信息", async () => {
      const sdk = makeSdk();
      sdk._db.collection = jest.fn(() => {
        throw new Error("database connection failed");
      });

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: {} },
        sdk
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("database connection failed");
    });

    test("空数据库返回空结果", async () => {
      const emptySdk = createMockWxServerSDK({ questions: [] });
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getQuestions", params: { limit: 20 } },
        emptySdk
      );
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.hasMore).toBe(false);
    });
  });
});
