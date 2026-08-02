/* eslint-env jest */
/**
 * app.js 单元测试
 * 覆盖：globalData 书籍/题型元数据与真实题库的一致性、
 *       启动初始化、收藏、浏览记录与每日学习统计、退出登录。
 *
 * app.js 顶层调用 App({...})，这里用 global.App 捕获配置对象，
 * 之后以 appConfig 作为 this 直接调用其方法。
 */
const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const allQuestions = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];
const allIds = new Set(allQuestions.map(q => q.id));

const defaultRecord = () => ({
  totalQuestions: 0,
  completedQuestions: 0,
  collectedQuestions: [],
  viewedQuestions: [],
  dailyStudy: {},
  lastStudyDate: ""
});

let appConfig;
const storage = {};

global.App = jest.fn(config => {
  appConfig = config;
});
global.wx = {
  getStorageSync: jest.fn(key => (key in storage ? storage[key] : "")),
  setStorageSync: jest.fn((key, value) => {
    storage[key] = value;
  }),
  removeStorageSync: jest.fn(key => {
    delete storage[key];
  })
};

require("../app.js");

beforeEach(() => {
  Object.keys(storage).forEach(key => delete storage[key]);
  jest.clearAllMocks();
  appConfig.globalData.cloudReady = false;
  appConfig.globalData.userInfo = null;
  appConfig.globalData.isLoggedIn = false;
  appConfig.globalData.studyRecord = defaultRecord();
});

describe("globalData 元数据与真实题库一致", () => {
  test("三本书的 id/title/author 与数据文件完全对应", () => {
    const books = appConfig.globalData.books;
    expect(books.map(b => b.id)).toEqual(["world-design", "chinese-craft", "design-art"]);

    const dataByBook = {
      "world-design": worldDesign,
      "chinese-craft": chineseCraft,
      "design-art": designArt
    };
    books.forEach(book => {
      expect(book.title).toBe(dataByBook[book.id].bookTitle);
      expect(book.author).toBe(dataByBook[book.id].author);
    });
  });

  test("questionTypes 覆盖题库中实际出现的全部题型", () => {
    const typeIds = appConfig.globalData.questionTypes.map(t => t.id).sort();
    const dataTypes = [...new Set(allQuestions.map(q => q.type))].sort();
    expect(typeIds).toEqual(dataTypes);
    expect(typeIds).toEqual(["essay", "noun", "short"]);
  });

  test("初始 studyRecord 结构完整", () => {
    expect(appConfig.globalData.studyRecord).toEqual(defaultRecord());
  });
});

describe("启动初始化", () => {
  test("onLaunch 在无缓存时写入默认学习记录", () => {
    appConfig.onLaunch();

    const saved = storage.studyRecord;
    expect(saved).toEqual(defaultRecord());
    expect(appConfig.globalData.studyRecord).toEqual(defaultRecord());
  });

  test("onLaunch 记录启动日志", () => {
    appConfig.onLaunch();
    expect(Array.isArray(storage.logs)).toBe(true);
    expect(storage.logs).toHaveLength(1);
  });

  test("未配置云环境 ID 时 cloudReady 为 false 且不调用 wx.cloud.init", () => {
    global.wx.cloud = { init: jest.fn() };
    appConfig.initCloudEnv();
    expect(appConfig.globalData.cloudReady).toBe(false);
    expect(global.wx.cloud.init).not.toHaveBeenCalled();
    delete global.wx.cloud;
  });

  test("已有登录缓存时恢复登录态", () => {
    storage.userInfo = { nickName: "测试用户" };
    appConfig.initUserInfo();
    expect(appConfig.globalData.isLoggedIn).toBe(true);
    expect(appConfig.globalData.userInfo.nickName).toBe("测试用户");
  });
});

describe("收藏（addCollection / removeCollection / isCollected）", () => {
  test("收藏真实题目 ID，可查询、不重复、可移除，且持久化到缓存", () => {
    expect(allIds.has("wd_noun_001")).toBe(true);
    expect(allIds.has("cc_noun_003")).toBe(true);

    appConfig.addCollection("wd_noun_001");
    appConfig.addCollection("cc_noun_003");
    appConfig.addCollection("wd_noun_001"); // 重复收藏不应产生两条

    expect(appConfig.isCollected("wd_noun_001")).toBe(true);
    expect(appConfig.isCollected("da_noun_001")).toBe(false);
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([
      "wd_noun_001", "cc_noun_003"
    ]);
    expect(storage.studyRecord.collectedQuestions).toEqual(["wd_noun_001", "cc_noun_003"]);

    appConfig.removeCollection("wd_noun_001");
    expect(appConfig.isCollected("wd_noun_001")).toBe(false);
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["cc_noun_003"]);
  });
});

describe("浏览记录与每日学习统计（recordView）", () => {
  test("首次浏览计入 viewedQuestions 与 completedQuestions，并记录当天学习次数", () => {
    const today = new Date().toISOString().split("T")[0];

    appConfig.recordView("wd_noun_001");

    const record = appConfig.globalData.studyRecord;
    expect(record.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(record.completedQuestions).toBe(1);
    expect(record.dailyStudy[today]).toBe(1);
    expect(record.lastStudyDate).toBe(today);
    expect(storage.studyRecord.viewedQuestions).toEqual(["wd_noun_001"]);
  });

  test("重复浏览同一题不增加完成数，但当天学习次数照常累加", () => {
    const today = new Date().toISOString().split("T")[0];

    appConfig.recordView("wd_noun_001");
    appConfig.recordView("wd_noun_001");

    const record = appConfig.globalData.studyRecord;
    expect(record.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(record.completedQuestions).toBe(1);
    expect(record.dailyStudy[today]).toBe(2);
  });

  test("浏览不同题目时完成数按去重后的题数统计", () => {
    appConfig.recordView("wd_noun_001");
    appConfig.recordView("cc_noun_001");
    appConfig.recordView("da_noun_001");

    const record = appConfig.globalData.studyRecord;
    expect(record.completedQuestions).toBe(3);
    expect(record.viewedQuestions).toEqual(["wd_noun_001", "cc_noun_001", "da_noun_001"]);
  });
});

describe("跨日期学习统计", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test("dailyStudy 按自然日分别累计，lastStudyDate 跟随最新日期", () => {
    jest.useFakeTimers();

    jest.setSystemTime(new Date("2026-07-31T10:00:00Z"));
    appConfig.recordView("wd_noun_001");
    appConfig.recordView("wd_noun_002");
    appConfig.recordView("wd_noun_001"); // 重复浏览：当天次数仍累计

    jest.setSystemTime(new Date("2026-08-01T10:00:00Z"));
    appConfig.recordView("wd_noun_001"); // 已看过：完成数不加，当天次数加
    appConfig.recordView("cc_noun_001");

    const record = appConfig.globalData.studyRecord;
    expect(record.dailyStudy).toEqual({ "2026-07-31": 3, "2026-08-01": 2 });
    expect(record.completedQuestions).toBe(3);
    expect(record.viewedQuestions).toEqual(["wd_noun_001", "wd_noun_002", "cc_noun_001"]);
    expect(record.lastStudyDate).toBe("2026-08-01");
    expect(storage.studyRecord.dailyStudy["2026-08-01"]).toBe(2);
  });

  test("跨日期重复收藏同一天只保留一条，不受日期影响", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-07-31T10:00:00Z"));
    appConfig.addCollection("wd_noun_001");

    jest.setSystemTime(new Date("2026-08-01T10:00:00Z"));
    appConfig.addCollection("wd_noun_001");

    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
  });
});

describe("updateStudyRecord / logout", () => {
  test("updateStudyRecord 合并更新并写入缓存", () => {
    appConfig.updateStudyRecord({ completedQuestions: 10, lastStudyDate: "2026-08-02" });

    const record = appConfig.globalData.studyRecord;
    expect(record.completedQuestions).toBe(10);
    expect(record.lastStudyDate).toBe("2026-08-02");
    expect(record.collectedQuestions).toEqual([]); // 未更新字段保持原值
    expect(storage.studyRecord.completedQuestions).toBe(10);
  });

  test("logout 清空登录态并重置学习记录", () => {
    appConfig.globalData.userInfo = { nickName: "测试用户" };
    appConfig.globalData.isLoggedIn = true;
    appConfig.addCollection("wd_noun_001");
    appConfig.recordView("cc_noun_001");

    appConfig.logout();

    expect(appConfig.globalData.userInfo).toBeNull();
    expect(appConfig.globalData.isLoggedIn).toBe(false);
    expect(appConfig.globalData.studyRecord).toEqual(defaultRecord());
    expect(storage.userInfo).toBeUndefined();
    expect(storage.studyRecord).toBeUndefined();
  });
});
