const facts = require("./helpers/dataFacts");

describe("题库数据完整性 - 三本书字段与 ID", () => {
  test("三本书题目数量分别为 35 / 34 / 28，合计 97", () => {
    expect(facts.wd.questions.length).toBe(35);
    expect(facts.cc.questions.length).toBe(34);
    expect(facts.da.questions.length).toBe(28);
    expect(facts.allQuestions().length).toBe(facts.TOTAL);
  });

  test("每本书顶层元信息 bookId / bookTitle / author 完整", () => {
    Object.entries(facts.BOOKS).forEach(([bookId, meta]) => {
      expect(meta.data.bookId).toBe(bookId);
      expect(typeof meta.data.bookTitle).toBe("string");
      expect(meta.data.bookTitle.length).toBeGreaterThan(0);
      expect(typeof meta.data.author).toBe("string");
      expect(meta.data.author.length).toBeGreaterThan(0);
    });
  });

  test("所有题目都包含必需字段，且核心字段非空", () => {
    facts.allQuestions().forEach(q => {
      facts.REQUIRED_FIELDS.forEach(field => {
        expect(q[field]).toBeDefined();
      });
      expect(typeof q.id).toBe("string");
      expect(q.id.length).toBeGreaterThan(0);
      expect(q.question.trim().length).toBeGreaterThan(0);
      expect(q.answer.trim().length).toBeGreaterThan(0);
      expect(Array.isArray(q.keywords)).toBe(true);
      expect(q.keywords.length).toBeGreaterThan(0);
      expect(Array.isArray(q.relatedPeople)).toBe(true);
    });
  });

  test("题目 ID 全局唯一，共 97 个不重复", () => {
    const ids = facts.allQuestions().map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids).size).toBe(facts.TOTAL);
  });

  test("每本书的题目 ID 前缀正确，且形如 前缀_题型_序号", () => {
    const pattern = /^(wd|cc|da)_(noun|short|essay)_\d{3}$/;
    Object.entries(facts.BOOKS).forEach(([bookId, meta]) => {
      meta.data.questions.forEach(q => {
        expect(q.id.startsWith(meta.prefix)).toBe(true);
        expect(q.id).toMatch(pattern);
      });
    });
  });

  test("每道题的 bookId 与所属书籍一致", () => {
    Object.entries(facts.BOOKS).forEach(([bookId, meta]) => {
      meta.data.questions.forEach(q => {
        expect(q.bookId).toBe(bookId);
      });
    });
  });

  test("题型只能是 noun / short / essay，分布为 76 / 14 / 7", () => {
    const counts = { noun: 0, short: 0, essay: 0 };
    facts.allQuestions().forEach(q => {
      expect(facts.VALID_TYPES).toContain(q.type);
      counts[q.type] += 1;
    });
    expect(counts).toEqual(facts.TYPES);
  });

  test("difficulty 为数字，examFrequency 在 3-5 之间", () => {
    facts.allQuestions().forEach(q => {
      expect(typeof q.difficulty).toBe("number");
      expect(typeof q.examFrequency).toBe("number");
      expect(q.examFrequency).toBeGreaterThanOrEqual(3);
      expect(q.examFrequency).toBeLessThanOrEqual(5);
    });
  });

  test("chapter 为正整数，chapterName 非空，章节范围符合各书实际", () => {
    Object.entries(facts.BOOKS).forEach(([bookId, meta]) => {
      const chapters = new Set();
      meta.data.questions.forEach(q => {
        expect(Number.isInteger(q.chapter)).toBe(true);
        expect(q.chapter).toBeGreaterThan(0);
        expect(typeof q.chapterName).toBe("string");
        expect(q.chapterName.length).toBeGreaterThan(0);
        chapters.add(q.chapter);
      });
      expect([...chapters].sort((a, b) => a - b)).toEqual(meta.chapters);
    });
  });

  test("考频 >= 4 的高频题共 86 道", () => {
    const high = facts.allQuestions().filter(q => q.examFrequency >= 4);
    expect(high.length).toBe(facts.HIGH_FREQ_COUNT);
  });
});
