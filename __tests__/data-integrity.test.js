/* eslint-env jest */
/**
 * 题库数据完整性测试
 * 直接使用三份真实题库数据，校验字段完整性、题目 ID 规范，
 * 以及与云端数据库查询/写入所依赖字段的对齐情况。
 */
const worldDesign = require("../data/world-design.js");
const chineseCraft = require("../data/chinese-craft.js");
const designArt = require("../data/design-art.js");

const books = [
  { bookId: "world-design", title: "世界现代设计史", author: "王受之", data: worldDesign },
  { bookId: "chinese-craft", title: "中国工艺美术史", author: "田自秉", data: chineseCraft },
  { bookId: "design-art", title: "设计艺术学概论", author: "余强", data: designArt }
];

const allQuestions = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
];

const BOOK_PREFIX = { "world-design": "wd", "chinese-craft": "cc", "design-art": "da" };
const VALID_TYPES = ["noun", "short", "essay"];

// 云端 questions 集合中每道题应有的字段（initCloudData.js 原样上传本地题目）
const CLOUD_QUESTION_FIELDS = [
  "id", "bookId", "chapter", "chapterName", "type", "difficulty",
  "question", "answer", "keywords", "relatedPeople", "year", "examFrequency"
].sort();

describe("题库元信息", () => {
  test.each(books.map(b => [b.bookId, b.title, b.author, b.data]))(
    "%s 的 bookId/bookTitle/author 与题目归属一致",
    (bookId, title, author, data) => {
      expect(data.bookId).toBe(bookId);
      expect(data.bookTitle).toBe(title);
      expect(data.author).toBe(author);
      expect(Array.isArray(data.questions)).toBe(true);
      expect(data.questions.length).toBeGreaterThan(0);
      data.questions.forEach(q => {
        expect(q.bookId).toBe(bookId);
      });
    }
  );

  test("三本书题目数量锚点：35 + 34 + 28 = 97", () => {
    expect(worldDesign.questions).toHaveLength(35);
    expect(chineseCraft.questions).toHaveLength(34);
    expect(designArt.questions).toHaveLength(28);
    expect(allQuestions).toHaveLength(97);
  });

  test("三本书题型分布锚点", () => {
    const countByType = (questions, type) => questions.filter(q => q.type === type).length;
    expect(countByType(worldDesign.questions, "noun")).toBe(26);
    expect(countByType(worldDesign.questions, "short")).toBe(6);
    expect(countByType(worldDesign.questions, "essay")).toBe(3);
    expect(countByType(chineseCraft.questions, "noun")).toBe(28);
    expect(countByType(chineseCraft.questions, "short")).toBe(4);
    expect(countByType(chineseCraft.questions, "essay")).toBe(2);
    expect(countByType(designArt.questions, "noun")).toBe(22);
    expect(countByType(designArt.questions, "short")).toBe(4);
    expect(countByType(designArt.questions, "essay")).toBe(2);
  });
});

describe("题目字段完整性", () => {
  test("每道题的字段集合与云端题库结构完全一致（不多字段、不缺字段）", () => {
    allQuestions.forEach(q => {
      expect(Object.keys(q).sort()).toEqual(CLOUD_QUESTION_FIELDS);
    });
  });

  test.each(allQuestions.map(q => [q.id, q]))("%s 字段类型和取值合法", (id, q) => {
    expect(typeof q.id).toBe("string");
    expect(Object.keys(BOOK_PREFIX)).toContain(q.bookId);
    expect(Number.isInteger(q.chapter)).toBe(true);
    expect(q.chapter).toBeGreaterThanOrEqual(1);
    expect(typeof q.chapterName).toBe("string");
    expect(q.chapterName.length).toBeGreaterThan(0);
    expect(VALID_TYPES).toContain(q.type);
    expect(Number.isInteger(q.difficulty)).toBe(true);
    expect(q.difficulty).toBeGreaterThanOrEqual(1);
    expect(q.difficulty).toBeLessThanOrEqual(5);
    expect(typeof q.question).toBe("string");
    expect(q.question.length).toBeGreaterThan(0);
    expect(typeof q.answer).toBe("string");
    expect(q.answer.length).toBeGreaterThan(0);
    expect(Array.isArray(q.keywords)).toBe(true);
    expect(q.keywords.length).toBeGreaterThan(0);
    q.keywords.forEach(k => expect(typeof k).toBe("string"));
    expect(Array.isArray(q.relatedPeople)).toBe(true);
    q.relatedPeople.forEach(p => expect(typeof p).toBe("string"));
    expect(typeof q.year).toBe("string");
    expect(Number.isInteger(q.examFrequency)).toBe(true);
    expect(q.examFrequency).toBeGreaterThanOrEqual(1);
    expect(q.examFrequency).toBeLessThanOrEqual(5);
  });

  test("同一本书内 chapter 与 chapterName 的对应关系唯一", () => {
    books.forEach(({ data }) => {
      const chapterNames = {};
      data.questions.forEach(q => {
        if (chapterNames[q.chapter]) {
          expect(q.chapterName).toBe(chapterNames[q.chapter]);
        } else {
          chapterNames[q.chapter] = q.chapterName;
        }
      });
    });
  });
});

describe("题目 ID 规范", () => {
  test("97 道题 ID 全局唯一", () => {
    const ids = allQuestions.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test.each(allQuestions.map(q => [q.id, q]))("%s 符合 书前缀_题型_序号 格式", (id, q) => {
    const prefix = BOOK_PREFIX[q.bookId];
    const pattern = new RegExp("^" + prefix + "_(noun|short|essay)_\\d{3}$");
    expect(q.id).toMatch(pattern);
  });

  test.each(allQuestions.map(q => [q.id, q]))("%s 的 ID 题型段与 type 字段一致", (id, q) => {
    expect(q.id).toContain("_" + q.type + "_");
  });
});

describe("与云端查询字段对齐", () => {
  // cloudfunctions/getQuestions 与 utils/cloudApi.js 云端查询用到的字段
  test("云端 where 条件字段 bookId/type/chapter/id 在本地数据中类型正确", () => {
    allQuestions.forEach(q => {
      expect(typeof q.bookId).toBe("string");
      expect(typeof q.type).toBe("string");
      // 云端 where({ chapter }) 用的是数字，本地必须也是数字才能对上
      expect(typeof q.chapter).toBe("number");
      expect(typeof q.id).toBe("string");
    });
  });

  test("云端排序字段 examFrequency 全部为可比较的数字", () => {
    allQuestions.forEach(q => {
      expect(typeof q.examFrequency).toBe("number");
      expect(Number.isNaN(q.examFrequency)).toBe(false);
    });
  });

  test("云端搜索字段 question/answer/keywords/relatedPeople 均为字符串或字符串数组", () => {
    allQuestions.forEach(q => {
      expect(typeof q.question).toBe("string");
      expect(typeof q.answer).toBe("string");
      expect(Array.isArray(q.keywords)).toBe(true);
      expect(Array.isArray(q.relatedPeople)).toBe(true);
    });
  });

  test("模拟云端文档（叠加 _id/createTime/updateTime）后仍保留本地全部题目字段", () => {
    // initCloudData.js 用 { ...question, createTime, updateTime } 上传，
    // 云端读回时会多 _id 等系统字段，这里验证题目自身字段不丢失、不变形
    const sample = allQuestions[0];
    const cloudDoc = {
      _id: "cloud_doc_id_1",
      ...JSON.parse(JSON.stringify(sample)),
      createTime: new Date("2026-01-01T00:00:00.000Z"),
      updateTime: new Date("2026-01-01T00:00:00.000Z")
    };
    CLOUD_QUESTION_FIELDS.forEach(field => {
      expect(cloudDoc[field]).toEqual(sample[field]);
    });
    expect(cloudDoc._id).toBe("cloud_doc_id_1");
  });
});
