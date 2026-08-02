const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    isLoggedIn: false,
    collections: [],
    filteredCollections: [],
    isLoading: true,
    
    currentBookFilter: 'all',
    currentTypeFilter: 'all',
    bookFilters: [
      { id: 'all', name: '全部' },
      { id: 'world-design', name: '世界现代设计史' },
      { id: 'chinese-craft', name: '中国工艺美术史' },
      { id: 'design-art', name: '设计艺术学概论' }
    ],
    typeFilters: [
      { id: 'all', name: '全部' },
      { id: 'noun', name: '名词解释' },
      { id: 'short', name: '简答题' },
      { id: 'essay', name: '论述题' }
    ]
  },

  onLoad() {
    this.checkLoginAndLoad()
  },

  onShow() {
    this.checkLoginAndLoad()
  },

  checkLoginAndLoad() {
    const isLoggedIn = app.globalData.isLoggedIn
    this.setData({ isLoggedIn })
    
    if (isLoggedIn) {
      this.loadCollections()
    } else {
      this.setData({ isLoading: false })
    }
  },

  handleLogin() {
    wx.navigateTo({
      url: '/pages/login/login'
    })
  },

  loadCollections() {
    this.setData({ isLoading: true })

    const collectedIds = app.globalData.studyRecord.collectedQuestions || []
    
    if (collectedIds.length === 0) {
      this.setData({
        collections: [],
        filteredCollections: [],
        isLoading: false
      })
      return
    }

    const allQuestions = [
      ...worldDesignData.questions,
      ...chineseCraftData.questions,
      ...designArtData.questions
    ]

    const collections = collectedIds
      .map(id => {
        const question = allQuestions.find(q => q.id === id)
        if (!question) return null
        
        const bookInfo = app.globalData.books.find(b => b.id === question.bookId)
        return {
          ...question,
          bookTitle: bookInfo ? bookInfo.title : '',
          isCollected: true
        }
      })
      .filter(Boolean)
      .reverse()

    this.setData({
      collections,
      filteredCollections: collections,
      isLoading: false
    })

    this.applyFilters()
  },

  applyFilters() {
    const { collections, currentBookFilter, currentTypeFilter } = this.data
    
    let filtered = [...collections]

    if (currentBookFilter !== 'all') {
      filtered = filtered.filter(q => q.bookId === currentBookFilter)
    }

    if (currentTypeFilter !== 'all') {
      filtered = filtered.filter(q => q.type === currentTypeFilter)
    }

    this.setData({ filteredCollections: filtered })
  },

  switchBookFilter(e) {
    const filter = e.currentTarget.dataset.filter
    this.setData({ currentBookFilter: filter })
    this.applyFilters()
  },

  switchTypeFilter(e) {
    const filter = e.currentTarget.dataset.filter
    this.setData({ currentTypeFilter: filter })
    this.applyFilters()
  },

  navigateToDetail(e) {
    const questionId = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/questionDetail/questionDetail?questionId=${questionId}`
    })
  },

  removeCollection(e) {
    const questionId = e.currentTarget.dataset.id
    
    wx.showModal({
      title: '确认取消',
      content: '确定要取消收藏这道题吗？',
      success: (res) => {
        if (res.confirm) {
          app.removeCollection(questionId)
          
          const collections = this.data.collections.filter(q => q.id !== questionId)
          this.setData({ collections })
          this.applyFilters()

          wx.showToast({
            title: '已取消收藏',
            icon: 'none'
          })
        }
      }
    })
  },

  clearAllCollections() {
    if (this.data.collections.length === 0) {
      wx.showToast({
        title: '收藏夹为空',
        icon: 'none'
      })
      return
    }

    wx.showModal({
      title: '确认清空',
      content: '确定要清空所有收藏吗？此操作不可恢复。',
      success: (res) => {
        if (res.confirm) {
          app.updateStudyRecord({ collectedQuestions: [] })
          
          this.setData({
            collections: [],
            filteredCollections: []
          })

          wx.showToast({
            title: '已清空收藏',
            icon: 'success'
          })
        }
      }
    })
  },

  onPullDownRefresh() {
    this.loadCollections()
    wx.stopPullDownRefresh()
  }
})
