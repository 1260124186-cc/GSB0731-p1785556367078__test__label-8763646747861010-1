const worldDesignData = require('../data/world-design.js')
const chineseCraftData = require('../data/chinese-craft.js')
const designArtData = require('../data/design-art.js')

const COLLECTION = {
  QUESTIONS: 'questions',
  USER_RECORDS: 'user_records',
  STATISTICS: 'statistics'
}

function getDatabase() {
  const app = getApp()
  if (app.globalData.cloudReady && wx.cloud) {
    return wx.cloud.database()
  }
  return null
}

async function getCloudQuestions(options = {}) {
  const db = getDatabase()
  
  if (!db) {

    return getLocalQuestions(options)
  }

  try {
    const { bookId, type, chapter, skip = 0, limit = 20 } = options

    let query = db.collection(COLLECTION.QUESTIONS)
    
    if (bookId) {
      query = query.where({ bookId })
    }
    if (type) {
      query = query.where({ type })
    }
    if (chapter) {
      query = query.where({ chapter })
    }

    const result = await query
      .skip(skip)
      .limit(limit)
      .orderBy('examFrequency', 'desc')
      .get()

    return {
      success: true,
      data: result.data,
      total: result.data.length,
      source: 'cloud'
    }
  } catch (error) {
    console.error('云端查询失败，使用本地数据:', error)
    return getLocalQuestions(options)
  }
}

function getLocalQuestions(options = {}) {
  const { bookId, type, chapter, skip = 0, limit = 20 } = options
  
  let allQuestions = []

  if (!bookId || bookId === 'world-design') {
    allQuestions = allQuestions.concat(worldDesignData.questions || [])
  }
  if (!bookId || bookId === 'chinese-craft') {
    allQuestions = allQuestions.concat(chineseCraftData.questions || [])
  }
  if (!bookId || bookId === 'design-art') {
    allQuestions = allQuestions.concat(designArtData.questions || [])
  }

  if (type) {
    allQuestions = allQuestions.filter(q => q.type === type)
  }

  if (chapter) {
    allQuestions = allQuestions.filter(q => q.chapter === chapter)
  }

  const pagedQuestions = allQuestions.slice(skip, skip + limit)

  return {
    success: true,
    data: pagedQuestions,
    total: allQuestions.length,
    source: 'local'
  }
}

async function searchQuestions(keyword, options = {}) {
  const db = getDatabase()
  
  if (!db) {
    return searchLocalQuestions(keyword, options)
  }

  try {
    const { bookId, type, skip = 0, limit = 20 } = options

    const _ = db.command
    let query = db.collection(COLLECTION.QUESTIONS).where(
      _.or([
        { question: db.RegExp({ regexp: keyword, options: 'i' }) },
        { answer: db.RegExp({ regexp: keyword, options: 'i' }) },
        { keywords: _.elemMatch(_.eq(keyword)) }
      ])
    )

    if (bookId) {
      query = query.where({ bookId })
    }
    if (type) {
      query = query.where({ type })
    }

    const result = await query.skip(skip).limit(limit).get()

    return {
      success: true,
      data: result.data,
      total: result.data.length,
      source: 'cloud'
    }
  } catch (error) {
    console.error('云端搜索失败:', error)
    return searchLocalQuestions(keyword, options)
  }
}

function searchLocalQuestions(keyword, options = {}) {
  const { bookId, type, skip = 0, limit = 20 } = options
  
  let allQuestions = [
    ...(worldDesignData.questions || []),
    ...(chineseCraftData.questions || []),
    ...(designArtData.questions || [])
  ]

  if (bookId) {
    allQuestions = allQuestions.filter(q => q.bookId === bookId)
  }

  if (type) {
    allQuestions = allQuestions.filter(q => q.type === type)
  }

  const lowerKeyword = keyword.toLowerCase()
  allQuestions = allQuestions.filter(q => {
    return (
      q.question.toLowerCase().includes(lowerKeyword) ||
      q.answer.toLowerCase().includes(lowerKeyword) ||
      (q.keywords && q.keywords.some(k => k.toLowerCase().includes(lowerKeyword)))
    )
  })

  const pagedQuestions = allQuestions.slice(skip, skip + limit)

  return {
    success: true,
    data: pagedQuestions,
    total: allQuestions.length,
    source: 'local'
  }
}

async function getQuestionById(questionId) {
  const db = getDatabase()
  
  if (!db) {
    return getLocalQuestionById(questionId)
  }

  try {
    const result = await db.collection(COLLECTION.QUESTIONS)
      .where({ id: questionId })
      .get()

    if (result.data.length > 0) {
      return { success: true, data: result.data[0], source: 'cloud' }
    }

    return getLocalQuestionById(questionId)
  } catch (error) {
    console.error('云端获取题目失败:', error)
    return getLocalQuestionById(questionId)
  }
}

function getLocalQuestionById(questionId) {
  const allQuestions = [
    ...(worldDesignData.questions || []),
    ...(chineseCraftData.questions || []),
    ...(designArtData.questions || [])
  ]

  const question = allQuestions.find(q => q.id === questionId)
  
  return {
    success: !!question,
    data: question || null,
    source: 'local'
  }
}

async function getStatistics() {
  const db = getDatabase()
  
  if (!db) {
    return getLocalStatistics()
  }

  try {

    const stats = await db.collection(COLLECTION.STATISTICS).doc('global').get()
    return { success: true, data: stats.data, source: 'cloud' }
  } catch (error) {
    console.error('获取统计失败:', error)
    return getLocalStatistics()
  }
}

function getLocalStatistics() {
  const books = [
    { id: 'world-design', data: worldDesignData },
    { id: 'chinese-craft', data: chineseCraftData },
    { id: 'design-art', data: designArtData }
  ]

  let totalQuestions = 0
  const bookStats = {}

  books.forEach(book => {
    const questions = book.data.questions || []
    totalQuestions += questions.length
    bookStats[book.id] = {
      total: questions.length,
      noun: questions.filter(q => q.type === 'noun').length,
      short: questions.filter(q => q.type === 'short').length,
      essay: questions.filter(q => q.type === 'essay').length
    }
  })

  return {
    success: true,
    data: {
      totalQuestions,
      bookStats
    },
    source: 'local'
  }
}

async function syncUserRecord(openId, record) {
  const db = getDatabase()
  
  if (!db || !openId) {
    return { success: false, message: '云数据库不可用或未登录' }
  }

  try {
    const result = await db.collection(COLLECTION.USER_RECORDS)
      .where({ openId })
      .get()

    if (result.data.length > 0) {

      await db.collection(COLLECTION.USER_RECORDS)
        .doc(result.data[0]._id)
        .update({ data: { ...record, updateTime: new Date() } })
    } else {

      await db.collection(COLLECTION.USER_RECORDS).add({
        data: {
          openId,
          ...record,
          createTime: new Date(),
          updateTime: new Date()
        }
      })
    }

    return { success: true }
  } catch (error) {
    console.error('同步学习记录失败:', error)
    return { success: false, message: error.message }
  }
}

async function getUserRecord(openId) {
  const db = getDatabase()
  
  if (!db || !openId) {
    return { success: false, data: null }
  }

  try {
    const result = await db.collection(COLLECTION.USER_RECORDS)
      .where({ openId })
      .get()

    if (result.data.length > 0) {
      return { success: true, data: result.data[0] }
    }
    return { success: true, data: null }
  } catch (error) {
    console.error('获取用户记录失败:', error)
    return { success: false, data: null }
  }
}

async function getHighFrequencyQuestions(limit = 10) {
  const db = getDatabase()
  
  if (!db) {
    return getLocalHighFrequencyQuestions(limit)
  }

  try {
    const result = await db.collection(COLLECTION.QUESTIONS)
      .orderBy('examFrequency', 'desc')
      .limit(limit)
      .get()

    return { success: true, data: result.data, source: 'cloud' }
  } catch (error) {
    return getLocalHighFrequencyQuestions(limit)
  }
}

function getLocalHighFrequencyQuestions(limit = 10) {
  const allQuestions = [
    ...(worldDesignData.questions || []),
    ...(chineseCraftData.questions || []),
    ...(designArtData.questions || [])
  ]

  const sorted = allQuestions.sort((a, b) => (b.examFrequency || 0) - (a.examFrequency || 0))
  
  return {
    success: true,
    data: sorted.slice(0, limit),
    source: 'local'
  }
}

function getRandomQuestion(options = {}) {
  const { bookId, type } = options
  
  let allQuestions = [
    ...(worldDesignData.questions || []),
    ...(chineseCraftData.questions || []),
    ...(designArtData.questions || [])
  ]

  if (bookId) {
    allQuestions = allQuestions.filter(q => q.bookId === bookId)
  }
  if (type) {
    allQuestions = allQuestions.filter(q => q.type === type)
  }

  if (allQuestions.length === 0) {
    return { success: false, data: null }
  }

  const randomIndex = Math.floor(Math.random() * allQuestions.length)
  return { success: true, data: allQuestions[randomIndex] }
}

module.exports = {

  getCloudQuestions,
  getLocalQuestions,
  searchQuestions,
  getQuestionById,
  getHighFrequencyQuestions,
  getRandomQuestion,

  getStatistics,

  syncUserRecord,
  getUserRecord,

  COLLECTION
}
