const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const books = [
  {
    module: worldDesign,
    bookId: "world-design",
    title: "世界现代设计史",
    author: "王受之",
    expected: { total: 35, noun: 26, short: 6, essay: 3 },
    idPrefix: "wd_",
    chapterRange: [1, 8]
  },
  {
    module: chineseCraft,
    bookId: "chinese-craft",
    title: "中国工艺美术史",
    author: "田自秉",
    expected: { total: 34, noun: 28, short: 4, essay: 2 },
    idPrefix: "cc_",
    chapterRange: [1, 9]
  },
  {
    module: designArt,
    bookId: "design-art",
    title: "设计艺术学概论",
    author: "余强",
    expected: { total: 28, noun: 22, short: 4, essay: 2 },
    idPrefix: "da_",
    chapterRange: [1, 6]
  }
];

const REQUIRED_FIELDS = [
  "id",
  "bookId",
  "chapter",
  "chapterName",
  "type",
  "difficulty",
  "question",
  "answer",
  "keywords",
  "relatedPeople",
  "year",
  "examFrequency"
];

const VALID_TYPES = ["noun", "short", "essay"];

describe("本地题库数据完整性", () => {
  test("三本书顶层元数据正确", () => {
    books.forEach(book => {
      expect(book.module.bookId).toBe(book.bookId);
      expect(book.module.bookTitle).toBe(book.title);
      expect(book.module.author).toBe(book.author);
      expect(Array.isArray(book.module.questions)).toBe(true);
      expect(book.module.questions.length).toBeGreaterThan(0);
    });
  });

  test("每本书题目数量及题型分布与预期一致", () => {
    books.forEach(book => {
      const counts = { noun: 0, short: 0, essay: 0 };
      book.module.questions.forEach(q => {
        counts[q.type] += 1;
      });
      expect(book.module.questions.length).toBe(book.expected.total);
      expect(counts.noun).toBe(book.expected.noun);
      expect(counts.short).toBe(book.expected.short);
      expect(counts.essay).toBe(book.expected.essay);
    });
  });

  test("三本书合计 97 道题目", () => {
    const total = books.reduce((sum, b) => sum + b.module.questions.length, 0);
    expect(total).toBe(97);
  });

  test("每道题目都包含所有必要字段，且字段类型正确", () => {
    books.forEach(book => {
      book.module.questions.forEach(q => {
        REQUIRED_FIELDS.forEach(field => {
          expect(q).toHaveProperty(field);
        });

        expect(typeof q.id).toBe("string");
        expect(q.bookId).toBe(book.bookId);
        expect(typeof q.chapter).toBe("number");
        expect(typeof q.chapterName).toBe("string");
        expect(q.chapterName.length).toBeGreaterThan(0);
        expect(VALID_TYPES).toContain(q.type);
        expect(Number.isInteger(q.difficulty)).toBe(true);
        expect(q.difficulty).toBeGreaterThanOrEqual(1);
        expect(q.difficulty).toBeLessThanOrEqual(3);
        expect(typeof q.question).toBe("string");
        expect(q.question.length).toBeGreaterThan(0);
        expect(typeof q.answer).toBe("string");
        expect(q.answer.length).toBeGreaterThan(0);
        expect(Array.isArray(q.keywords)).toBe(true);
        expect(Array.isArray(q.relatedPeople)).toBe(true);
        expect(typeof q.year).toBe("string");
        expect(Number.isInteger(q.examFrequency)).toBe(true);
        expect(q.examFrequency).toBeGreaterThanOrEqual(1);
        expect(q.examFrequency).toBeLessThanOrEqual(5);
      });
    });
  });

  test("题目 ID 全局唯一，且符合各书命名前缀", () => {
    const allIds = [];
    books.forEach(book => {
      book.module.questions.forEach(q => {
        expect(q.id.startsWith(book.idPrefix)).toBe(true);
        allIds.push(q.id);
      });
    });
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  test("同一本书内同题型 ID 序号连续无缺号", () => {
    books.forEach(book => {
      VALID_TYPES.forEach(type => {
        const ids = book.module.questions
          .filter(q => q.type === type)
          .map(q => q.id)
          .sort();

        ids.forEach((id, idx) => {
          const expectedId = `${book.idPrefix}${type}_${String(idx + 1).padStart(3, "0")}`;
          expect(id).toBe(expectedId);
        });
      });
    });
  });

  test("chapter 编号在各书合理范围内，且 chapterName 与 chapter 对应", () => {
    books.forEach(book => {
      const chapterMap = {};
      book.module.questions.forEach(q => {
        expect(q.chapter).toBeGreaterThanOrEqual(book.chapterRange[0]);
        expect(q.chapter).toBeLessThanOrEqual(book.chapterRange[1]);
        if (!chapterMap[q.chapter]) {
          chapterMap[q.chapter] = q.chapterName;
        } else {
          expect(chapterMap[q.chapter]).toBe(q.chapterName);
        }
      });
    });
  });

  test("keywords 数组中的每一项都是非空字符串", () => {
    books.forEach(book => {
      book.module.questions.forEach(q => {
        q.keywords.forEach(k => {
          expect(typeof k).toBe("string");
          expect(k.length).toBeGreaterThan(0);
        });
      });
    });
  });
});
