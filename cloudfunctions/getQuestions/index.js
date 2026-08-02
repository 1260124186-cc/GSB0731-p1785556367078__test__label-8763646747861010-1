const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;

exports.main = async (event, context) => {
  const { action, params = {} } = event;

  try {
    switch (action) {
    case "getQuestions":
      return await getQuestions(params);
    case "searchQuestions":
      return await searchQuestions(params);
    case "getQuestionById":
      return await getQuestionById(params);
    case "getStatistics":
      return await getStatistics();
    case "getHighFrequency":
      return await getHighFrequencyQuestions(params);
    case "batchImport":
      return await batchImportQuestions(params);
    default:
      return { success: false, message: "未知操作" };
    }
  } catch (error) {
    return { success: false, message: error.message };
  }
};

async function getQuestions(params) {
  const { bookId, type, chapter, skip = 0, limit = 20 } = params;

  if (!Number.isInteger(skip) || !Number.isInteger(limit) || skip < 0 || limit <= 0 || limit > 100) {
    return { success: false, message: "分页参数不合法，skip 必须为非负整数，limit 为 1-100 的整数" };
  }

  let query = {};
  if (bookId) query.bookId = bookId;
  if (type) query.type = type;
  if (chapter) query.chapter = chapter;

  const countResult = await db.collection("questions").where(query).count();
  const total = countResult.total;

  const result = await db.collection("questions")
    .where(query)
    .skip(skip)
    .limit(limit)
    .orderBy("examFrequency", "desc")
    .orderBy("id", "asc")
    .get();

  return {
    success: true,
    data: result.data,
    total,
    hasMore: skip + limit < total
  };
}

async function searchQuestions(params) {
  const { keyword, bookId, type, skip = 0, limit = 20 } = params;

  if (!keyword) {
    return { success: false, message: "请输入搜索关键词" };
  }

  if (!Number.isInteger(skip) || !Number.isInteger(limit) || skip < 0 || limit <= 0 || limit > 100) {
    return { success: false, message: "分页参数不合法，skip 必须为非负整数，limit 为 1-100 的整数" };
  }

  const searchCondition = _.or([
    { question: db.RegExp({ regexp: keyword, options: "i" }) },
    { answer: db.RegExp({ regexp: keyword, options: "i" }) },
    { keywords: _.elemMatch(_.eq(keyword)) },
    { relatedPeople: _.elemMatch(_.eq(keyword)) }
  ]);

  const conditions = [searchCondition];
  if (bookId) conditions.push({ bookId });
  if (type) conditions.push({ type });
  const finalQuery = _.and(conditions);

  const countResult = await db.collection("questions").where(finalQuery).count();
  const total = countResult.total;

  const result = await db.collection("questions")
    .where(finalQuery)
    .skip(skip)
    .limit(limit)
    .get();

  return {
    success: true,
    data: result.data,
    total
  };
}

async function getQuestionById(params) {
  const { questionId } = params;

  if (!questionId) {
    return { success: false, message: "缺少题目ID" };
  }

  const result = await db.collection("questions")
    .where({ id: questionId })
    .get();

  if (result.data.length > 0) {
    return { success: true, data: result.data[0] };
  }

  return { success: false, message: "题目不存在" };
}

async function getStatistics() {
  const books = ["world-design", "chinese-craft", "design-art"];
  const types = ["noun", "short", "essay"];

  const stats = {
    total: 0,
    books: {}
  };

  for (const bookId of books) {
    stats.books[bookId] = { total: 0 };

    for (const type of types) {
      const result = await db.collection("questions")
        .where({ bookId, type })
        .count();

      stats.books[bookId][type] = result.total;
      stats.books[bookId].total += result.total;
    }

    stats.total += stats.books[bookId].total;
  }

  return { success: true, data: stats };
}

async function getHighFrequencyQuestions(params) {
  const { limit = 10, bookId } = params;

  let query = {};
  if (bookId) query.bookId = bookId;

  const result = await db.collection("questions")
    .where(query)
    .orderBy("examFrequency", "desc")
    .limit(limit)
    .get();

  return { success: true, data: result.data };
}

async function batchImportQuestions(params) {
  const { questions } = params;

  if (!questions || !Array.isArray(questions)) {
    return { success: false, message: "无效的题目数据" };
  }

  const results = {
    success: 0,
    failed: 0,
    errors: []
  };

  for (const question of questions) {
    try {

      const existing = await db.collection("questions")
        .where({ id: question.id })
        .get();

      if (existing.data.length > 0) {

        await db.collection("questions")
          .doc(existing.data[0]._id)
          .update({ data: { ...question, updateTime: new Date() } });
      } else {

        await db.collection("questions").add({
          data: { ...question, createTime: new Date(), updateTime: new Date() }
        });
      }
      results.success++;
    } catch (error) {
      results.failed++;
      results.errors.push({ id: question.id, error: error.message });
    }
  }

  return { success: true, data: results };
}
