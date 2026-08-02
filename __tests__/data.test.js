const worldDesignData = require("../data/world-design.js");
const chineseCraftData = require("../data/chinese-craft.js");
const designArtData = require("../data/design-art.js");

const books = [
  { data: worldDesignData, bookId: "world-design", prefix: "wd", title: "世界现代设计史" },
  { data: chineseCraftData, bookId: "chinese-craft", prefix: "cc", title: "中国工艺美术史" },
  { data: designArtData, bookId: "design-art", prefix: "da", title: "设计艺术学概论" }
];

const REQUIRED_FIELDS = [
  "id", "bookId", "chapter", "chapterName", "type",
  "difficulty", "question", "answer", "keywords",
  "relatedPeople", "year", "examFrequency"
];

const VALID_TYPES = ["noun", "short", "essay"];

describe("本地题库数据结构校验", () => {
  describe.each(books)("$bookId ($title)", ({ data, bookId, prefix }) => {
    test("顶层数据包含正确的 bookId、bookTitle、questions 字段", () => {
      expect(data.bookId).toBe(bookId);
      expect(typeof data.bookTitle).toBe("string");
      expect(data.bookTitle.length).toBeGreaterThan(0);
      expect(Array.isArray(data.questions)).toBe(true);
      expect(data.questions.length).toBeGreaterThan(0);
    });

    test("每道题都包含全部必要字段", () => {
      data.questions.forEach((q) => {
        REQUIRED_FIELDS.forEach(field => {
          expect(q).toHaveProperty(field);
        });
      });
    });

    test("每道题的 bookId 与所属书籍一致", () => {
      data.questions.forEach(q => {
        expect(q.bookId).toBe(bookId);
      });
    });

    test("题目 ID 全局唯一且前缀正确", () => {
      const ids = data.questions.map(q => q.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);

      data.questions.forEach(q => {
        expect(q.id.startsWith(`${prefix}_`)).toBe(true);
      });
    });

    test("题目 ID 格式符合 {prefix}_{type}_{num}", () => {
      const idPattern = new RegExp(`^${prefix}_(noun|short|essay)_\\d{3}$`);
      data.questions.forEach(q => {
        expect(q.id).toMatch(idPattern);
      });
    });

    test("题目 type 字段值合法", () => {
      data.questions.forEach(q => {
        expect(VALID_TYPES).toContain(q.type);
      });
    });

    test("chapter 为正整数，chapterName 为非空字符串", () => {
      data.questions.forEach(q => {
        expect(Number.isInteger(q.chapter)).toBe(true);
        expect(q.chapter).toBeGreaterThanOrEqual(1);
        expect(typeof q.chapterName).toBe("string");
        expect(q.chapterName.length).toBeGreaterThan(0);
      });
    });

    test("difficulty 为 1-3 的整数", () => {
      data.questions.forEach(q => {
        expect(Number.isInteger(q.difficulty)).toBe(true);
        expect(q.difficulty).toBeGreaterThanOrEqual(1);
        expect(q.difficulty).toBeLessThanOrEqual(3);
      });
    });

    test("examFrequency 为 1-5 的整数", () => {
      data.questions.forEach(q => {
        expect(Number.isInteger(q.examFrequency)).toBe(true);
        expect(q.examFrequency).toBeGreaterThanOrEqual(1);
        expect(q.examFrequency).toBeLessThanOrEqual(5);
      });
    });

    test("question 和 answer 为非空字符串", () => {
      data.questions.forEach(q => {
        expect(typeof q.question).toBe("string");
        expect(q.question.length).toBeGreaterThan(0);
        expect(typeof q.answer).toBe("string");
        expect(q.answer.length).toBeGreaterThan(0);
      });
    });

    test("keywords 为字符串数组，relatedPeople 为数组", () => {
      data.questions.forEach(q => {
        expect(Array.isArray(q.keywords)).toBe(true);
        q.keywords.forEach(k => expect(typeof k).toBe("string"));
        expect(Array.isArray(q.relatedPeople)).toBe(true);
      });
    });

    test("year 字段为字符串类型", () => {
      data.questions.forEach(q => {
        expect(typeof q.year).toBe("string");
      });
    });

    test("每种题型（名词解释/简答/论述）至少有一道题", () => {
      VALID_TYPES.forEach(type => {
        const count = data.questions.filter(q => q.type === type).length;
        expect(count).toBeGreaterThan(0);
      });
    });

    test("同一章号对应相同的 chapterName", () => {
      const chapterMap = {};
      data.questions.forEach(q => {
        if (chapterMap[q.chapter]) {
          expect(chapterMap[q.chapter]).toBe(q.chapterName);
        } else {
          chapterMap[q.chapter] = q.chapterName;
        }
      });
    });
  });

  describe("三本书交叉校验", () => {
    test("三本书的题目 ID 全局唯一，无重复", () => {
      const allIds = [
        ...worldDesignData.questions.map(q => q.id),
        ...chineseCraftData.questions.map(q => q.id),
        ...designArtData.questions.map(q => q.id)
      ];
      const uniqueIds = new Set(allIds);
      expect(uniqueIds.size).toBe(allIds.length);
    });

    test("三本书题目总数为各书之和", () => {
      const total = worldDesignData.questions.length +
        chineseCraftData.questions.length +
        designArtData.questions.length;
      expect(total).toBeGreaterThan(0);
    });

    test("所有题目的字段结构完全一致", () => {
      const allQuestions = [
        ...worldDesignData.questions,
        ...chineseCraftData.questions,
        ...designArtData.questions
      ];
      const firstKeys = Object.keys(allQuestions[0]).sort();
      allQuestions.forEach(q => {
        const keys = Object.keys(q).sort();
        expect(keys).toEqual(firstKeys);
      });
    });

    test("所有题目 ID 前缀与所属书籍匹配", () => {
      const prefixMap = {
        "world-design": "wd",
        "chinese-craft": "cc",
        "design-art": "da"
      };
      const allQuestions = [
        ...worldDesignData.questions,
        ...chineseCraftData.questions,
        ...designArtData.questions
      ];
      allQuestions.forEach(q => {
        const expectedPrefix = prefixMap[q.bookId];
        expect(q.id.startsWith(`${expectedPrefix}_`)).toBe(true);
      });
    });
  });

  describe("数据量统计", () => {
    test("世界现代设计史题目数量正确", () => {
      expect(worldDesignData.questions.length).toBe(35);
    });

    test("中国工艺美术史题目数量正确", () => {
      expect(chineseCraftData.questions.length).toBe(34);
    });

    test("设计艺术学概论题目数量正确", () => {
      expect(designArtData.questions.length).toBe(28);
    });

    test("三本书各题型数量与实际数据一致", () => {
      const expectedCounts = {
        "world-design": { noun: 26, short: 6, essay: 3 },
        "chinese-craft": { noun: 28, short: 4, essay: 2 },
        "design-art": { noun: 22, short: 4, essay: 2 }
      };

      books.forEach(({ data, bookId }) => {
        const nounCount = data.questions.filter(q => q.type === "noun").length;
        const shortCount = data.questions.filter(q => q.type === "short").length;
        const essayCount = data.questions.filter(q => q.type === "essay").length;

        expect(nounCount).toBe(expectedCounts[bookId].noun);
        expect(shortCount).toBe(expectedCounts[bookId].short);
        expect(essayCount).toBe(expectedCounts[bookId].essay);
      });
    });
  });
});
