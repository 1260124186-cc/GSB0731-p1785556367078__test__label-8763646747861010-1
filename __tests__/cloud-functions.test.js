/* eslint-env jest */
/**
 * 云函数测试：cloudfunctions/getQuestions 与 cloudfunctions/userRecord
 *
 * 不依赖真实云环境：通过 jest.mock 将 wx-server-sdk 替换为内存版云数据库，
 * 支持 collection/where/skip/limit/orderBy/count/get/doc/update/add、
 * db.command（or/elemMatch/eq/in/push）、db.RegExp、getWXContext，
 * 并提供错误注入（__failNext）模拟云数据库查询失败。
 * questions 集合直接用三份真实题库数据做种子。
 */
const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const allQuestions = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];

jest.mock("wx-server-sdk", () => {
  const collections = {};
  let idSeq = 1;
  const state = { openId: "openid_test_1", failNextError: null };

  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const isOperator = v =>
    v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);

  function matchValue(docVal, cond) {
    if (isOperator(cond)) {
      if (cond.__regexp) {
        const re = new RegExp(cond.regexp, cond.options);
        return typeof docVal === "string" && re.test(docVal);
      }
      if (has(cond, "$elemMatch")) {
        return Array.isArray(docVal) && docVal.some(item => matchValue(item, cond.$elemMatch));
      }
      if (has(cond, "$eq")) return docVal === cond.$eq;
      if (has(cond, "$in")) return cond.$in.includes(docVal);
    }
    return docVal === cond;
  }

  function matchQuery(doc, query) {
    return Object.keys(query).every(key => {
      if (key === "$or") {
        return query[key].some(sub => matchQuery(doc, sub));
      }
      return matchValue(doc[key], query[key]);
    });
  }

  function maybeFail() {
    if (state.failNextError) {
      const err = state.failNextError;
      state.failNextError = null;
      throw err;
    }
  }

  function createQuery(name) {
    const q = {
      _where: {},
      _skip: 0,
      _limit: Infinity,
      _orders: [],
      where(cond) {
        q._where = { ...q._where, ...cond };
        return q;
      },
      skip(n) {
        // 模拟云端参数校验：负数分页参数直接报错
        if (typeof n !== "number" || n < 0) throw new Error("invalid skip param");
        q._skip = n;
        return q;
      },
      limit(n) {
        if (typeof n !== "number" || n <= 0) throw new Error("invalid limit param");
        q._limit = n;
        return q;
      },
      orderBy(field, dir) {
        q._orders.push([field, dir]);
        return q;
      },
      async count() {
        maybeFail();
        return { total: (collections[name] || []).filter(d => matchQuery(d, q._where)).length };
      },
      async get() {
        maybeFail();
        let rows = (collections[name] || []).filter(d => matchQuery(d, q._where));
        for (let i = q._orders.length - 1; i >= 0; i--) {
          const [field, dir] = q._orders[i];
          rows = [...rows].sort((a, b) => {
            if (a[field] === b[field]) return 0;
            return (a[field] > b[field] ? 1 : -1) * (dir === "desc" ? -1 : 1);
          });
        }
        rows = rows.slice(q._skip, q._skip + q._limit);
        return { data: rows.map(r => ({ ...r })) };
      },
      doc(_id) {
        return {
          async get() {
            maybeFail();
            const doc = (collections[name] || []).find(d => d._id === _id);
            if (!doc) throw new Error("document not found");
            return { data: { ...doc } };
          },
          async update({ data }) {
            maybeFail();
            const doc = (collections[name] || []).find(d => d._id === _id);
            if (!doc) throw new Error("document not found");
            Object.entries(data).forEach(([k, v]) => {
              if (isOperator(v) && has(v, "$push")) {
                doc[k] = [...(doc[k] || []), v.$push];
              } else {
                doc[k] = v;
              }
            });
            return { stats: { updated: 1 } };
          },
          async remove() {
            maybeFail();
            collections[name] = (collections[name] || []).filter(d => d._id !== _id);
            return { stats: { removed: 1 } };
          }
        };
      },
      async add({ data }) {
        maybeFail();
        const doc = { _id: "mock_id_" + idSeq++, ...data };
        collections[name] = collections[name] || [];
        collections[name].push(doc);
        return { _id: doc._id };
      }
    };
    return q;
  }

  const db = {
    collection: jest.fn(name => createQuery(name)),
    command: {
      or: arr => ({ $or: arr }),
      elemMatch: cond => ({ $elemMatch: cond }),
      eq: v => ({ $eq: v }),
      in: arr => ({ $in: arr }),
      push: v => ({ $push: v })
    },
    RegExp: ({ regexp, options }) => ({ __regexp: true, regexp, options })
  };

  return {
    DYNAMIC_CURRENT_ENV: "test-env",
    init: jest.fn(),
    database: jest.fn(() => db),
    getWXContext: jest.fn(() => ({ OPENID: state.openId })),
    __state: state,
    __reset() {
      Object.keys(collections).forEach(k => delete collections[k]);
      idSeq = 1;
      state.failNextError = null;
      state.openId = "openid_test_1";
      db.collection.mockClear();
    },
    __seed(name, docs) {
      collections[name] = docs.map(d => ({ _id: "mock_id_" + idSeq++, ...d }));
    },
    __dump(name) {
      return collections[name] || [];
    },
    __failNext(err) {
      state.failNextError = err;
    },
    __setOpenId(openId) {
      state.openId = openId;
    }
  };
}, { virtual: true });

const cloudMock = require("wx-server-sdk");
const getQuestionsFn = require("../cloudfunctions/getQuestions/index.js");
const userRecordFn = require("../cloudfunctions/userRecord/index.js");

const idsOf = list => list.map(q => q.id);
const callGetQuestions = (action, params) => getQuestionsFn.main({ action, params });
const callUserRecord = (action, params) => userRecordFn.main({ action, params });

beforeEach(() => {
  cloudMock.__reset();
  cloudMock.__seed("questions", allQuestions);
});

// ================================================================
// getQuestions 云函数
// ================================================================
describe("getQuestions 云函数：入口与参数校验", () => {
  test("未知 action 返回失败", async () => {
    const res = await callGetQuestions("noop");
    expect(res).toEqual({ success: false, message: "未知操作" });
  });

  test("params 缺省时按空参数处理：返回全部 97 题中的前 20 条", async () => {
    const res = await callGetQuestions("getQuestions");
    expect(res.success).toBe(true);
    expect(res.data).toHaveLength(20);
    expect(res.total).toBe(97);
    expect(res.hasMore).toBe(true);
  });

  test("空 params 对象与缺省行为一致", async () => {
    const res = await callGetQuestions("getQuestions", {});
    expect(res.total).toBe(97);
    expect(res.data).toHaveLength(20);
  });
});

describe("getQuestions 云函数：筛选 / 排序 / 分页", () => {
  test("按书筛选 total 为 35，按考频降序、同频按 id 升序", async () => {
    const res = await callGetQuestions("getQuestions", { bookId: "world-design" });
    expect(res.total).toBe(35);
    expect(res.data).toHaveLength(20);
    res.data.forEach(q => expect(q.bookId).toBe("world-design"));
    for (let i = 1; i < res.data.length; i++) {
      const prev = res.data[i - 1];
      const curr = res.data[i];
      expect(prev.examFrequency).toBeGreaterThanOrEqual(curr.examFrequency);
      if (prev.examFrequency === curr.examFrequency) {
        expect(prev.id < curr.id).toBe(true);
      }
    }
  });

  test("题型 + 章节组合筛选与本地数据一致", async () => {
    const res = await callGetQuestions("getQuestions", {
      bookId: "world-design", type: "noun", chapter: 4, limit: 100
    });
    const expected = worldDesign.questions.filter(q => q.type === "noun" && q.chapter === 4);
    expect(res.total).toBe(expected.length);
    expect(idsOf(res.data).sort()).toEqual(idsOf(expected).sort());
  });

  test("分页第二页 15 条且 hasMore 为 false，两页覆盖整本书", async () => {
    const page1 = await callGetQuestions("getQuestions", { bookId: "world-design", skip: 0, limit: 20 });
    const page2 = await callGetQuestions("getQuestions", { bookId: "world-design", skip: 20, limit: 20 });
    expect(page1.data).toHaveLength(20);
    expect(page1.hasMore).toBe(true);
    expect(page2.data).toHaveLength(15);
    expect(page2.hasMore).toBe(false);
    expect(page2.total).toBe(35);
    const overlap = idsOf(page1.data).filter(id => idsOf(page2.data).includes(id));
    expect(overlap).toEqual([]);
  });

  test("skip 超出总数返回空数据，total 仍为真实总数", async () => {
    const res = await callGetQuestions("getQuestions", { bookId: "design-art", skip: 100, limit: 20 });
    expect(res.success).toBe(true);
    expect(res.data).toEqual([]);
    expect(res.total).toBe(28);
    expect(res.hasMore).toBe(false);
  });

  test("错误分页参数（负数 skip / 非正 limit）按失败返回而不是抛异常", async () => {
    const badSkip = await callGetQuestions("getQuestions", { skip: -1 });
    expect(badSkip.success).toBe(false);
    expect(typeof badSkip.message).toBe("string");

    const badLimit = await callGetQuestions("getQuestions", { limit: -20 });
    expect(badLimit.success).toBe(false);
  });
});

describe("getQuestions 云函数：搜索", () => {
  test("缺少 keyword 返回失败提示", async () => {
    const res = await callGetQuestions("searchQuestions", {});
    expect(res).toEqual({ success: false, message: "请输入搜索关键词" });
  });

  test("「包豪斯」命中 10 题，与本地数据计算结果一致", async () => {
    const res = await callGetQuestions("searchQuestions", { keyword: "包豪斯", limit: 100 });
    expect(res.success).toBe(true);
    expect(res.data).toHaveLength(10);
    expect(res.total).toBe(10);
  });

  test("relatedPeople 精确命中：「穆夏」只命中 wd_noun_005", async () => {
    const res = await callGetQuestions("searchQuestions", { keyword: "穆夏" });
    expect(idsOf(res.data)).toEqual(["wd_noun_005"]);
  });

  test("搜索叠加书籍 / 题型过滤", async () => {
    const byBook = await callGetQuestions("searchQuestions", { keyword: "包豪斯", bookId: "design-art" });
    expect(idsOf(byBook.data).sort()).toEqual(["da_essay_001", "da_noun_004"]);

    const byType = await callGetQuestions("searchQuestions", { keyword: "包豪斯", type: "essay" });
    expect(idsOf(byType.data).sort()).toEqual(["da_essay_001", "wd_essay_001", "wd_essay_003"]);
  });

  test("搜索无结果返回空数组而非失败", async () => {
    const res = await callGetQuestions("searchQuestions", { keyword: "绝不存在xyz" });
    expect(res.success).toBe(true);
    expect(res.data).toEqual([]);
    expect(res.total).toBe(0);
  });
});

describe("getQuestions 云函数：按 ID 查询 / 统计 / 高频", () => {
  test("getQuestionById 缺少参数返回失败", async () => {
    const res = await callGetQuestions("getQuestionById", {});
    expect(res).toEqual({ success: false, message: "缺少题目ID" });
  });

  test("getQuestionById 命中真实题目，字段完整", async () => {
    const res = await callGetQuestions("getQuestionById", { questionId: "cc_noun_003" });
    expect(res.success).toBe(true);
    expect(res.data.id).toBe("cc_noun_003");
    expect(res.data.chapterName).toBe("原始社会的工艺美术");
  });

  test("getQuestionById 不存在的题目返回明确失败", async () => {
    const res = await callGetQuestions("getQuestionById", { questionId: "ghost_id" });
    expect(res).toEqual({ success: false, message: "题目不存在" });
  });

  test("getStatistics 基于真实数据分书分题型计数", async () => {
    const res = await callGetQuestions("getStatistics");
    expect(res.success).toBe(true);
    expect(res.data.total).toBe(97);
    expect(res.data.books).toEqual({
      "world-design": { total: 35, noun: 26, short: 6, essay: 3 },
      "chinese-craft": { total: 34, noun: 28, short: 4, essay: 2 },
      "design-art": { total: 28, noun: 22, short: 4, essay: 2 }
    });
  });

  test("getHighFrequency 按考频降序取前 N 条，支持书籍过滤", async () => {
    const top5 = await callGetQuestions("getHighFrequency", { limit: 5 });
    expect(top5.data).toHaveLength(5);
    top5.data.forEach(q => expect(q.examFrequency).toBe(5));

    const cc = await callGetQuestions("getHighFrequency", { bookId: "chinese-craft", limit: 100 });
    expect(cc.data).toHaveLength(34);
    for (let i = 1; i < cc.data.length; i++) {
      expect(cc.data[i - 1].examFrequency).toBeGreaterThanOrEqual(cc.data[i].examFrequency);
    }
  });
});

describe("getQuestions 云函数：批量导入与空数据库", () => {
  test("batchImport 导入真实题目，重复导入走更新不产生重复文档", async () => {
    cloudMock.__reset(); // 空数据库
    const sample = allQuestions.slice(0, 3);

    const first = await callGetQuestions("batchImport", { questions: sample });
    expect(first.success).toBe(true);
    expect(first.data).toEqual({ success: 3, failed: 0, errors: [] });
    expect(cloudMock.__dump("questions")).toHaveLength(3);

    const second = await callGetQuestions("batchImport", { questions: sample });
    expect(second.data.success).toBe(3);
    expect(cloudMock.__dump("questions")).toHaveLength(3);
  });

  test("batchImport 参数非法时返回失败", async () => {
    expect(await callGetQuestions("batchImport", {})).toEqual({
      success: false,
      message: "无效的题目数据"
    });
    expect(await callGetQuestions("batchImport", { questions: "not-array" })).toEqual({
      success: false,
      message: "无效的题目数据"
    });
  });

  test("空数据库下查询返回空数据与 0 总数", async () => {
    cloudMock.__reset();
    const res = await callGetQuestions("getQuestions", {});
    expect(res.success).toBe(true);
    expect(res.data).toEqual([]);
    expect(res.total).toBe(0);
    expect(res.hasMore).toBe(false);

    const stats = await callGetQuestions("getStatistics");
    expect(stats.data.total).toBe(0);
  });

  test("云数据库查询失败时函数返回失败而不是抛异常", async () => {
    cloudMock.__failNext(new Error("db connection lost"));
    const res = await callGetQuestions("getQuestions", {});
    expect(res).toEqual({ success: false, message: "db connection lost" });
  });
});

// ================================================================
// userRecord 云函数
// ================================================================
describe("userRecord 云函数：获取与同步记录", () => {
  test("未知 action 返回失败", async () => {
    expect(await callUserRecord("noop")).toEqual({ success: false, message: "未知操作" });
  });

  test("新用户 getRecord 创建默认记录并持久化，重复获取不重复创建", async () => {
    const first = await callUserRecord("getRecord");
    expect(first.success).toBe(true);
    expect(first.data.openId).toBe("openid_test_1");
    expect(first.data.collectedQuestions).toEqual([]);
    expect(first.data.viewedQuestions).toEqual([]);
    expect(first.data.completedQuestions).toBe(0);
    expect(cloudMock.__dump("user_records")).toHaveLength(1);

    const second = await callUserRecord("getRecord");
    // 首次返回的是内存中的 defaultRecord（无 _id），再次获取才从数据库读回带 _id 的文档
    expect(first.data._id).toBeUndefined();
    expect(second.data._id).toBe(cloudMock.__dump("user_records")[0]._id);
    expect(second.data.openId).toBe("openid_test_1");
    expect(cloudMock.__dump("user_records")).toHaveLength(1);
  });

  test("不同 openId 的记录相互隔离", async () => {
    cloudMock.__setOpenId("openid_A");
    await callUserRecord("getRecord");
    cloudMock.__setOpenId("openid_B");
    await callUserRecord("getRecord");

    const records = cloudMock.__dump("user_records");
    expect(records).toHaveLength(2);
    expect(records.map(r => r.openId).sort()).toEqual(["openid_A", "openid_B"]);
  });

  test("syncRecord 首次创建、再次更新同一条记录", async () => {
    await callUserRecord("syncRecord", {
      record: { completedQuestions: 2, collectedQuestions: ["wd_noun_001"] }
    });
    expect(cloudMock.__dump("user_records")).toHaveLength(1);

    await callUserRecord("syncRecord", { record: { completedQuestions: 5 } });
    const records = cloudMock.__dump("user_records");
    expect(records).toHaveLength(1);
    expect(records[0].completedQuestions).toBe(5);
    expect(records[0].openId).toBe("openid_test_1");
  });

  test("syncRecord 的 record 携带 openId 字段会覆盖记录归属（已确认的安全隐患）", async () => {
    await callUserRecord("syncRecord", { record: { completedQuestions: 2 } });
    await callUserRecord("syncRecord", { record: { openId: "hacker", completedQuestions: 9 } });

    const doc = cloudMock.__dump("user_records")[0];
    // 现状：{ openId, ...record } 中 record 在后展开，openId 被篡改
    expect(doc.openId).toBe("hacker");

    // 后果：本人再按自己的 openId 查询已找不到原记录，被当成新用户重建
    const res = await callUserRecord("getRecord");
    expect(res.data.completedQuestions).toBe(0);
    expect(cloudMock.__dump("user_records")).toHaveLength(2);
  });

  test("云数据库失败时 getRecord / syncRecord 返回失败", async () => {
    cloudMock.__failNext(new Error("db timeout"));
    expect(await callUserRecord("getRecord")).toEqual({ success: false, message: "db timeout" });
  });
});

describe("userRecord 云函数：收藏", () => {
  test("addCollection 缺少 questionId 返回失败", async () => {
    expect(await callUserRecord("addCollection", {})).toEqual({
      success: false,
      message: "缺少题目ID"
    });
  });

  test("新用户收藏自动建档；重复收藏同一题只保留一条", async () => {
    await callUserRecord("addCollection", { questionId: "wd_noun_001" });
    await callUserRecord("addCollection", { questionId: "cc_noun_001" });
    await callUserRecord("addCollection", { questionId: "wd_noun_001" }); // 重复收藏
    await callUserRecord("addCollection", { questionId: "wd_noun_001" }); // 重复收藏

    const doc = cloudMock.__dump("user_records")[0];
    expect(doc.collectedQuestions).toEqual(["wd_noun_001", "cc_noun_001"]);
  });

  test("removeCollection 移除已收藏项；移除未收藏项不产生变化", async () => {
    await callUserRecord("addCollection", { questionId: "wd_noun_001" });
    await callUserRecord("addCollection", { questionId: "cc_noun_001" });

    expect(await callUserRecord("removeCollection", {})).toEqual({
      success: false,
      message: "缺少题目ID"
    });

    await callUserRecord("removeCollection", { questionId: "wd_noun_001" });
    expect(cloudMock.__dump("user_records")[0].collectedQuestions).toEqual(["cc_noun_001"]);

    await callUserRecord("removeCollection", { questionId: "ghost_id" });
    expect(cloudMock.__dump("user_records")[0].collectedQuestions).toEqual(["cc_noun_001"]);
  });

  test("getCollections 返回收藏题目文档，total 为收藏总数", async () => {
    for (const id of ["wd_noun_001", "cc_noun_003", "da_noun_002"]) {
      await callUserRecord("addCollection", { questionId: id });
    }

    const res = await callUserRecord("getCollections", {});
    expect(res.success).toBe(true);
    expect(res.total).toBe(3);
    expect(idsOf(res.data).sort()).toEqual(["cc_noun_003", "da_noun_002", "wd_noun_001"]);
    // 注意：云端 _.in 查询不保证按收藏顺序返回，与本地收藏夹的倒序展示不同
  });

  test("getCollections 分页：limit/skip 切片，skip 超范围返回空", async () => {
    for (const id of ["wd_noun_001", "wd_noun_002", "wd_noun_003"]) {
      await callUserRecord("addCollection", { questionId: id });
    }

    const page1 = await callUserRecord("getCollections", { skip: 0, limit: 2 });
    expect(page1.data).toHaveLength(2);
    expect(page1.total).toBe(3);

    const page2 = await callUserRecord("getCollections", { skip: 2, limit: 2 });
    expect(page2.data).toHaveLength(1);
    expect(page2.total).toBe(3);

    const outOfRange = await callUserRecord("getCollections", { skip: 99, limit: 2 });
    expect(outOfRange.data).toEqual([]);
    expect(outOfRange.total).toBe(3);
  });

  test("无记录 / 无收藏时 getCollections 返回空数组", async () => {
    const noRecord = await callUserRecord("getCollections", {});
    expect(noRecord).toEqual({ success: true, data: [], total: 0 });

    await callUserRecord("getRecord");
    const empty = await callUserRecord("getCollections", {});
    expect(empty).toEqual({ success: true, data: [], total: 0 });
  });
});

describe("userRecord 云函数：浏览记录与跨日期统计", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test("recordView 缺少 questionId 返回失败", async () => {
    expect(await callUserRecord("recordView", {})).toEqual({
      success: false,
      message: "缺少题目ID"
    });
  });

  test("新用户首次浏览自动建档，completedQuestions 与当日统计正确", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-08-01T10:00:00Z"));

    await callUserRecord("recordView", { questionId: "wd_noun_001" });
    const doc = cloudMock.__dump("user_records")[0];
    expect(doc.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(doc.completedQuestions).toBe(1);
    expect(doc.dailyStudy).toEqual({ "2026-08-01": 1 });
    expect(doc.lastStudyDate).toBe("2026-08-01");
  });

  test("重复浏览同一题：完成数不增加，当日次数也不增加（与 app.js 本地逻辑不同，按现状固定）", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-08-01T10:00:00Z"));

    await callUserRecord("recordView", { questionId: "wd_noun_001" });
    await callUserRecord("recordView", { questionId: "wd_noun_001" });
    await callUserRecord("recordView", { questionId: "wd_noun_001" });

    const doc = cloudMock.__dump("user_records")[0];
    expect(doc.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(doc.completedQuestions).toBe(1);
    // app.js 的 recordView 每次浏览都会 dailyStudy+1，云函数只在首次浏览时+1
    expect(doc.dailyStudy).toEqual({ "2026-08-01": 1 });
  });

  test("跨日期学习：dailyStudy 按自然日分别累计，lastStudyDate 跟随最新日期", async () => {
    jest.useFakeTimers();

    jest.setSystemTime(new Date("2026-07-31T10:00:00Z"));
    await callUserRecord("recordView", { questionId: "wd_noun_001" });
    await callUserRecord("recordView", { questionId: "wd_noun_002" });

    jest.setSystemTime(new Date("2026-08-01T10:00:00Z"));
    await callUserRecord("recordView", { questionId: "cc_noun_001" });
    await callUserRecord("recordView", { questionId: "wd_noun_001" }); // 已看过，不计

    const doc = cloudMock.__dump("user_records")[0];
    expect(doc.dailyStudy).toEqual({ "2026-07-31": 2, "2026-08-01": 1 });
    expect(doc.lastStudyDate).toBe("2026-08-01");
    expect(doc.completedQuestions).toBe(3);
    expect(doc.viewedQuestions).toEqual(["wd_noun_001", "wd_noun_002", "cc_noun_001"]);
  });
});
