const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    userInfo: null,
    isLoggedIn: false,
    books: [],
    dailyQuestion: null,
    studyStats: {
      totalQuestions: 0,
      completedQuestions: 0,
      collectedCount: 0,
      todayCount: 0
    },
    greeting: '',
    showDailyAnswer: false
  },

  onLoad() {
    this.initData()
  },

  onShow() {
    this.setData({
      userInfo: app.globalData.userInfo,
      isLoggedIn: app.globalData.isLoggedIn
    })
    this.updateStudyStats()
    this.setGreeting()
  },

  initData() {
    const books = app.globalData.books.map(book => {
      let questionCount = 0
      switch (book.id) {
        case 'world-design':
          questionCount = worldDesignData.questions.length
          break
        case 'chinese-craft':
          questionCount = chineseCraftData.questions.length
          break
        case 'design-art':
          questionCount = designArtData.questions.length
          break
      }
      return { ...book, questionCount }
    })

    this.setData({
      books,
      userInfo: app.globalData.userInfo,
      isLoggedIn: app.globalData.isLoggedIn
    })

    this.setDailyQuestion()
    this.updateStudyStats()
  },

  setGreeting() {
    const hour = new Date().getHours()
    let greeting = ''
    if (hour < 6) {
      greeting = '夜深了，注意休息'
    } else if (hour < 9) {
      greeting = '早上好，开始学习吧'
    } else if (hour < 12) {
      greeting = '上午好，继续加油'
    } else if (hour < 14) {
      greeting = '中午好，记得午休'
    } else if (hour < 18) {
      greeting = '下午好，保持专注'
    } else if (hour < 22) {
      greeting = '晚上好，学习效率最高'
    } else {
      greeting = '夜深了，早点休息'
    }
    this.setData({ greeting })
  },

  setDailyQuestion() {
    const allQuestions = [
      ...worldDesignData.questions,
      ...chineseCraftData.questions,
      ...designArtData.questions
    ]

    const today = new Date()
    const dayOfYear = Math.floor((today - new Date(today.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24))
    const index = dayOfYear % allQuestions.length

    const question = allQuestions[index]
    const book = app.globalData.books.find(b => b.id === question.bookId)

    this.setData({
      dailyQuestion: {
        ...question,
        bookTitle: book ? book.title : ''
      },
      showDailyAnswer: false
    })
  },

  updateStudyStats() {
    const studyRecord = app.globalData.studyRecord
    const today = new Date().toISOString().split('T')[0]
    
    const totalQuestions = worldDesignData.questions.length + 
                          chineseCraftData.questions.length + 
                          designArtData.questions.length

    this.setData({
      studyStats: {
        totalQuestions,
        completedQuestions: studyRecord.completedQuestions || 0,
        collectedCount: (studyRecord.collectedQuestions || []).length,
        todayCount: (studyRecord.dailyStudy || {})[today] || 0
      }
    })
  },

  navigateToBook(e) {
    const bookId = e.currentTarget.dataset.bookId
    wx.navigateTo({
      url: `/pages/bookDetail/bookDetail?bookId=${bookId}`
    })
  },

  navigateToDailyQuestion() {
    if (this.data.dailyQuestion) {
      wx.navigateTo({
        url: `/pages/questionDetail/questionDetail?questionId=${this.data.dailyQuestion.id}`
      })
    }
  },

  toggleDailyAnswer() {
    this.setData({
      showDailyAnswer: !this.data.showDailyAnswer
    })
  },

  navigateToSearch() {
    wx.switchTab({
      url: '/pages/search/search'
    })
  },

  onPullDownRefresh() {
    this.initData()
    wx.stopPullDownRefresh()
  }
})
