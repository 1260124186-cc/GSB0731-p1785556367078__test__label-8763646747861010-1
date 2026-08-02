/* eslint-env jest */
/**
 * 页面间状态同步测试
 *
 * 覆盖页面：题目列表 questionList、题目详情 questionDetail、搜索 search、
 *          收藏夹 collection、书籍详情 bookDetail、个人中心 profile。
 * 覆盖流程：未学习/已收藏状态、上一题/下一题跳转、浏览记录、学习进度、
 *          搜索历史、退出登录；重点验证：
 *          - 重复打开同一题不会重复累计完成数
 *          - 重复收藏不会产生重复数据
 *          - 页面重新显示（onShow）后已加载状态不丢、全局状态同步刷新
 *
 * 测试环境说明：
 * - 使用真实的 app.js（通过 App() 捕获实例），六个页面共用同一份 globalData，
 *   收藏/浏览/统计的跨页同步走的都是 app.js 的真实方法；
 * - global.wx 模拟本地存储与交互 API（内存版 storage）；
 * - global.Page 按 require 顺序捕获各页面配置，createPage 模拟微信页面实例
 *   （this.data + this.setData 合并语义）；
 * - 页面中的 setTimeout（loadMore 300ms / doSearch 300ms / navigateBack 1500ms）
 *   通过 jest fake timers 快进。
 */
const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const allQuestions = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];
const byId = id => allQuestions.find(q => q.id === id);
const idsOf = list => list.map(q => q.id);

// ---------- 微信小程序运行环境 mock ----------
const storage = {};

const wxMock = {
  getStorageSync: jest.fn(key => (key in storage ? storage[key] : "")),
  setStorageSync: jest.fn((key, value) => {
    storage[key] = value;
  }),
  removeStorageSync: jest.fn(key => {
    delete storage[key];
  }),
  showToast: jest.fn(),
  showModal: jest.fn(opts => {
    if (opts && opts.success) opts.success({ confirm: true, cancel: false });
  }),
  navigateTo: jest.fn(),
  navigateBack: jest.fn(),
  switchTab: jest.fn(),
  setNavigationBarTitle: jest.fn(),
  setClipboardData: jest.fn(opts => {
    if (opts && opts.success) opts.success();
  }),
  stopPullDownRefresh: jest.fn()
};
global.wx = wxMock;

// 真实 app.js，捕获 App 实例作为所有页面共享的 app
let appConfig;
global.App = jest.fn(config => {
  appConfig = config;
});
require("../app.js");
global.getApp = jest.fn(() => appConfig);

// 按 require 顺序捕获页面配置
const pageQueue = [];
global.Page = jest.fn(config => {
  pageQueue.push(config);
});
const loadPage = path => {
  const before = pageQueue.length;
  require(path);
  return pageQueue[before];
};

const listConfig = loadPage("../pages/questionList/questionList.js");
const detailConfig = loadPage("../pages/questionDetail/questionDetail.js");
const searchConfig = loadPage("../pages/search/search.js");
const collectionConfig = loadPage("../pages/collection/collection.js");
const bookConfig = loadPage("../pages/bookDetail/bookDetail.js");
const profileConfig = loadPage("../pages/profile/profile.js");

// 模拟微信页面实例：独立 data，setData 为浅合并
function createPage(config) {
  const instance = {
    data: JSON.parse(JSON.stringify(config.data)),
    setData(patch) {
      this.data = { ...this.data, ...patch };
    }
  };
  Object.keys(config).forEach(key => {
    if (typeof config[key] === "function") {
      instance[key] = config[key];
    }
  });
  return instance;
}

const evt = (dataset, detail = {}) => ({ currentTarget: { dataset }, detail });
const flush = () => jest.runAllTimers();

const defaultRecord = () => ({
  totalQuestions: 0,
  completedQuestions: 0,
  collectedQuestions: [],
  viewedQuestions: [],
  dailyStudy: {},
  lastStudyDate: ""
});

function resetAppState() {
  appConfig.globalData.cloudReady = false;
  appConfig.globalData.userInfo = null;
  appConfig.globalData.isLoggedIn = false;
  appConfig.globalData.studyRecord = defaultRecord();
}

// 模拟 login 页 handleLoginSuccess 的登录动作
function login() {
  appConfig.globalData.userInfo = { nickName: "设计考研人", avatarUrl: "/images/default-avatar.png" };
  appConfig.globalData.isLoggedIn = true;
  wxMock.setStorageSync("userInfo", appConfig.globalData.userInfo);
}

beforeEach(() => {
  Object.keys(storage).forEach(key => delete storage[key]);
  jest.clearAllMocks();
  resetAppState();
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

// ================================================================
// 题目列表 questionList
// ================================================================
describe("题目列表：加载与未学习/已收藏初始状态", () => {
  test("按书加载 35 题，首页 20 条，全部标记为未学习、未收藏", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();

    expect(page.data.questions).toHaveLength(35);
    expect(page.data.displayQuestions).toHaveLength(20);
    expect(page.data.hasMore).toBe(true);
    expect(page.data.pageTitle).toBe("世界现代设计史");
    page.data.questions.forEach(q => {
      expect(q.isViewed).toBe(false);
      expect(q.isCollected).toBe(false);
    });
    expect(wxMock.setNavigationBarTitle).toHaveBeenCalledWith({ title: "世界现代设计史" });
  });

  test("章节参数加载：chinese-craft 第 2 章共 6 题，一页放完", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "chinese-craft", chapter: "2" });
    flush();

    expect(page.data.questions).toHaveLength(6);
    expect(page.data.displayQuestions).toHaveLength(6);
    expect(page.data.hasMore).toBe(false);
    expect(page.data.pageTitle).toBe("第2章");
    page.data.questions.forEach(q => expect(q.chapter).toBe(2));
  });

  test("题型参数加载：design-art 的 essay 共 2 题", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "design-art", type: "essay" });
    flush();

    expect(page.data.questions).toHaveLength(2);
    expect(page.data.pageTitle).toBe("论述题");
  });

  test("随机练习模式：题目集合不变、顺序打乱、标题为随机练习", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design", mode: "random" });
    flush();

    expect(page.data.pageTitle).toBe("随机练习");
    expect(idsOf(page.data.questions).sort()).toEqual(idsOf(worldDesign.questions).sort());
  });

  test("无效 bookId 提示数据加载失败", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "not-a-book" });
    expect(wxMock.showToast).toHaveBeenCalledWith({ title: "数据加载失败", icon: "none" });
    expect(page.data.questions).toHaveLength(0);
  });
});

describe("题目列表：分页", () => {
  test("onReachBottom 加载第二页，35 题全部展示后 hasMore 为 false", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();
    expect(page.data.displayQuestions).toHaveLength(20);

    page.onReachBottom();
    flush();
    expect(page.data.displayQuestions).toHaveLength(35);
    expect(page.data.hasMore).toBe(false);

    // 到底后继续触发不会重复追加
    page.onReachBottom();
    flush();
    expect(page.data.displayQuestions).toHaveLength(35);
  });

  test("两页内容不重叠，拼接后与书的题目顺序一致", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();
    page.onReachBottom();
    flush();
    expect(idsOf(page.data.displayQuestions)).toEqual(idsOf(worldDesign.questions));
  });
});

describe("题目列表：未学习 / 已收藏筛选", () => {
  test("登录浏览 3 题后，未学习筛选剩 32 题", () => {
    login();
    const detail = createPage(detailConfig);
    ["wd_noun_001", "wd_noun_002", "wd_short_001"].forEach(id => detail.loadQuestion(id));

    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();

    page.switchFilter(evt({ filter: "unread" }));
    flush();
    expect(page.data.filteredQuestions).toHaveLength(32);
    page.data.filteredQuestions.forEach(q => expect(q.isViewed).toBe(false));
    expect(page.data.displayQuestions).toHaveLength(20);
  });

  test("已收藏筛选只显示收藏题", () => {
    login();
    appConfig.addCollection("wd_noun_001");
    appConfig.addCollection("wd_essay_001");

    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();

    page.switchFilter(evt({ filter: "collected" }));
    flush();
    expect(idsOf(page.data.filteredQuestions)).toEqual(["wd_noun_001", "wd_essay_001"]);
    expect(page.data.hasMore).toBe(false);
  });

  test("切回全部恢复完整列表", () => {
    login();
    appConfig.recordView("wd_noun_001");

    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();
    page.switchFilter(evt({ filter: "unread" }));
    flush();
    expect(page.data.filteredQuestions).toHaveLength(34);

    page.switchFilter(evt({ filter: "all" }));
    flush();
    expect(page.data.filteredQuestions).toHaveLength(35);
  });
});

describe("题目列表：收藏操作与登录拦截", () => {
  test("未登录点收藏弹登录提示，不产生任何收藏数据", () => {
    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();

    page.toggleCollection(evt({ id: "wd_noun_001", index: 0 }));
    expect(wxMock.showModal).toHaveBeenCalled();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.displayQuestions[0].isCollected).toBe(false);
  });

  test("登录后收藏/取消收藏同步到全局学习记录", () => {
    login();
    const page = createPage(listConfig);
    page.onLoad({ bookId: "world-design" });
    flush();

    page.toggleCollection(evt({ id: "wd_noun_001", index: 0 }));
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
    expect(page.data.displayQuestions[0].isCollected).toBe(true);
    expect(page.data.questions[0].isCollected).toBe(true);
    expect(storage.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);

    page.toggleCollection(evt({ id: "wd_noun_001", index: 0 }));
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.displayQuestions[0].isCollected).toBe(false);
  });
});

// ================================================================
// 题目详情 questionDetail
// ================================================================
describe("题目详情：加载与上下文", () => {
  test("加载 wd_noun_002：同书同题型上下题、序号与总数正确", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_002", listIndex: "1" });

    expect(page.data.question.id).toBe("wd_noun_002");
    expect(page.data.bookInfo.title).toBe("世界现代设计史");
    expect(page.data.prevQuestion.id).toBe("wd_noun_001");
    expect(page.data.nextQuestion.id).toBe("wd_noun_003");
    expect(page.data.currentIndex).toBe(1);
    expect(page.data.totalCount).toBe(26);
    expect(page.data.showAnswer).toBe(false);
  });

  test("第一题 prevQuestion 为 null，最后一题 nextQuestion 为 null", () => {
    const first = createPage(detailConfig);
    first.onLoad({ questionId: "wd_noun_001" });
    expect(first.data.prevQuestion).toBeNull();
    expect(first.data.nextQuestion.id).toBe("wd_noun_002");

    const lastWdNoun = worldDesign.questions.filter(q => q.type === "noun").pop();
    const last = createPage(detailConfig);
    last.onLoad({ questionId: lastWdNoun.id });
    expect(last.data.nextQuestion).toBeNull();
  });

  test("无效题目 ID 提示不存在并返回上一页", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "ghost_id" });
    expect(wxMock.showToast).toHaveBeenCalledWith({ title: "题目不存在", icon: "none" });
    flush();
    expect(wxMock.navigateBack).toHaveBeenCalled();
  });

  test("相关推荐：不含自己、最多 5 条、同章或共享关键词", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });

    const related = page.data.relatedQuestions;
    expect(related.length).toBeGreaterThan(0);
    expect(related.length).toBeLessThanOrEqual(5);
    related.forEach(q => {
      expect(q.id).not.toBe("wd_noun_001");
      const sameChapter = q.bookId === "world-design" && q.chapter === 1;
      const sharedKeyword = byId("wd_noun_001").keywords.some(kw => q.keywords.includes(kw));
      expect(sameChapter || sharedKeyword).toBe(true);
    });
  });
});

describe("题目详情：浏览记录（重复打开不重复累计）", () => {
  test("未登录浏览不记录任何学习数据", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });

    expect(appConfig.globalData.studyRecord.viewedQuestions).toEqual([]);
    expect(appConfig.globalData.studyRecord.completedQuestions).toBe(0);
    expect(page.data.isCollected).toBe(false);
  });

  test("登录后打开题目记录浏览；重复打开完成数不翻倍", () => {
    login();
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });

    expect(appConfig.globalData.studyRecord.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(appConfig.globalData.studyRecord.completedQuestions).toBe(1);

    // 模拟再次打开同一题（如下一题再返回，或重新进入页面）
    page.loadQuestion("wd_noun_001");
    page.loadQuestion("wd_noun_001");

    const record = appConfig.globalData.studyRecord;
    expect(record.viewedQuestions).toEqual(["wd_noun_001"]);
    expect(record.completedQuestions).toBe(1);
  });

  test("每次打开都计入当日学习次数，但完成数按去重题数计", () => {
    login();
    const today = new Date().toISOString().split("T")[0];
    const page = createPage(detailConfig);

    page.loadQuestion("wd_noun_001");
    page.loadQuestion("wd_noun_001");
    page.loadQuestion("wd_noun_001");

    const record = appConfig.globalData.studyRecord;
    expect(record.dailyStudy[today]).toBe(3);
    expect(record.completedQuestions).toBe(1);
    expect(record.lastStudyDate).toBe(today);
  });
});

describe("题目详情：上一题 / 下一题跳转", () => {
  test("连续跳转在同书同题型内按题库顺序移动", () => {
    login();
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });

    page.goNext();
    expect(page.data.question.id).toBe("wd_noun_002");
    expect(page.data.currentIndex).toBe(1);

    page.goNext();
    expect(page.data.question.id).toBe("wd_noun_003");

    page.goPrev();
    expect(page.data.question.id).toBe("wd_noun_002");
  });

  test("跳转过程中每道新题记录一次浏览，来回跳转不重复累计", () => {
    login();
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });

    page.goNext(); // 002
    page.goNext(); // 003
    page.goPrev(); // 002 已浏览过
    page.goPrev(); // 001 已浏览过

    const record = appConfig.globalData.studyRecord;
    expect(record.viewedQuestions).toEqual(["wd_noun_001", "wd_noun_002", "wd_noun_003"]);
    expect(record.completedQuestions).toBe(3);
  });

  test("边界处跳转为空操作", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });

    page.goPrev();
    expect(page.data.question.id).toBe("wd_noun_001");
  });

  test("跳转后答案收起、上一题上下文刷新", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });
    page.toggleAnswer();
    expect(page.data.showAnswer).toBe(true);

    page.goNext();
    expect(page.data.showAnswer).toBe(false);
    expect(page.data.prevQuestion.id).toBe("wd_noun_001");
    expect(page.data.nextQuestion.id).toBe("wd_noun_003");
  });
});

describe("题目详情：收藏状态同步", () => {
  test("未登录收藏弹提示，登录后收藏切换写全局记录", () => {
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });
    page.onShow();

    page.toggleCollection();
    expect(wxMock.showModal).toHaveBeenCalled();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([]);

    login();
    page.onShow();
    page.toggleCollection();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
    expect(page.data.isCollected).toBe(true);

    page.toggleCollection();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.isCollected).toBe(false);
  });

  test("在其他页面收藏后，详情页 onShow 同步收藏状态；退出登录后恢复未收藏", () => {
    login();
    const page = createPage(detailConfig);
    page.onLoad({ questionId: "wd_noun_001" });
    expect(page.data.isCollected).toBe(false);

    appConfig.addCollection("wd_noun_001"); // 模拟在列表页收藏
    page.onShow();
    expect(page.data.isCollected).toBe(true);

    appConfig.logout();
    page.onShow();
    expect(page.data.isCollected).toBe(false);
    expect(page.data.isLoggedIn).toBe(false);
  });
});

// ================================================================
// 搜索 search
// ================================================================
describe("搜索：关键词搜索与过滤", () => {
  test("「包豪斯」命中 10 题，结果带书名与收藏标记", () => {
    const page = createPage(searchConfig);
    page.onLoad();
    page.onInputChange({ detail: { value: "包豪斯" } });
    page.doSearch();
    flush();

    expect(page.data.searchResults).toHaveLength(10);
    page.data.searchResults.forEach(q => {
      expect(q.bookTitle).toBeTruthy();
      expect(q.isCollected).toBe(false);
    });
    const wd = page.data.searchResults.find(q => q.id === "wd_noun_011");
    expect(wd.bookTitle).toBe("世界现代设计史");
  });

  test("书籍过滤与题型过滤在已搜索时自动重新查询", () => {
    const page = createPage(searchConfig);
    page.onLoad();
    page.onInputChange({ detail: { value: "包豪斯" } });
    page.doSearch();
    flush();

    page.switchBookFilter(evt({ filter: "design-art" }));
    flush();
    expect(idsOf(page.data.searchResults).sort()).toEqual(["da_essay_001", "da_noun_004"]);

    page.switchTypeFilter(evt({ filter: "essay" }));
    flush();
    expect(idsOf(page.data.searchResults)).toEqual(["da_essay_001"]);
  });

  test("空关键词提示且不搜索、不写历史", () => {
    const page = createPage(searchConfig);
    page.onLoad();
    page.onInputChange({ detail: { value: "   " } });
    page.doSearch();

    expect(wxMock.showToast).toHaveBeenCalledWith({ title: "请输入搜索关键词", icon: "none" });
    expect(page.data.searchResults).toEqual([]);
    expect(page.data.searchHistory).toEqual([]);
    expect(storage.searchHistory).toBeUndefined();
  });

  test("热词与历史记录点击可直接触发搜索", () => {
    const page = createPage(searchConfig);
    page.onLoad();
    page.onHotKeywordTap(evt({ keyword: "彩陶" }));
    flush();

    expect(page.data.keyword).toBe("彩陶");
    expect(page.data.searchResults).toHaveLength(4);
  });
});

describe("搜索：搜索历史", () => {
  test("搜索即写入历史并持久化，最新在前", () => {
    const page = createPage(searchConfig);
    page.onLoad();

    page.onInputChange({ detail: { value: "包豪斯" } });
    page.doSearch();
    page.onInputChange({ detail: { value: "彩陶" } });
    page.doSearch();

    expect(page.data.searchHistory).toEqual(["彩陶", "包豪斯"]);
    expect(storage.searchHistory).toEqual(["彩陶", "包豪斯"]);
  });

  test("重复搜索同一关键词不产生重复历史，只移到最前", () => {
    const page = createPage(searchConfig);
    page.onLoad();

    ["包豪斯", "彩陶", "包豪斯", "包豪斯"].forEach(kw => {
      page.onInputChange({ detail: { value: kw } });
      page.doSearch();
    });

    expect(page.data.searchHistory).toEqual(["包豪斯", "彩陶"]);
    expect(storage.searchHistory).toEqual(["包豪斯", "彩陶"]);
  });

  test("历史上限 10 条，超出后最早的被淘汰", () => {
    const page = createPage(searchConfig);
    page.onLoad();

    for (let i = 1; i <= 12; i++) {
      page.onInputChange({ detail: { value: "关键词" + i } });
      page.doSearch();
    }

    expect(page.data.searchHistory).toHaveLength(10);
    expect(page.data.searchHistory[0]).toBe("关键词12");
    expect(page.data.searchHistory[9]).toBe("关键词3");
    expect(storage.searchHistory).toHaveLength(10);
  });

  test("重新打开搜索页（onLoad）能从存储恢复历史", () => {
    storage.searchHistory = ["彩陶", "包豪斯"];
    const page = createPage(searchConfig);
    page.onLoad();
    expect(page.data.searchHistory).toEqual(["彩陶", "包豪斯"]);
  });

  test("清空历史需确认，确认后页面与存储同时清空", () => {
    storage.searchHistory = ["彩陶"];
    const page = createPage(searchConfig);
    page.onLoad();

    page.clearHistory();
    expect(wxMock.showModal).toHaveBeenCalled();
    expect(page.data.searchHistory).toEqual([]);
    expect(storage.searchHistory).toBeUndefined();
  });

  test("取消确认则保留历史", () => {
    storage.searchHistory = ["彩陶"];
    const page = createPage(searchConfig);
    page.onLoad();

    wxMock.showModal.mockImplementationOnce(opts => {
      if (opts && opts.success) opts.success({ confirm: false, cancel: true });
    });
    page.clearHistory();
    expect(page.data.searchHistory).toEqual(["彩陶"]);
    expect(storage.searchHistory).toEqual(["彩陶"]);
  });
});

describe("搜索：结果内收藏同步", () => {
  test("搜索结果中收藏/取消收藏写全局记录并刷新当前项", () => {
    login();
    const page = createPage(searchConfig);
    page.onLoad();
    page.onInputChange({ detail: { value: "彩陶" } });
    page.doSearch();
    flush();

    const index = page.data.searchResults.findIndex(q => q.id === "cc_noun_001");
    page.toggleCollection(evt({ id: "cc_noun_001", index }));
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["cc_noun_001"]);
    expect(page.data.searchResults[index].isCollected).toBe(true);

    page.toggleCollection(evt({ id: "cc_noun_001", index }));
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.searchResults[index].isCollected).toBe(false);
  });

  test("其他页面改动收藏后，搜索页 onShow 同步刷新结果标记且不清空结果", () => {
    login();
    const page = createPage(searchConfig);
    page.onLoad();
    page.onInputChange({ detail: { value: "彩陶" } });
    page.doSearch();
    flush();
    expect(page.data.searchResults).toHaveLength(4);

    appConfig.addCollection("cc_noun_001");
    page.onShow();

    expect(page.data.searchResults).toHaveLength(4);
    expect(page.data.searchResults.find(q => q.id === "cc_noun_001").isCollected).toBe(true);
  });
});

// ================================================================
// 收藏夹 collection
// ================================================================
describe("收藏夹：加载与登录门槛", () => {
  test("未登录显示空态，不加载收藏", () => {
    const page = createPage(collectionConfig);
    page.onLoad();

    expect(page.data.isLoggedIn).toBe(false);
    expect(page.data.collections).toEqual([]);
    expect(page.data.isLoading).toBe(false);
  });

  test("登录后按收藏时间倒序展示，带书名与收藏标记", () => {
    login();
    appConfig.addCollection("wd_noun_001");
    appConfig.addCollection("cc_noun_001");
    appConfig.addCollection("da_noun_001");

    const page = createPage(collectionConfig);
    page.onLoad();

    expect(idsOf(page.data.collections)).toEqual(["da_noun_001", "cc_noun_001", "wd_noun_001"]);
    page.data.collections.forEach(q => {
      expect(q.isCollected).toBe(true);
      expect(q.bookTitle).toBeTruthy();
    });
    expect(page.data.isLoading).toBe(false);
  });

  test("书籍与题型过滤", () => {
    login();
    ["wd_noun_001", "cc_noun_001", "cc_short_001"].forEach(id => appConfig.addCollection(id));

    const page = createPage(collectionConfig);
    page.onLoad();

    page.switchBookFilter(evt({ filter: "chinese-craft" }));
    expect(idsOf(page.data.filteredCollections)).toEqual(["cc_short_001", "cc_noun_001"]);

    page.switchTypeFilter(evt({ filter: "short" }));
    expect(idsOf(page.data.filteredCollections)).toEqual(["cc_short_001"]);
  });
});

describe("收藏夹：取消收藏与清空", () => {
  test("确认取消单项收藏：全局记录与页面列表同步移除", () => {
    login();
    ["wd_noun_001", "cc_noun_001"].forEach(id => appConfig.addCollection(id));
    const page = createPage(collectionConfig);
    page.onLoad();

    page.removeCollection(evt({ id: "wd_noun_001" }));
    expect(wxMock.showModal).toHaveBeenCalled();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["cc_noun_001"]);
    expect(idsOf(page.data.collections)).toEqual(["cc_noun_001"]);
    expect(idsOf(page.data.filteredCollections)).toEqual(["cc_noun_001"]);
    expect(storage.studyRecord.collectedQuestions).toEqual(["cc_noun_001"]);
  });

  test("取消确认则保留收藏", () => {
    login();
    appConfig.addCollection("wd_noun_001");
    const page = createPage(collectionConfig);
    page.onLoad();

    wxMock.showModal.mockImplementationOnce(opts => {
      if (opts && opts.success) opts.success({ confirm: false, cancel: true });
    });
    page.removeCollection(evt({ id: "wd_noun_001" }));
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
    expect(page.data.collections).toHaveLength(1);
  });

  test("清空收藏夹：全局记录、存储与页面同时清空", () => {
    login();
    ["wd_noun_001", "cc_noun_001"].forEach(id => appConfig.addCollection(id));
    const page = createPage(collectionConfig);
    page.onLoad();

    page.clearAllCollections();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual([]);
    expect(storage.studyRecord.collectedQuestions).toEqual([]);
    expect(page.data.collections).toEqual([]);
    expect(page.data.filteredCollections).toEqual([]);
  });

  test("收藏夹为空时清空操作只提示不弹确认框", () => {
    login();
    const page = createPage(collectionConfig);
    page.onLoad();

    page.clearAllCollections();
    expect(wxMock.showToast).toHaveBeenCalledWith({ title: "收藏夹为空", icon: "none" });
    expect(wxMock.showModal).not.toHaveBeenCalled();
  });
});

// ================================================================
// 书籍详情 bookDetail
// ================================================================
describe("书籍详情：加载与学习进度", () => {
  test("加载 world-design：题型统计 26/6/3，8 个章节按序展示", () => {
    const page = createPage(bookConfig);
    page.onLoad({ bookId: "world-design" });

    expect(page.data.bookInfo.title).toBe("世界现代设计史");
    expect(page.data.typeStats).toEqual({ noun: 26, short: 6, essay: 3 });
    expect(page.data.chapters).toHaveLength(8);
    expect(page.data.chapters[0]).toEqual({ chapter: 1, chapterName: "现代设计的萌芽", count: 6 });
    expect(page.data.chapters[3]).toEqual({ chapter: 4, chapterName: "现代主义设计", count: 9 });
    expect(page.data.questionTypes.map(t => [t.id, t.count])).toEqual([
      ["noun", 26], ["short", 6], ["essay", 3]
    ]);
  });

  test("初始学习进度为 0，浏览后 onShow 刷新进度", () => {
    login();
    const page = createPage(bookConfig);
    page.onLoad({ bookId: "world-design" });
    expect(page.data.viewedCount).toBe(0);
    expect(page.data.studyProgress).toBe(0);

    // 模拟在详情页学习了 2 道本书的题 + 1 道其他书的题
    const detail = createPage(detailConfig);
    detail.loadQuestion("wd_noun_001");
    detail.loadQuestion("wd_short_001");
    detail.loadQuestion("cc_noun_001");

    page.onShow();
    expect(page.data.viewedCount).toBe(2);
    expect(page.data.studyProgress).toBe(Math.round((2 / 35) * 100));
  });

  test("重复学习同一题进度不重复累计", () => {
    login();
    const detail = createPage(detailConfig);
    detail.loadQuestion("wd_noun_001");
    detail.loadQuestion("wd_noun_001");

    const page = createPage(bookConfig);
    page.onLoad({ bookId: "world-design" });
    expect(page.data.viewedCount).toBe(1);
    expect(page.data.studyProgress).toBe(Math.round((1 / 35) * 100));
  });

  test("题型 / 章节 / 随机练习跳转链接正确", () => {
    const page = createPage(bookConfig);
    page.onLoad({ bookId: "world-design" });

    page.navigateToQuestionList(evt({ type: "noun" }));
    expect(wxMock.navigateTo).toHaveBeenCalledWith({
      url: "/pages/questionList/questionList?bookId=world-design&type=noun"
    });

    page.navigateToChapter(evt({ chapter: 4 }));
    expect(wxMock.navigateTo).toHaveBeenCalledWith({
      url: "/pages/questionList/questionList?bookId=world-design&chapter=4"
    });

    page.startRandomStudy();
    expect(wxMock.navigateTo).toHaveBeenCalledWith({
      url: "/pages/questionList/questionList?bookId=world-design&mode=random"
    });
  });
});

// ================================================================
// 个人中心 profile
// ================================================================
describe("个人中心：统计与进度展示", () => {
  test("未登录展示默认统计：总题数 97，其余为 0", () => {
    const page = createPage(profileConfig);
    page.onLoad();

    expect(page.data.isLoggedIn).toBe(false);
    expect(page.data.studyStats).toEqual({
      totalQuestions: 97,
      completedQuestions: 0,
      collectedCount: 0,
      studyDays: 0,
      todayCount: 0
    });
    expect(page.data.bookProgress.map(b => [b.id, b.totalCount, b.viewedCount, b.progress])).toEqual([
      ["world-design", 35, 0, 0],
      ["chinese-craft", 34, 0, 0],
      ["design-art", 28, 0, 0]
    ]);
  });

  test("学习与收藏后 onShow 同步统计与分书进度", () => {
    login();
    const detail = createPage(detailConfig);
    detail.loadQuestion("wd_noun_001");
    detail.loadQuestion("wd_noun_002");
    detail.loadQuestion("cc_noun_001");
    appConfig.addCollection("wd_noun_001");

    const page = createPage(profileConfig);
    page.onShow();

    const today = new Date().toISOString().split("T")[0];
    expect(page.data.isLoggedIn).toBe(true);
    expect(page.data.studyStats.completedQuestions).toBe(3);
    expect(page.data.studyStats.collectedCount).toBe(1);
    expect(page.data.studyStats.studyDays).toBe(1);
    expect(page.data.studyStats.todayCount).toBe(3);

    const progress = Object.fromEntries(page.data.bookProgress.map(b => [b.id, b]));
    expect(progress["world-design"].viewedCount).toBe(2);
    expect(progress["world-design"].progress).toBe(Math.round((2 / 35) * 100));
    expect(progress["chinese-craft"].viewedCount).toBe(1);
    expect(progress["design-art"].viewedCount).toBe(0);
    expect(page.data.userInfo.nickName).toBe("设计考研人");
    expect(appConfig.globalData.studyRecord.lastStudyDate).toBe(today);
  });

  test("学习记录弹窗展示最近 7 天明细", () => {
    login();
    const today = new Date().toISOString().split("T")[0];
    appConfig.updateStudyRecord({
      dailyStudy: { [today]: 2, "2026-07-30": 5, "2026-07-29": 3 }
    });

    const page = createPage(profileConfig);
    page.onLoad();
    page.showHistory();

    const modalArg = wxMock.showModal.mock.calls[0][0];
    expect(modalArg.title).toBe("学习记录");
    expect(modalArg.content).toContain("2026-07-30：5 道题");
    expect(modalArg.content).toContain("2026-07-29：3 道题");
  });

  test("无学习记录时弹窗给出提示文案", () => {
    const page = createPage(profileConfig);
    page.onLoad();
    page.showHistory();
    expect(wxMock.showModal.mock.calls[0][0].content).toBe("暂无学习记录，开始学习吧！");
  });
});

describe("个人中心：退出登录与清除记录", () => {
  test("确认退出登录：全局状态清空、存储移除、页面统计归零", () => {
    login();
    const detail = createPage(detailConfig);
    detail.loadQuestion("wd_noun_001");
    appConfig.addCollection("cc_noun_001");
    expect(storage.studyRecord.viewedQuestions).toEqual(["wd_noun_001"]);

    const page = createPage(profileConfig);
    page.onLoad();
    page.handleLogout();

    expect(appConfig.globalData.isLoggedIn).toBe(false);
    expect(appConfig.globalData.userInfo).toBeNull();
    expect(appConfig.globalData.studyRecord).toEqual(defaultRecord());
    expect(storage.userInfo).toBeUndefined();
    expect(storage.studyRecord).toBeUndefined();
    expect(page.data.isLoggedIn).toBe(false);
    expect(page.data.studyStats.completedQuestions).toBe(0);
    expect(page.data.studyStats.collectedCount).toBe(0);
    expect(page.data.bookProgress.every(b => b.viewedCount === 0)).toBe(true);
    expect(wxMock.showToast).toHaveBeenCalledWith({ title: "已退出登录", icon: "success" });
  });

  test("取消退出登录则保留全部状态", () => {
    login();
    appConfig.addCollection("cc_noun_001");

    const page = createPage(profileConfig);
    page.onLoad();
    wxMock.showModal.mockImplementationOnce(opts => {
      if (opts && opts.success) opts.success({ confirm: false, cancel: true });
    });
    page.handleLogout();

    expect(appConfig.globalData.isLoggedIn).toBe(true);
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["cc_noun_001"]);
  });

  test("清除学习记录：全局与存储同步重置，进度归零", () => {
    login();
    const detail = createPage(detailConfig);
    detail.loadQuestion("wd_noun_001");
    appConfig.addCollection("cc_noun_001");

    const page = createPage(profileConfig);
    page.onLoad();
    page.clearStudyRecord();

    expect(appConfig.globalData.studyRecord).toEqual(defaultRecord());
    expect(storage.studyRecord).toEqual(defaultRecord());
    expect(page.data.studyStats.completedQuestions).toBe(0);
    expect(page.data.studyStats.collectedCount).toBe(0);
    expect(page.data.bookProgress.every(b => b.progress === 0)).toBe(true);
  });
});

// ================================================================
// 跨页面集成流程
// ================================================================
describe("集成：学习流程跨页同步（详情 → 列表 → 书详情 → 个人中心）", () => {
  test("详情页学习后，列表未学习数、书详情进度、个人中心统计三方一致", () => {
    login();

    // 1. 用户在详情页学习了 3 道题（其中 1 道重复打开）
    const detail = createPage(detailConfig);
    detail.onLoad({ questionId: "wd_noun_001", listIndex: "0" });
    detail.goNext();
    detail.goNext();
    detail.goPrev(); // 回到 002，不重复累计
    expect(appConfig.globalData.studyRecord.completedQuestions).toBe(3);

    // 2. 回到列表页：已学题目标记已学习，未学习筛选剩 32
    const list = createPage(listConfig);
    list.onLoad({ bookId: "world-design" });
    flush();
    list.onShow();
    const viewedFlags = Object.fromEntries(list.data.questions.map(q => [q.id, q.isViewed]));
    expect(viewedFlags["wd_noun_001"]).toBe(true);
    expect(viewedFlags["wd_noun_002"]).toBe(true);
    expect(viewedFlags["wd_noun_003"]).toBe(true);
    expect(viewedFlags["wd_noun_004"]).toBe(false);

    list.switchFilter(evt({ filter: "unread" }));
    flush();
    expect(list.data.filteredQuestions).toHaveLength(32);

    // 3. 书籍详情：进度同步
    const book = createPage(bookConfig);
    book.onLoad({ bookId: "world-design" });
    book.onShow();
    expect(book.data.viewedCount).toBe(3);
    expect(book.data.studyProgress).toBe(Math.round((3 / 35) * 100));

    // 4. 个人中心：统计同步
    const profile = createPage(profileConfig);
    profile.onShow();
    expect(profile.data.studyStats.completedQuestions).toBe(3);
    expect(profile.data.bookProgress.find(b => b.id === "world-design").viewedCount).toBe(3);
  });
});

describe("集成：收藏流程跨页同步且不重复", () => {
  test("详情页收藏 → 列表/搜索/收藏夹同步；多页重复收藏只保留一条", () => {
    login();

    // 1. 搜索页先加载结果（此时 wd_noun_001 未收藏）
    const search = createPage(searchConfig);
    search.onLoad();
    search.onInputChange({ detail: { value: "工艺美术运动" } });
    search.doSearch();
    flush();
    const idx = search.data.searchResults.findIndex(q => q.id === "wd_noun_001");
    expect(search.data.searchResults[idx].isCollected).toBe(false);

    // 2. 详情页收藏 wd_noun_001
    const detail = createPage(detailConfig);
    detail.onLoad({ questionId: "wd_noun_001" });
    detail.toggleCollection();
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);

    // 3. 搜索页结果项仍是旧的未收藏状态，再点收藏会重走 addCollection，
    //    全局记录不能出现重复
    search.toggleCollection(evt({ id: "wd_noun_001", index: idx }));
    expect(appConfig.globalData.studyRecord.collectedQuestions).toEqual(["wd_noun_001"]);
    expect(search.data.searchResults[idx].isCollected).toBe(true);

    // 3. 列表页 onShow 同步收藏标记
    const list = createPage(listConfig);
    list.onLoad({ bookId: "world-design" });
    flush();
    list.onShow();
    expect(list.data.questions.find(q => q.id === "wd_noun_001").isCollected).toBe(true);
    expect(list.data.displayQuestions.find(q => q.id === "wd_noun_001").isCollected).toBe(true);

    // 4. 收藏夹只有一条该题
    const collection = createPage(collectionConfig);
    collection.onShow();
    expect(idsOf(collection.data.collections)).toEqual(["wd_noun_001"]);

    // 5. 详情页 onShow 同步为已收藏
    detail.onShow();
    expect(detail.data.isCollected).toBe(true);
  });

  test("收藏夹在收藏夹页取消后，其他页面同步为未收藏", () => {
    login();
    appConfig.addCollection("wd_noun_001");

    const collection = createPage(collectionConfig);
    collection.onLoad();
    collection.removeCollection(evt({ id: "wd_noun_001" }));

    const detail = createPage(detailConfig);
    detail.onLoad({ questionId: "wd_noun_001" });
    detail.onShow();
    expect(detail.data.isCollected).toBe(false);

    const list = createPage(listConfig);
    list.onLoad({ bookId: "world-design" });
    flush();
    expect(list.data.questions.find(q => q.id === "wd_noun_001").isCollected).toBe(false);
  });
});

describe("集成：退出登录后的跨页状态", () => {
  test("退出后详情不再记录浏览、收藏标记清除、收藏夹回到未登录态", () => {
    login();
    const detail = createPage(detailConfig);
    detail.onLoad({ questionId: "wd_noun_001" });
    detail.toggleCollection();
    expect(appConfig.globalData.studyRecord.completedQuestions).toBe(1);

    const profile = createPage(profileConfig);
    profile.onLoad();
    profile.handleLogout();

    // 详情页：收藏标记清除，再浏览不计入记录
    detail.onShow();
    expect(detail.data.isCollected).toBe(false);
    detail.loadQuestion("wd_noun_002");
    expect(appConfig.globalData.studyRecord.viewedQuestions).toEqual([]);

    // 收藏夹：回到未登录空态
    const collection = createPage(collectionConfig);
    collection.onShow();
    expect(collection.data.isLoggedIn).toBe(false);

    // 列表页：全部恢复未学习、未收藏
    const list = createPage(listConfig);
    list.onLoad({ bookId: "world-design" });
    flush();
    expect(list.data.questions.every(q => !q.isViewed && !q.isCollected)).toBe(true);
  });
});

describe("集成：页面重新显示状态不丢", () => {
  test("列表页已加载的分页数据在 onShow 后保留，仅刷新收藏/学习标记", () => {
    login();
    // wd_essay_003 是本书最后一题，在第二页，验证跨页标记刷新
    appConfig.addCollection("wd_essay_003");
    appConfig.recordView("wd_essay_003");

    const list = createPage(listConfig);
    list.onLoad({ bookId: "world-design" });
    flush();
    list.onReachBottom();
    flush();
    expect(list.data.displayQuestions).toHaveLength(35);

    // 模拟切去别的页面再回来
    list.onShow();
    expect(list.data.displayQuestions).toHaveLength(35);
    const target = list.data.displayQuestions.find(q => q.id === "wd_essay_003");
    expect(target.isCollected).toBe(true);
    expect(target.isViewed).toBe(true);
  });

  test("详情页展开答案后 onShow 不收起答案、不重载题目", () => {
    login();
    const detail = createPage(detailConfig);
    detail.onLoad({ questionId: "wd_noun_002" });
    detail.toggleAnswer();

    detail.onShow();
    expect(detail.data.question.id).toBe("wd_noun_002");
    expect(detail.data.showAnswer).toBe(true);
    expect(detail.data.currentIndex).toBe(1);
  });

  test("搜索页结果与历史在 onShow 后保留", () => {
    login();
    const search = createPage(searchConfig);
    search.onLoad();
    search.onInputChange({ detail: { value: "彩陶" } });
    search.doSearch();
    flush();

    search.onShow();
    expect(search.data.searchResults).toHaveLength(4);
    expect(search.data.searchHistory).toEqual(["彩陶"]);
  });

  test("应用重启后（新实例 + 存储恢复）学习记录与收藏不丢", () => {
    login();
    const detail = createPage(detailConfig);
    detail.loadQuestion("wd_noun_001");
    appConfig.addCollection("cc_noun_001");

    // 模拟小程序重启：globalData 重置，从存储恢复（app.js initUserInfo/initStudyRecord 逻辑）
    const savedRecord = storage.studyRecord;
    const savedUser = storage.userInfo;
    resetAppState();
    appConfig.globalData.userInfo = savedUser;
    appConfig.globalData.isLoggedIn = true;
    appConfig.globalData.studyRecord = savedRecord;

    const profile = createPage(profileConfig);
    profile.onShow();
    expect(profile.data.studyStats.completedQuestions).toBe(1);
    expect(profile.data.studyStats.collectedCount).toBe(1);

    const collection = createPage(collectionConfig);
    collection.onShow();
    expect(idsOf(collection.data.collections)).toEqual(["cc_noun_001"]);
  });
});
