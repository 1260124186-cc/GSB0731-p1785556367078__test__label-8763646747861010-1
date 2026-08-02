const {
  createMockWxServerSDK,
  callCloudFunction
} = require("../helpers/mockCloud");

const worldDesignData = require("../../data/world-design.js");

const FUNC_PATH = "cloudfunctions/userRecord/index.js";
const QUESTIONS_DATA = worldDesignData.questions.slice(0, 10);

function makeSdkWithRecord(record) {
  const records = record ? [{ _id: "user_rec_001", ...record }] : [];
  return createMockWxServerSDK({
    user_records: records,
    questions: QUESTIONS_DATA
  });
}

function makeEmptySdk() {
  return createMockWxServerSDK({
    user_records: [],
    questions: QUESTIONS_DATA
  });
}

describe("云函数 userRecord", () => {
  describe("action 路由", () => {
    test("未知 action 返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "unknown", params: {} },
        makeEmptySdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("未知操作");
    });
  });

  describe("getRecord - 获取用户记录", () => {
    test("新用户自动创建默认记录", async () => {
      const sdk = makeEmptySdk();
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getRecord", params: {} },
        sdk
      );

      expect(result.success).toBe(true);
      expect(result.data.openId).toBe("test_openid_001");
      expect(result.data.completedQuestions).toBe(0);
      expect(result.data.collectedQuestions).toEqual([]);
      expect(result.data.viewedQuestions).toEqual([]);
      expect(result.data.dailyStudy).toEqual({});
      expect(sdk._collections.user_records.length).toBe(1);
    });

    test("已有记录直接返回", async () => {
      const existingRecord = {
        openId: "test_openid_001",
        completedQuestions: 5,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001", "wd_noun_002"],
        dailyStudy: { "2024-01-01": 5 },
        lastStudyDate: "2024-01-01"
      };
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getRecord", params: {} },
        makeSdkWithRecord(existingRecord)
      );

      expect(result.success).toBe(true);
      expect(result.data.completedQuestions).toBe(5);
      expect(result.data.collectedQuestions).toEqual(["wd_noun_001"]);
    });
  });

  describe("syncRecord - 同步用户记录", () => {
    test("新用户同步记录时创建", async () => {
      const sdk = makeEmptySdk();
      const record = {
        completedQuestions: 10,
        collectedQuestions: ["wd_noun_001", "wd_noun_002"],
        viewedQuestions: ["wd_noun_001", "wd_noun_002"],
        dailyStudy: { "2024-01-01": 10 },
        lastStudyDate: "2024-01-01"
      };

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "syncRecord", params: { record } },
        sdk
      );

      expect(result.success).toBe(true);
      expect(sdk._collections.user_records.length).toBe(1);
      expect(sdk._collections.user_records[0].completedQuestions).toBe(10);
    });

    test("已有记录同步时更新", async () => {
      const existingRecord = {
        openId: "test_openid_001",
        completedQuestions: 3,
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: ["wd_noun_001"],
        dailyStudy: {},
        lastStudyDate: ""
      };
      const sdk = makeSdkWithRecord(existingRecord);

      const newRecord = {
        completedQuestions: 8,
        collectedQuestions: ["wd_noun_001", "wd_noun_003"],
        viewedQuestions: ["wd_noun_001", "wd_noun_003"],
        dailyStudy: { "2024-01-02": 8 },
        lastStudyDate: "2024-01-02"
      };

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "syncRecord", params: { record: newRecord } },
        sdk
      );

      expect(result.success).toBe(true);
      const stored = sdk._collections.user_records[0];
      expect(stored.completedQuestions).toBe(8);
      expect(stored.collectedQuestions).toEqual(["wd_noun_001", "wd_noun_003"]);
    });
  });

  describe("addCollection - 添加收藏", () => {
    test("缺少 questionId 返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "addCollection", params: {} },
        makeEmptySdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("题目ID");
    });

    test("新用户收藏题目自动创建记录", async () => {
      const sdk = makeEmptySdk();
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "addCollection", params: { questionId: "wd_noun_001" } },
        sdk
      );

      expect(result.success).toBe(true);
      expect(sdk._collections.user_records[0].collectedQuestions).toContain(
        "wd_noun_001"
      );
    });

    test("已有用户收藏题目追加到列表", async () => {
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: [],
        dailyStudy: {}
      });

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "addCollection", params: { questionId: "wd_noun_002" } },
        sdk
      );

      expect(result.success).toBe(true);
      const stored = sdk._collections.user_records[0];
      expect(stored.collectedQuestions).toContain("wd_noun_001");
      expect(stored.collectedQuestions).toContain("wd_noun_002");
    });

    test("重复收藏同一题目不会产生重复数据", async () => {
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: [],
        dailyStudy: {}
      });

      await callCloudFunction(
        FUNC_PATH,
        { action: "addCollection", params: { questionId: "wd_noun_001" } },
        sdk
      );
      await callCloudFunction(
        FUNC_PATH,
        { action: "addCollection", params: { questionId: "wd_noun_001" } },
        sdk
      );

      const stored = sdk._collections.user_records[0];
      expect(stored.collectedQuestions.filter(id => id === "wd_noun_001")).toHaveLength(1);
    });
  });

  describe("removeCollection - 取消收藏", () => {
    test("缺少 questionId 返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "removeCollection", params: {} },
        makeEmptySdk()
      );
      expect(result.success).toBe(false);
    });

    test("取消已收藏的题目", async () => {
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: ["wd_noun_001", "wd_noun_002"],
        viewedQuestions: [],
        dailyStudy: {}
      });

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "removeCollection", params: { questionId: "wd_noun_001" } },
        sdk
      );

      expect(result.success).toBe(true);
      const stored = sdk._collections.user_records[0];
      expect(stored.collectedQuestions).not.toContain("wd_noun_001");
      expect(stored.collectedQuestions).toContain("wd_noun_002");
    });

    test("取消未收藏的题目不报错", async () => {
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: ["wd_noun_001"],
        viewedQuestions: [],
        dailyStudy: {}
      });

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "removeCollection", params: { questionId: "wd_noun_999" } },
        sdk
      );

      expect(result.success).toBe(true);
    });
  });

  describe("recordView - 记录浏览", () => {
    test("缺少 questionId 返回失败", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: {} },
        makeEmptySdk()
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("题目ID");
    });

    test("新用户浏览题目自动创建记录", async () => {
      const sdk = makeEmptySdk();
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: { questionId: "wd_noun_001" } },
        sdk
      );

      expect(result.success).toBe(true);
      const stored = sdk._collections.user_records[0];
      expect(stored.viewedQuestions).toContain("wd_noun_001");
      expect(stored.completedQuestions).toBe(1);
      expect(stored.lastStudyDate).toBeTruthy();
    });

    test("重复浏览同一题目不重复累计", async () => {
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: [],
        viewedQuestions: ["wd_noun_001"],
        completedQuestions: 1,
        dailyStudy: { "2024-01-01": 1 },
        lastStudyDate: "2024-01-01"
      });

      await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: { questionId: "wd_noun_001" } },
        sdk
      );
      await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: { questionId: "wd_noun_001" } },
        sdk
      );

      const stored = sdk._collections.user_records[0];
      expect(stored.viewedQuestions.filter(id => id === "wd_noun_001")).toHaveLength(1);
      expect(stored.completedQuestions).toBe(1);
    });

    test("浏览不同题目累计完成数和每日学习", async () => {
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: [],
        viewedQuestions: ["wd_noun_001"],
        completedQuestions: 1,
        dailyStudy: {},
        lastStudyDate: ""
      });

      await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: { questionId: "wd_noun_002" } },
        sdk
      );
      await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: { questionId: "wd_noun_003" } },
        sdk
      );

      const stored = sdk._collections.user_records[0];
      expect(stored.viewedQuestions).toHaveLength(3);
      expect(stored.completedQuestions).toBe(3);
    });

    test("跨日期学习统计正确累加", async () => {
      const today = new Date().toISOString().split("T")[0];
      const sdk = makeSdkWithRecord({
        openId: "test_openid_001",
        collectedQuestions: [],
        viewedQuestions: ["wd_noun_001", "wd_noun_002"],
        completedQuestions: 2,
        dailyStudy: { "2024-01-01": 5, "2024-01-02": 3 },
        lastStudyDate: "2024-01-02"
      });

      await callCloudFunction(
        FUNC_PATH,
        { action: "recordView", params: { questionId: "wd_noun_003" } },
        sdk
      );

      const stored = sdk._collections.user_records[0];
      expect(stored.dailyStudy["2024-01-01"]).toBe(5);
      expect(stored.dailyStudy["2024-01-02"]).toBe(3);
      expect(stored.dailyStudy[today]).toBe(1);
      expect(stored.lastStudyDate).toBe(today);
    });
  });

  describe("getCollections - 获取收藏题目", () => {
    test("无用户记录返回空", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getCollections", params: {} },
        makeEmptySdk()
      );
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });

    test("收藏为空返回空", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getCollections", params: {} },
        makeSdkWithRecord({
          openId: "test_openid_001",
          collectedQuestions: [],
          viewedQuestions: [],
          dailyStudy: {}
        })
      );
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });

    test("返回收藏的题目详情", async () => {
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getCollections", params: {} },
        makeSdkWithRecord({
          openId: "test_openid_001",
          collectedQuestions: ["wd_noun_001", "wd_noun_002"],
          viewedQuestions: [],
          dailyStudy: {}
        })
      );
      expect(result.success).toBe(true);
      expect(result.total).toBe(2);
      expect(result.data.length).toBe(2);
    });

    test("分页参数正常工作", async () => {
      const collectedIds = QUESTIONS_DATA.map(q => q.id);
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getCollections", params: { skip: 0, limit: 3 } },
        makeSdkWithRecord({
          openId: "test_openid_001",
          collectedQuestions: collectedIds,
          viewedQuestions: [],
          dailyStudy: {}
        })
      );
      expect(result.data.length).toBeLessThanOrEqual(3);
      expect(result.total).toBe(collectedIds.length);
    });
  });

  describe("异常处理", () => {
    test("数据库异常时返回失败信息", async () => {
      const sdk = makeEmptySdk();
      sdk._db.collection = jest.fn(() => {
        throw new Error("db connection lost");
      });

      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getRecord", params: {} },
        sdk
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("db connection lost");
    });

    test("空数据库中新用户正常创建记录", async () => {
      const sdk = createMockWxServerSDK({});
      const { result } = await callCloudFunction(
        FUNC_PATH,
        { action: "getRecord", params: {} },
        sdk
      );
      expect(result.success).toBe(true);
      expect(result.data.collectedQuestions).toEqual([]);
    });
  });
});
