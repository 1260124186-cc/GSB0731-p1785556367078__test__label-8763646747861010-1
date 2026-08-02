const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    bookId: '',
    type: '',
    chapter: null,
    mode: 'normal',
    bookInfo: null,
    questions: [],
    filteredQuestions: [],
    displayQuestions: [],

    currentFilter: 'all',
    filterOptions: [
      { id: 'all', name: '全部' },
      { id: 'unread', name: '未学习' },
      { id: 'collected', name: '已收藏' }
    ],

    pageSize: 20,
    currentPage: 1,
    hasMore: true,
    isLoading: false,

    pageTitle: '题目列表'
  },

  onLoad(options) {
    const { bookId, type, chapter, mode } = options

    this.setData({
      bookId: bookId || '',
      type: type || '',
      chapter: chapter ? parseInt(chapter) : null,
      mode: mode || 'normal'
    })

    this.initData()
  },

  onShow() {
    if (this.data.questions.length === 0) {
      this.initData()
    } else {
      this.refreshCollectionStatus()
    }
  },

  initData() {
    const { bookId, type, chapter, mode } = this.data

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

    let questions = [...questionsData.questions]
    let pageTitle = bookInfo ? bookInfo.title : '题目列表'

    if (type) {
      questions = questions.filter(q => q.type === type)
      const typeNames = { noun: '名词解释', short: '简答题', essay: '论述题' }
      pageTitle = typeNames[type] || pageTitle
    }

    if (chapter) {
      questions = questions.filter(q => q.chapter === chapter)
      const chapterInfo = questions[0]
      if (chapterInfo) {
        pageTitle = `第${chapter}章`
      }
    }

    if (mode === 'random') {
      questions = this.shuffleArray(questions)
      pageTitle = '随机练习'
    }

    const collectedIds = app.globalData.studyRecord.collectedQuestions || []
    const viewedIds = app.globalData.studyRecord.viewedQuestions || []
    questions = questions.map(q => ({
      ...q,
      isCollected: collectedIds.includes(q.id),
      isViewed: viewedIds.includes(q.id)
    }))

    this.setData({
      bookInfo,
      questions,
      filteredQuestions: questions,
      pageTitle
    })

    wx.setNavigationBarTitle({
      title: pageTitle
    })

    this.loadMore()
  },

  shuffleArray(array) {
    const newArray = [...array]
    for (let i = newArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [newArray[i], newArray[j]] = [newArray[j], newArray[i]]
    }
    return newArray
  },

  refreshCollectionStatus() {
    const collectedIds = app.globalData.studyRecord.collectedQuestions || []
    const viewedIds = app.globalData.studyRecord.viewedQuestions || []

    const questions = this.data.questions.map(q => ({
      ...q,
      isCollected: collectedIds.includes(q.id),
      isViewed: viewedIds.includes(q.id)
    }))

    const displayQuestions = this.data.displayQuestions.map(q => ({
      ...q,
      isCollected: collectedIds.includes(q.id),
      isViewed: viewedIds.includes(q.id)
    }))

    this.setData({ questions, displayQuestions })
  },

  switchFilter(e) {
    const filter = e.currentTarget.dataset.filter
    this.setData({
      currentFilter: filter,
      currentPage: 1,
      displayQuestions: [],
      hasMore: true
    })
    this.applyFilter()
    this.loadMore()
  },

  applyFilter() {
    const { questions, currentFilter } = this.data
    let filtered = [...questions]

    switch (currentFilter) {
      case 'unread':
        filtered = questions.filter(q => !q.isViewed)
        break
      case 'collected':
        filtered = questions.filter(q => q.isCollected)
        break
    }

    this.setData({
      filteredQuestions: filtered,
      currentPage: 1,
      displayQuestions: [],
      hasMore: true
    })
  },

  loadMore() {
    if (this.data.isLoading || !this.data.hasMore) return

    this.setData({ isLoading: true })

    const { filteredQuestions, displayQuestions, pageSize, currentPage } = this.data
    const start = (currentPage - 1) * pageSize
    const end = start + pageSize
    const newQuestions = filteredQuestions.slice(start, end)

    setTimeout(() => {
      this.setData({
        displayQuestions: [...displayQuestions, ...newQuestions],
        currentPage: currentPage + 1,
        hasMore: end < filteredQuestions.length,
        isLoading: false
      })
    }, 300)
  },

  navigateToDetail(e) {
    const questionId = e.currentTarget.dataset.id
    const index = e.currentTarget.dataset.index
    wx.navigateTo({
      url: `/pages/questionDetail/questionDetail?questionId=${questionId}&listIndex=${index}`
    })
  },

  toggleCollection(e) {
    if (!app.globalData.isLoggedIn) {
      wx.showModal({
        title: '提示',
        content: '登录后可使用收藏功能，是否立即登录？',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) {
            wx.navigateTo({
              url: '/pages/login/login'
            })
          }
        }
      })
      return
    }

    const questionId = e.currentTarget.dataset.id
    const index = e.currentTarget.dataset.index
    const question = this.data.displayQuestions[index]
    const wasCollected = question.isCollected

    if (wasCollected) {
      app.removeCollection(questionId)
    } else {
      app.addCollection(questionId)
    }

    const newCollectedStatus = !wasCollected

    const displayQuestions = [...this.data.displayQuestions]
    displayQuestions[index].isCollected = newCollectedStatus

    const questions = this.data.questions.map(q => {
      if (q.id === questionId) {
        return { ...q, isCollected: newCollectedStatus }
      }
      return q
    })

    this.setData({ displayQuestions, questions })

    wx.showToast({
      title: newCollectedStatus ? '已收藏' : '已取消收藏',
      icon: 'none'
    })
  },

  onReachBottom() {
    this.loadMore()
  },

  onPullDownRefresh() {
    this.setData({
      currentPage: 1,
      displayQuestions: [],
      hasMore: true
    })
    this.initData()
    wx.stopPullDownRefresh()
  }
})
