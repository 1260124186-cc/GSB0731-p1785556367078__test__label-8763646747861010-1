const app = getApp()

const worldDesignData = require('../data/world-design.js')
const chineseCraftData = require('../data/chinese-craft.js')
const designArtData = require('../data/design-art.js')

const getAllQuestions = () => {
  return [
    ...worldDesignData.questions,
    ...chineseCraftData.questions,
    ...designArtData.questions
  ]
}

const getQuestionsByBook = (bookId) => {
  switch (bookId) {
    case 'world-design':
      return worldDesignData.questions
    case 'chinese-craft':
      return chineseCraftData.questions
    case 'design-art':
      return designArtData.questions
    default:
      return []
  }
}

const getQuestionsByType = (bookId, type) => {
  const questions = getQuestionsByBook(bookId)
  if (!type) return questions
  return questions.filter(q => q.type === type)
}

const getQuestionsByChapter = (bookId, chapter) => {
  const questions = getQuestionsByBook(bookId)
  if (!chapter) return questions
  return questions.filter(q => q.chapter === chapter)
}

const getQuestionById = (questionId) => {
  const allQuestions = getAllQuestions()
  return allQuestions.find(q => q.id === questionId) || null
}

const searchQuestions = (keyword, filters = {}) => {
  let results = getAllQuestions()

  if (keyword) {
    const lowerKeyword = keyword.toLowerCase()
    results = results.filter(q => {
      const searchText = `${q.question} ${q.answer} ${(q.keywords || []).join(' ')} ${(q.relatedPeople || []).join(' ')} ${q.year || ''}`
      return searchText.toLowerCase().includes(lowerKeyword)
    })
  }

  if (filters.bookId && filters.bookId !== 'all') {
    results = results.filter(q => q.bookId === filters.bookId)
  }

  if (filters.type && filters.type !== 'all') {
    results = results.filter(q => q.type === filters.type)
  }

  if (filters.difficulty) {
    results = results.filter(q => q.difficulty === filters.difficulty)
  }

  return results
}

const getDailyQuestion = () => {
  const allQuestions = getAllQuestions()
  const today = new Date()
  const dayOfYear = Math.floor((today - new Date(today.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24))
  const index = dayOfYear % allQuestions.length
  return allQuestions[index]
}

const getRandomQuestions = (count = 10, filters = {}) => {
  let questions = getAllQuestions()

  if (filters.bookId) {
    questions = questions.filter(q => q.bookId === filters.bookId)
  }
  if (filters.type) {
    questions = questions.filter(q => q.type === filters.type)
  }

  const shuffled = [...questions].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, count)
}

const getHighFrequencyQuestions = (count = 20) => {
  const allQuestions = getAllQuestions()
  return allQuestions
    .filter(q => q.examFrequency >= 4)
    .sort((a, b) => b.examFrequency - a.examFrequency)
    .slice(0, count)
}

const getCollectedQuestions = () => {
  const studyRecord = app.globalData.studyRecord
  const collectedIds = studyRecord.collectedQuestions || []
  const allQuestions = getAllQuestions()

  return collectedIds
    .map(id => allQuestions.find(q => q.id === id))
    .filter(Boolean)
    .reverse()
}

const getViewedQuestions = () => {
  const studyRecord = app.globalData.studyRecord
  const viewedIds = studyRecord.viewedQuestions || []
  const allQuestions = getAllQuestions()

  return viewedIds
    .map(id => allQuestions.find(q => q.id === id))
    .filter(Boolean)
}

const getStatistics = () => {
  const studyRecord = app.globalData.studyRecord
  const allQuestions = getAllQuestions()
  const today = new Date().toISOString().split('T')[0]

  return {
    totalQuestions: allQuestions.length,
    completedQuestions: studyRecord.completedQuestions || 0,
    collectedCount: (studyRecord.collectedQuestions || []).length,
    studyDays: Object.keys(studyRecord.dailyStudy || {}).length,
    todayCount: (studyRecord.dailyStudy || {})[today] || 0,
    bookStats: [
      {
        bookId: 'world-design',
        title: '世界现代设计史',
        total: worldDesignData.questions.length,
        completed: (studyRecord.viewedQuestions || []).filter(id =>
          worldDesignData.questions.some(q => q.id === id)
        ).length
      },
      {
        bookId: 'chinese-craft',
        title: '中国工艺美术史',
        total: chineseCraftData.questions.length,
        completed: (studyRecord.viewedQuestions || []).filter(id =>
          chineseCraftData.questions.some(q => q.id === id)
        ).length
      },
      {
        bookId: 'design-art',
        title: '设计艺术学概论',
        total: designArtData.questions.length,
        completed: (studyRecord.viewedQuestions || []).filter(id =>
          designArtData.questions.some(q => q.id === id)
        ).length
      }
    ]
  }
}

const setStorage = (key, value) => {
  try {
    wx.setStorageSync(key, value)
  } catch (e) {
    console.error('存储失败', e)
  }
}

const getStorage = (key, defaultValue = null) => {
  try {
    const value = wx.getStorageSync(key)
    return value !== '' ? value : defaultValue
  } catch (e) {
    console.error('读取失败', e)
    return defaultValue
  }
}

const removeStorage = (key) => {
  try {
    wx.removeStorageSync(key)
  } catch (e) {
    console.error('删除失败', e)
  }
}

module.exports = {
  getAllQuestions,
  getQuestionsByBook,
  getQuestionsByType,
  getQuestionsByChapter,
  getQuestionById,
  searchQuestions,
  getDailyQuestion,
  getRandomQuestions,
  getHighFrequencyQuestions,
  getCollectedQuestions,
  getViewedQuestions,
  getStatistics,
  setStorage,
  getStorage,
  removeStorage
}
