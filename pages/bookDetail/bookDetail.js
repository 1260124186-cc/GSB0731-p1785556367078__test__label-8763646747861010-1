const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    bookId: '',
    bookInfo: null,
    questionTypes: [],
    chapters: [],
    typeStats: {
      noun: 0,
      short: 0,
      essay: 0
    },
    studyProgress: 0,
    viewedCount: 0
  },

  onLoad(options) {
    const bookId = options.bookId
    if (bookId) {
      this.setData({ bookId })
      this.initBookData(bookId)
    }
  },

  onShow() {
    if (this.data.bookId) {
      this.updateProgress()
    }
  },

  initBookData(bookId) {
    const bookInfo = app.globalData.books.find(b => b.id === bookId)
    
    let questionsData = null
    switch (bookId) {
      case 'world-design':
        questionsData = worldDesignData
        break
      case 'chinese-craft':
        questionsData = chineseCraftData
        break
      case 'design-art':
        questionsData = designArtData
        break
    }

    if (!questionsData) {
      wx.showToast({
        title: '数据加载失败',
        icon: 'none'
      })
      return
    }

    const questions = questionsData.questions
    const typeStats = {
      noun: questions.filter(q => q.type === 'noun').length,
      short: questions.filter(q => q.type === 'short').length,
      essay: questions.filter(q => q.type === 'essay').length
    }

    const chaptersMap = new Map()
    questions.forEach(q => {
      if (!chaptersMap.has(q.chapter)) {
        chaptersMap.set(q.chapter, {
          chapter: q.chapter,
          chapterName: q.chapterName,
          count: 0
        })
      }
      chaptersMap.get(q.chapter).count++
    })
    const chapters = Array.from(chaptersMap.values()).sort((a, b) => a.chapter - b.chapter)

    const questionTypes = [
      {
        id: 'noun',
        name: '名词解释',
        icon: '📖',
        count: typeStats.noun,
        desc: '概念定义，精准记忆',
        color: '#1E3A5F'
      },
      {
        id: 'short',
        name: '简答题',
        icon: '📝',
        count: typeStats.short,
        desc: '要点归纳，条理清晰',
        color: '#2E8B57'
      },
      {
        id: 'essay',
        name: '论述题',
        icon: '📚',
        count: typeStats.essay,
        desc: '深度分析，全面展开',
        color: '#8B4513'
      }
    ]

    this.setData({
      bookInfo,
      questionTypes,
      chapters,
      typeStats
    })

    wx.setNavigationBarTitle({
      title: bookInfo.title
    })

    this.updateProgress()
  },

  updateProgress() {
    const studyRecord = app.globalData.studyRecord
    const viewedQuestions = studyRecord.viewedQuestions || []
    
    let questionsData = null
    switch (this.data.bookId) {
      case 'world-design':
        questionsData = worldDesignData
        break
      case 'chinese-craft':
        questionsData = chineseCraftData
        break
      case 'design-art':
        questionsData = designArtData
        break
    }

    if (questionsData) {
      const bookQuestionIds = questionsData.questions.map(q => q.id)
      const viewedInBook = viewedQuestions.filter(id => bookQuestionIds.includes(id))
      const viewedCount = viewedInBook.length
      const totalCount = questionsData.questions.length
      const studyProgress = totalCount > 0 ? Math.round((viewedCount / totalCount) * 100) : 0

      this.setData({
        viewedCount,
        studyProgress
      })
    }
  },

  navigateToQuestionList(e) {
    const type = e.currentTarget.dataset.type
    wx.navigateTo({
      url: `/pages/questionList/questionList?bookId=${this.data.bookId}&type=${type}`
    })
  },

  navigateToChapter(e) {
    const chapter = e.currentTarget.dataset.chapter
    wx.navigateTo({
      url: `/pages/questionList/questionList?bookId=${this.data.bookId}&chapter=${chapter}`
    })
  },

  startRandomStudy() {
    wx.navigateTo({
      url: `/pages/questionList/questionList?bookId=${this.data.bookId}&mode=random`
    })
  }
})
