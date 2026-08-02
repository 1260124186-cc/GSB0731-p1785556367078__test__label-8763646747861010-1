// Tests for cloudfunctions/userRecord/index.js against the mocked
// wx-server-sdk. Covers record init, sync, collection add/remove (including
// duplicates), view recording (including duplicates & cross-day), paginated
// collections, missing params, and DB failures.
const cloud = require("wx-server-sdk"); // mapped to serverSdk mock
const { main } = require("../cloudfunctions/userRecord/index");

beforeEach(() => {
  cloud.__reset();
});

describe("云函数 userRecord - getRecord", () => {
  test("首次获取：无记录时创建默认记录并返回", async () => {
    const res = await main({ action: "getRecord" });
    expect(res.success).toBe(true);
    expect(res.data.openId).toBe("openid-test");
    expect(res.data.collectedQuestions).toEqual([]);
    expect(res.data.viewedQuestions).toEqual([]);
    // 已写入云库
    expect(cloud.__userRecords().length).toBe(1);
  });

  test("已有记录：直接返回不重复创建", async () => {
    cloud.__seedUserRecord({ openId: "openid-test", completedQuestions: 5, collectedQuestions: ["wd_noun_001"] });
    const res = await main({ action: "getRecord" });
    expect(res.data.completedQuestions).toBe(5);
    expect(cloud.__userRecords().length).toBe(1);
  });
});

describe("云函数 userRecord - syncRecord", () => {
  test("无记录时新增，有记录时更新", async () => {
    const first = await main({ action: "syncRecord", params: { record: { completedQuestions: 3 } } });
    expect(first.success).toBe(true);
    expect(cloud.__userRecords().length).toBe(1);
    expect(cloud.__userRecords()[0].completedQuestions).toBe(3);

    await main({ action: "syncRecord", params: { record: { completedQuestions: 9 } } });
    expect(cloud.__userRecords().length).toBe(1); // 仍是一条
    expect(cloud.__userRecords()[0].completedQuestions).toBe(9);
  });
});

describe("云函数 userRecord - addCollection / removeCollection", () => {
  test("缺少 questionId：失败提示", async () => {
    const res = await main({ action: "addCollection", params: {} });
    expect(res.success).toBe(false);
    expect(res.message).toBe("缺少题目ID");
  });

  test("首次收藏：无记录时创建并写入收藏", async () => {
    const res = await main({ action: "addCollection", params: { questionId: "wd_noun_001" } });
    expect(res.success).toBe(true);
    expect(cloud.__userRecords()[0].collectedQuestions).toEqual(["wd_noun_001"]);
  });

  test("重复收藏同一题：不产生重复数据", async () => {
    await main({ action: "addCollection", params: { questionId: "wd_noun_001" } });
    await main({ action: "addCollection", params: { questionId: "wd_noun_001" } });
    await main({ action: "addCollection", params: { questionId: "wd_noun_001" } });
    const collected = cloud.__userRecords()[0].collectedQuestions;
    expect(collected.filter(id => id === "wd_noun_001").length).toBe(1);
  });

  test("收藏多题后移除其一：只删除目标", async () => {
    await main({ action: "addCollection", params: { questionId: "wd_noun_001" } });
    await main({ action: "addCollection", params: { questionId: "cc_noun_001" } });
    await main({ action: "removeCollection", params: { questionId: "wd_noun_001" } });
    expect(cloud.__userRecords()[0].collectedQuestions).toEqual(["cc_noun_001"]);
  });

  test("移除未收藏的题目：不报错，集合不变", async () => {
    await main({ action: "addCollection", params: { questionId: "cc_noun_001" } });
    const res = await main({ action: "removeCollection", params: { questionId: "not_collected" } });
    expect(res.success).toBe(true);
    expect(cloud.__userRecords()[0].collectedQuestions).toEqual(["cc_noun_001"]);
  });
});

describe("云函数 userRecord - recordView", () => {
  test("缺少 questionId：失败提示", async () => {
    const res = await main({ action: "recordView", params: {} });
    expect(res.success).toBe(false);
    expect(res.message).toBe("缺少题目ID");
  });

  test("首次浏览：新建记录，completedQuestions=1，当日计数=1", async () => {
    await main({ action: "recordView", params: { questionId: "wd_noun_001" } });
    const rec = cloud.__userRecords()[0];
    const today = new Date().toISOString().split("T")[0];
    expect(rec.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(rec.completedQuestions).toBe(1);
    expect(rec.dailyStudy[today]).toBe(1);
    expect(rec.lastStudyDate).toBe(today);
  });

  test("重复浏览同一题：viewedQuestions 不重复、completedQuestions 不涨、当日计数不涨", async () => {
    await main({ action: "recordView", params: { questionId: "wd_noun_001" } });
    await main({ action: "recordView", params: { questionId: "wd_noun_001" } });
    const rec = cloud.__userRecords()[0];
    const today = new Date().toISOString().split("T")[0];
    expect(rec.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(rec.completedQuestions).toBe(1);
    expect(rec.dailyStudy[today]).toBe(1);
  });

  test("浏览多道不同题：completedQuestions 累加、当日计数累加", async () => {
    await main({ action: "recordView", params: { questionId: "wd_noun_001" } });
    await main({ action: "recordView", params: { questionId: "wd_noun_002" } });
    const rec = cloud.__userRecords()[0];
    const today = new Date().toISOString().split("T")[0];
    expect(rec.completedQuestions).toBe(2);
    expect(rec.dailyStudy[today]).toBe(2);
  });

  test("跨日期学习统计：不同日期分别累计，学习天数为 2", async () => {
    // 第一天：手动种一条昨天的记录
    cloud.__seedUserRecord({
      openId: "openid-test",
      viewedQuestions: ["wd_noun_001"],
      completedQuestions: 1,
      dailyStudy: { "2026-08-01": 1 },
      lastStudyDate: "2026-08-01"
    });
    // 今天浏览新题
    await main({ action: "recordView", params: { questionId: "wd_noun_002" } });
    const rec = cloud.__userRecords()[0];
    const today = new Date().toISOString().split("T")[0];
    expect(Object.keys(rec.dailyStudy).sort()).toEqual(["2026-08-01", today].sort());
    expect(rec.dailyStudy["2026-08-01"]).toBe(1);
    expect(rec.dailyStudy[today]).toBe(1);
    expect(rec.lastStudyDate).toBe(today);
  });
});

describe("云函数 userRecord - getCollections 分页", () => {
  test("无记录：返回空且 total=0", async () => {
    const res = await main({ action: "getCollections", params: {} });
    expect(res.data).toEqual([]);
    expect(res.total).toBe(0);
  });

  test("有收藏但为空数组：返回空且 total=0", async () => {
    cloud.__seedUserRecord({ openId: "openid-test", collectedQuestions: [] });
    const res = await main({ action: "getCollections", params: {} });
    expect(res.data).toEqual([]);
    expect(res.total).toBe(0);
  });

  test("返回收藏题目详情，total 为收藏总数", async () => {
    cloud.__seedUserRecord({
      openId: "openid-test",
      collectedQuestions: ["wd_noun_001", "cc_noun_001", "da_noun_001"]
    });
    const res = await main({ action: "getCollections", params: { skip: 0, limit: 20 } });
    expect(res.total).toBe(3);
    expect(res.data.length).toBe(3);
    expect(res.data.map(q => q.id).sort()).toEqual(["cc_noun_001", "da_noun_001", "wd_noun_001"]);
  });

  test("分页：limit 生效但 total 仍为收藏总数", async () => {
    cloud.__seedUserRecord({
      openId: "openid-test",
      collectedQuestions: ["wd_noun_001", "cc_noun_001", "da_noun_001"]
    });
    const res = await main({ action: "getCollections", params: { skip: 0, limit: 2 } });
    expect(res.total).toBe(3);
    expect(res.data.length).toBe(2);
  });
});

describe("云函数 userRecord - 隔离与异常", () => {
  test("按 openId 隔离：不同用户互不影响", async () => {
    await main({ action: "addCollection", params: { questionId: "wd_noun_001" } });
    cloud.__setOpenId("openid-other");
    const res = await main({ action: "getRecord" });
    expect(res.data.collectedQuestions).toEqual([]);
    expect(cloud.__userRecords().length).toBe(2);
  });

  test("未知 action：返回未知操作", async () => {
    const res = await main({ action: "whatever" });
    expect(res.success).toBe(false);
    expect(res.message).toBe("未知操作");
  });

  test("云数据库失败：被 try/catch 兜住返回 success=false", async () => {
    cloud.__failNext("get");
    const res = await main({ action: "getRecord" });
    expect(res.success).toBe(false);
    expect(res.message).toContain("云数据库连接失败");
  });

  test("recordView 写入失败（update 报错）：返回 success=false", async () => {
    cloud.__seedUserRecord({ openId: "openid-test", viewedQuestions: [], dailyStudy: {} });
    cloud.__failNext("update");
    const res = await main({ action: "recordView", params: { questionId: "wd_noun_001" } });
    expect(res.success).toBe(false);
  });
});
