const {
  setupPageTest,
  makeEvent,
  resetMocks
} = require("../helpers/mockPage");

const worldDesignData = require("../../data/world-design.js");

describe("pages/questionDetail - 题目详情页状态同步", () => {
  afterEach(() => {
    resetMocks();
  });

  describe("加载题目与浏览记录", () => {
    test("登录用户加载题目时记录浏览", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);

      page.onLoad({ questionId: "wd_noun_001" });

      expect(page.data.question.id).toBe("wd_noun_001");
      expect(ctx.app.globalData.studyRecord.viewedQuestions).toContain("wd_noun_001");
      expect(ctx.app.globalData.studyRecord.completedQuestions).toBe(1);
    });

    test("重复打开同一题目不重复累计浏览记录", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);

      page.onLoad({ questionId: "wd_noun_001" });
      page.onLoad({ questionId: "wd_noun_001" });
      page.onLoad({ questionId: "wd_noun_001" });

      const viewed = ctx.app.globalData.studyRecord.viewedQuestions;
      expect(viewed.filter(id => id === "wd_noun_001")).toHaveLength(1);
      expect(ctx.app.globalData.studyRecord.completedQuestions).toBe(1);
    });

    test("未登录用户加载题目不记录浏览", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);

      page.onLoad({ questionId: "wd_noun_001" });

      expect(ctx.app.globalData.studyRecord.viewedQuestions).toEqual([]);
      expect(ctx.app.globalData.studyRecord.completedQuestions).toBe(0);
    });

    test("加载不存在的题目显示提示并返回", () => {
      jest.useFakeTimers();
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);

      page.onLoad({ questionId: "nonexistent_id" });

      expect(ctx.wx.showToast).toHaveBeenCalled();
      jest.advanceTimersByTime(1500);
      expect(ctx.wx.navigateBack).toHaveBeenCalled();
      jest.useRealTimers();
    });

    test("每日学习数量在同一天累加", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);

      page.loadQuestion("wd_noun_001");
      page.loadQuestion("wd_noun_002");
      page.loadQuestion("wd_noun_003");

      const today = new Date().toISOString().split("T")[0];
      expect(ctx.app.globalData.studyRecord.dailyStudy[today]).toBe(3);
      expect(ctx.app.globalData.studyRecord.lastStudyDate).toBe(today);
    });
  });

  describe("上下题跳转", () => {
    let ctx;
    let page;

    beforeEach(() => {
      ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      page = ctx.createInstance(config);
    });

    test("加载题目时计算上一题和下一题", () => {
      page.onLoad({ questionId: "wd_noun_002" });

      expect(page.data.prevQuestion).not.toBeNull();
      expect(page.data.prevQuestion.id).toBe("wd_noun_001");
      expect(page.data.nextQuestion).not.toBeNull();
      expect(page.data.nextQuestion.id).toBe("wd_noun_003");
    });

    test("第一题无上一题", () => {
      page.onLoad({ questionId: "wd_noun_001" });
      expect(page.data.prevQuestion).toBeNull();
      expect(page.data.nextQuestion).not.toBeNull();
    });

    test("goNext 跳转到下一题", () => {
      page.onLoad({ questionId: "wd_noun_001" });
      page.goNext();

      expect(page.data.question.id).toBe("wd_noun_002");
      expect(page.data.prevQuestion.id).toBe("wd_noun_001");
    });

    test("goPrev 跳转到上一题", () => {
      page.onLoad({ questionId: "wd_noun_003" });
      page.goPrev();

      expect(page.data.question.id).toBe("wd_noun_002");
    });

    test("最后一题无下一题", () => {
      const essayQuestions = worldDesignData.questions.filter(q => q.type === "essay");
      const lastEssay = essayQuestions[essayQuestions.length - 1];

      page.onLoad({ questionId: lastEssay.id });

      expect(page.data.nextQuestion).toBeNull();
    });

    test("上下题跳转浏览不同题目不重复累计", () => {
      page.onLoad({ questionId: "wd_noun_001" });
      page.goNext();
      page.goNext();

      const viewed = ctx.app.globalData.studyRecord.viewedQuestions;
      expect(viewed).toContain("wd_noun_001");
      expect(viewed).toContain("wd_noun_002");
      expect(viewed).toContain("wd_noun_003");
      expect(viewed.length).toBe(3);
    });

    test("totalCount 为同书同题型题目总数", () => {
      page.onLoad({ questionId: "wd_noun_001" });
      const nounCount = worldDesignData.questions.filter(q => q.type === "noun").length;
      expect(page.data.totalCount).toBe(nounCount);
    });
  });

  describe("收藏功能", () => {
    test("未登录时点击收藏弹出登录提示", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = false;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      page.toggleCollection();

      expect(ctx.wx.showModal).toHaveBeenCalled();
    });

    test("登录后收藏题目状态更新", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      page.toggleCollection();

      expect(page.data.isCollected).toBe(true);
      expect(ctx.app.globalData.studyRecord.collectedQuestions).toContain("wd_noun_001");
      expect(ctx.wx.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "已收藏" })
      );
    });

    test("重复收藏不产生重复数据", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      page.toggleCollection();
      page.toggleCollection();
      page.toggleCollection();

      const collected = ctx.app.globalData.studyRecord.collectedQuestions;
      expect(collected.filter(id => id === "wd_noun_001")).toHaveLength(1);
    });

    test("取消收藏后状态更新", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      page.toggleCollection();
      expect(page.data.isCollected).toBe(true);

      page.toggleCollection();
      expect(page.data.isCollected).toBe(false);
      expect(
        ctx.app.globalData.studyRecord.collectedQuestions
      ).not.toContain("wd_noun_001");
    });
  });

  describe("onShow 状态同步", () => {
    test("页面重新显示时同步收藏状态", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });
      expect(page.data.isCollected).toBe(false);

      ctx.app.addCollection("wd_noun_001");
      page.onShow();

      expect(page.data.isCollected).toBe(true);
    });

    test("未登录时 onShow 将 isCollected 设为 false", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });
      page.setData({ isCollected: true });

      ctx.app.globalData.isLoggedIn = false;
      page.onShow();

      expect(page.data.isCollected).toBe(false);
    });

    test("登录状态变化后 onShow 同步 isLoggedIn", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      expect(page.data.isLoggedIn).toBe(false);

      ctx.app.globalData.isLoggedIn = true;
      page.onShow();
      expect(page.data.isLoggedIn).toBe(true);
    });
  });

  describe("答案显示与复制", () => {
    test("toggleAnswer 切换答案显示", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      expect(page.data.showAnswer).toBe(false);
      page.toggleAnswer();
      expect(page.data.showAnswer).toBe(true);
      page.toggleAnswer();
      expect(page.data.showAnswer).toBe(false);
    });

    test("copyAnswer 复制答案到剪贴板", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      page.copyAnswer();

      expect(ctx.wx.setClipboardData).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.stringContaining("工艺美术运动")
        })
      );
    });
  });

  describe("相关题目", () => {
    test("加载题目时返回同章节或关键词相关的题目", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      expect(Array.isArray(page.data.relatedQuestions)).toBe(true);
      expect(page.data.relatedQuestions.length).toBeLessThanOrEqual(5);
      page.data.relatedQuestions.forEach(q => {
        expect(q.id).not.toBe("wd_noun_001");
      });
    });

    test("点击相关题目加载该题目", () => {
      const ctx = setupPageTest();
      ctx.app.globalData.isLoggedIn = true;
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      const related = page.data.relatedQuestions[0];
      page.navigateToRelated(makeEvent({ id: related.id }));

      expect(page.data.question.id).toBe(related.id);
    });
  });

  describe("分享", () => {
    test("onShareAppMessage 返回分享信息", () => {
      const ctx = setupPageTest();
      const config = ctx.loadPage("pages/questionDetail/questionDetail.js");
      const page = ctx.createInstance(config);
      page.onLoad({ questionId: "wd_noun_001" });

      const share = page.onShareAppMessage();
      expect(share.title).toContain("工艺美术运动");
      expect(share.path).toContain("questionId=wd_noun_001");
    });
  });
});
