const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

exports.main = async (event, context) => {
  const { action, params = {} } = event;
  const wxContext = cloud.getWXContext();
  const openId = wxContext.OPENID;

  try {
    switch (action) {
    case "getRecord":
      return await getUserRecord(openId);
    case "syncRecord":
      return await syncUserRecord(openId, params);
    case "addCollection":
      return await addCollection(openId, params);
    case "removeCollection":
      return await removeCollection(openId, params);
    case "recordView":
      return await recordView(openId, params);
    case "getCollections":
      return await getCollections(openId, params);
    default:
      return { success: false, message: "未知操作" };
    }
  } catch (error) {
    return { success: false, message: error.message };
  }
};

async function getUserRecord(openId) {
  const result = await db.collection("user_records")
    .where({ openId })
    .get();

  if (result.data.length > 0) {
    return { success: true, data: result.data[0] };
  }

  const defaultRecord = {
    openId,
    totalQuestions: 0,
    completedQuestions: 0,
    collectedQuestions: [],
    viewedQuestions: [],
    dailyStudy: {},
    lastStudyDate: "",
    createTime: new Date(),
    updateTime: new Date()
  };

  await db.collection("user_records").add({ data: defaultRecord });

  return { success: true, data: defaultRecord };
}

async function syncUserRecord(openId, params) {
  const { record } = params;

  const existing = await db.collection("user_records")
    .where({ openId })
    .get();

  if (existing.data.length > 0) {
    await db.collection("user_records")
      .doc(existing.data[0]._id)
      .update({
        data: {
          ...record,
          updateTime: new Date()
        }
      });
  } else {
    await db.collection("user_records").add({
      data: {
        openId,
        ...record,
        createTime: new Date(),
        updateTime: new Date()
      }
    });
  }

  return { success: true };
}

async function addCollection(openId, params) {
  const { questionId } = params;

  if (!questionId) {
    return { success: false, message: "缺少题目ID" };
  }

  const _ = db.command;
  const result = await db.collection("user_records")
    .where({ openId })
    .get();

  if (result.data.length > 0) {
    const collections = result.data[0].collectedQuestions || [];
    if (!collections.includes(questionId)) {
      await db.collection("user_records")
        .doc(result.data[0]._id)
        .update({
          data: {
            collectedQuestions: _.push(questionId),
            updateTime: new Date()
          }
        });
    }
  } else {
    await db.collection("user_records").add({
      data: {
        openId,
        collectedQuestions: [questionId],
        viewedQuestions: [],
        dailyStudy: {},
        createTime: new Date(),
        updateTime: new Date()
      }
    });
  }

  return { success: true };
}

async function removeCollection(openId, params) {
  const { questionId } = params;

  if (!questionId) {
    return { success: false, message: "缺少题目ID" };
  }

  const _ = db.command;
  const result = await db.collection("user_records")
    .where({ openId })
    .get();

  if (result.data.length > 0) {
    const collections = result.data[0].collectedQuestions || [];
    const newCollections = collections.filter(id => id !== questionId);

    await db.collection("user_records")
      .doc(result.data[0]._id)
      .update({
        data: {
          collectedQuestions: newCollections,
          updateTime: new Date()
        }
      });
  }

  return { success: true };
}

async function recordView(openId, params) {
  const { questionId } = params;

  if (!questionId) {
    return { success: false, message: "缺少题目ID" };
  }

  const _ = db.command;
  const today = new Date().toISOString().split("T")[0];

  const result = await db.collection("user_records")
    .where({ openId })
    .get();

  if (result.data.length > 0) {
    const record = result.data[0];
    const viewed = record.viewedQuestions || [];
    const dailyStudy = { ...(record.dailyStudy || {}) };
    const alreadyViewed = viewed.includes(questionId);

    dailyStudy[today] = (dailyStudy[today] || 0) + 1;

    const updateData = {
      dailyStudy,
      lastStudyDate: today,
      updateTime: new Date()
    };
    if (!alreadyViewed) {
      updateData.viewedQuestions = _.push(questionId);
      updateData.completedQuestions = viewed.length + 1;
    }

    await db.collection("user_records")
      .doc(record._id)
      .update({ data: updateData });
  } else {
    const dailyStudy = { [today]: 1 };

    await db.collection("user_records").add({
      data: {
        openId,
        collectedQuestions: [],
        viewedQuestions: [questionId],
        completedQuestions: 1,
        dailyStudy,
        lastStudyDate: today,
        createTime: new Date(),
        updateTime: new Date()
      }
    });
  }

  return { success: true };
}

async function getCollections(openId, params) {
  const { skip = 0, limit = 20 } = params;

  const result = await db.collection("user_records")
    .where({ openId })
    .get();

  if (result.data.length === 0) {
    return { success: true, data: [], total: 0 };
  }

  const collectedIds = result.data[0].collectedQuestions || [];

  if (collectedIds.length === 0) {
    return { success: true, data: [], total: 0 };
  }

  const pagedIds = collectedIds.slice(skip, skip + limit);
  if (pagedIds.length === 0) {
    return { success: true, data: [], total: collectedIds.length };
  }

  const _ = db.command;
  const questions = await db.collection("questions")
    .where({ id: _.in(pagedIds) })
    .get();

  return {
    success: true,
    data: questions.data,
    total: collectedIds.length
  };
}
