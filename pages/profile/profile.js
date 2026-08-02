const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    userInfo: null,
    isLoggedIn: false,
    studyStats: {
      totalQuestions: 0,
      completedQuestions: 0,
      collectedCount: 0,
      studyDays: 0,
      todayCount: 0
    },
    bookProgress: [],
    menuItems: [
      {
        id: 'collection',
        icon: '⭐',
        title: '我的收藏',
        desc: '收藏的重点题目',
        url: '/pages/collection/collection'
      },
      {
        id: 'history',
        icon: '📚',
        title: '学习记录',
        desc: '查看学习历史',
        action: 'showHistory'
      },
      {
        id: 'feedback',
        icon: '💬',
        title: '意见反馈',
        desc: '帮助我们改进',
        action: 'showFeedback'
      },
      {
        id: 'about',
        icon: 'ℹ️',
        title: '关于我们',
        desc: '了解更多信息',
        action: 'showAbout'
      }
    ]
  },

  onLoad() {
    this.initData()
  },

  onShow() {
    this.initData()
  },

  initData() {
    const userInfo = app.globalData.userInfo
    const isLoggedIn = app.globalData.isLoggedIn

    this.setData({
      userInfo,
      isLoggedIn
    })

    this.updateStats()
    this.calculateBookProgress()
  },

  updateStats() {
    const studyRecord = app.globalData.studyRecord
    const today = new Date().toISOString().split('T')[0]
    
    const totalQuestions = worldDesignData.questions.length + 
                          chineseCraftData.questions.length + 
                          designArtData.questions.length

    const dailyStudy = studyRecord.dailyStudy || {}
    const studyDays = Object.keys(dailyStudy).length

    this.setData({
      studyStats: {
        totalQuestions,
        completedQuestions: studyRecord.completedQuestions || 0,
        collectedCount: (studyRecord.collectedQuestions || []).length,
        studyDays,
        todayCount: dailyStudy[today] || 0
      }
    })
  },

  calculateBookProgress() {
    const studyRecord = app.globalData.studyRecord
    const viewedQuestions = studyRecord.viewedQuestions || []
    
    const books = app.globalData.books
    const bookProgress = books.map(book => {
      let questionsData = null
      switch (book.id) {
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

      if (!questionsData) return null

      const totalCount = questionsData.questions.length
      const viewedInBook = viewedQuestions.filter(id => 
        questionsData.questions.some(q => q.id === id)
      )
      const viewedCount = viewedInBook.length
      const progress = totalCount > 0 ? Math.round((viewedCount / totalCount) * 100) : 0

      return {
        ...book,
        totalCount,
        viewedCount,
        progress
      }
    }).filter(Boolean)

    this.setData({ bookProgress })
  },

  handleMenuClick(e) {
    const item = e.currentTarget.dataset.item
    
    if (item.url) {
      wx.navigateTo({
        url: item.url
      })
    } else if (item.action) {
      this[item.action]()
    }
  },

  showHistory() {
    const studyRecord = app.globalData.studyRecord
    const dailyStudy = studyRecord.dailyStudy || {}
    
    let historyText = '最近7天学习记录：\n\n'
    const dates = Object.keys(dailyStudy).sort().reverse().slice(0, 7)
    
    if (dates.length === 0) {
      historyText = '暂无学习记录，开始学习吧！'
    } else {
      dates.forEach(date => {
        historyText += `${date}：${dailyStudy[date]} 道题\n`
      })
    }

    wx.showModal({
      title: '学习记录',
      content: historyText,
      showCancel: false,
      confirmText: '知道了'
    })
  },

  showFeedback() {
    wx.showModal({
      title: '意见反馈',
      content: '如有任何建议或问题，欢迎通过以下方式反馈：\n\n1. 微信搜索公众号反馈\n2. 直接在小程序内留言\n\n感谢您的支持！',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  showAbout() {
    wx.showModal({
      title: '关于我们',
      content: '设计考研题库 v1.0.0\n\n专为设计类考研学生打造的复习工具，涵盖《世界现代设计史》《中国工艺美术史》《设计艺术学概论》三大核心教材。\n\n祝各位考研顺利，成功上岸！',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  handleLogin() {
    wx.navigateTo({
      url: '/pages/login/login'
    })
  },

  handleLogout() {
    wx.showModal({
      title: '确认退出',
      content: '确定要退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          app.logout()
          this.initData()
          wx.showToast({
            title: '已退出登录',
            icon: 'success'
          })
        }
      }
    })
  },

  clearStudyRecord() {
    wx.showModal({
      title: '确认清除',
      content: '确定要清除所有学习记录吗？此操作不可恢复。',
      success: (res) => {
        if (res.confirm) {
          const defaultRecord = {
            totalQuestions: 0,
            completedQuestions: 0,
            collectedQuestions: [],
            viewedQuestions: [],
            dailyStudy: {},
            lastStudyDate: ''
          }
          app.globalData.studyRecord = defaultRecord
          wx.setStorageSync('studyRecord', defaultRecord)
          
          this.updateStats()
          this.calculateBookProgress()
          
          wx.showToast({
            title: '已清除',
            icon: 'success'
          })
        }
      }
    })
  },

  onShareAppMessage() {
    return {
      title: '设计考研题库 - 助力设计学子上岸',
      path: '/pages/index/index'
    }
  }
})
