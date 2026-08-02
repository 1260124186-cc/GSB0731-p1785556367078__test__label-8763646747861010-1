const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    keyword: '',
    searchHistory: [],
    hotKeywords: [
      '包豪斯', '工艺美术运动', '新艺术运动', '装饰艺术',
      '青铜器', '瓷器', '漆器', '设计本质',
      '现代主义', '后现代', '功能主义', '极简主义'
    ],
    searchResults: [],
    isSearching: false,
    hasSearched: false,
    
    currentBookFilter: 'all',
    currentTypeFilter: 'all',
    bookFilters: [
      { id: 'all', name: '全部书籍' },
      { id: 'world-design', name: '世界现代设计史' },
      { id: 'chinese-craft', name: '中国工艺美术史' },
      { id: 'design-art', name: '设计艺术学概论' }
    ],
    typeFilters: [
      { id: 'all', name: '全部题型' },
      { id: 'noun', name: '名词解释' },
      { id: 'short', name: '简答题' },
      { id: 'essay', name: '论述题' }
    ]
  },

  onLoad() {
    this.loadSearchHistory()
  },

  onShow() {
    if (this.data.searchResults.length > 0) {
      this.refreshCollectionStatus()
    }
  },

  loadSearchHistory() {
    const history = wx.getStorageSync('searchHistory') || []
    this.setData({ searchHistory: history })
  },

  saveSearchHistory(keyword) {
    let history = this.data.searchHistory
    history = history.filter(item => item !== keyword)
    history.unshift(keyword)
    history = history.slice(0, 10)
    
    this.setData({ searchHistory: history })
    wx.setStorageSync('searchHistory', history)
  },

  clearHistory() {
    wx.showModal({
      title: '确认清空',
      content: '确定要清空搜索历史吗？',
      success: (res) => {
        if (res.confirm) {
          this.setData({ searchHistory: [] })
          wx.removeStorageSync('searchHistory')
        }
      }
    })
  },

  onInputChange(e) {
    this.setData({
      keyword: e.detail.value
    })
  },

  clearInput() {
    this.setData({
      keyword: '',
      searchResults: [],
      hasSearched: false
    })
  },

  onHotKeywordTap(e) {
    const keyword = e.currentTarget.dataset.keyword
    this.setData({ keyword })
    this.doSearch()
  },

  onHistoryTap(e) {
    const keyword = e.currentTarget.dataset.keyword
    this.setData({ keyword })
    this.doSearch()
  },

  doSearch() {
    const keyword = this.data.keyword.trim()
    if (!keyword) {
      wx.showToast({
        title: '请输入搜索关键词',
        icon: 'none'
      })
      return
    }

    this.setData({ isSearching: true, hasSearched: true })

    this.saveSearchHistory(keyword)

    const allQuestions = [
      ...worldDesignData.questions,
      ...chineseCraftData.questions,
      ...designArtData.questions
    ]

    let results = allQuestions.filter(q => {
      const searchText = `${q.question} ${q.answer} ${(q.keywords || []).join(' ')} ${(q.relatedPeople || []).join(' ')} ${q.year || ''}`
      return searchText.toLowerCase().includes(keyword.toLowerCase())
    })

    const { currentBookFilter, currentTypeFilter } = this.data
    if (currentBookFilter !== 'all') {
      results = results.filter(q => q.bookId === currentBookFilter)
    }
    if (currentTypeFilter !== 'all') {
      results = results.filter(q => q.type === currentTypeFilter)
    }

    const collectedIds = app.globalData.studyRecord.collectedQuestions || []
    results = results.map(q => {
      const bookInfo = app.globalData.books.find(b => b.id === q.bookId)
      return {
        ...q,
        bookTitle: bookInfo ? bookInfo.title : '',
        isCollected: collectedIds.includes(q.id)
      }
    })

    setTimeout(() => {
      this.setData({
        searchResults: results,
        isSearching: false
      })
    }, 300)
  },

  switchBookFilter(e) {
    const filter = e.currentTarget.dataset.filter
    this.setData({ currentBookFilter: filter })
    if (this.data.hasSearched) {
      this.doSearch()
    }
  },

  switchTypeFilter(e) {
    const filter = e.currentTarget.dataset.filter
    this.setData({ currentTypeFilter: filter })
    if (this.data.hasSearched) {
      this.doSearch()
    }
  },

  refreshCollectionStatus() {
    const collectedIds = app.globalData.studyRecord.collectedQuestions || []
    const results = this.data.searchResults.map(q => ({
      ...q,
      isCollected: collectedIds.includes(q.id)
    }))
    this.setData({ searchResults: results })
  },

  navigateToDetail(e) {
    const questionId = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/questionDetail/questionDetail?questionId=${questionId}`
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
    const question = this.data.searchResults[index]
    const wasCollected = question.isCollected

    if (wasCollected) {
      app.removeCollection(questionId)
    } else {
      app.addCollection(questionId)
    }

    const newCollectedStatus = !wasCollected
    const searchResults = [...this.data.searchResults]
    searchResults[index].isCollected = newCollectedStatus
    this.setData({ searchResults })

    wx.showToast({
      title: newCollectedStatus ? '已收藏' : '已取消收藏',
      icon: 'none'
    })
  }
})
