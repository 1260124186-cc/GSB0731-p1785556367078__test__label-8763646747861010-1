App({
  onLaunch() {
    this.initCloudEnv()

    const logs = wx.getStorageSync('logs') || []
    logs.unshift(Date.now())
    wx.setStorageSync('logs', logs)

    this.initUserInfo()
    this.initStudyRecord()
  },

  initCloudEnv() {
    const CLOUD_ENV_ID = ''
    
    if (!CLOUD_ENV_ID) {
      this.globalData.cloudReady = false
      return
    }

    if (!wx.cloud) {
      console.warn('当前微信版本不支持云开发，使用本地数据模式')
      this.globalData.cloudReady = false
      return
    }

    try {
      wx.cloud.init({
        env: CLOUD_ENV_ID,
        traceUser: true
      })
      this.globalData.cloudReady = true
    } catch (err) {
      console.warn('云开发初始化失败，使用本地数据模式', err)
      this.globalData.cloudReady = false
    }
  },

  initUserInfo() {
    const userInfo = wx.getStorageSync('userInfo')
    if (userInfo) {
      this.globalData.userInfo = userInfo
      this.globalData.isLoggedIn = true
    }
  },

  initStudyRecord() {
    const studyRecord = wx.getStorageSync('studyRecord')
    if (studyRecord) {
      this.globalData.studyRecord = studyRecord
    } else {
      const defaultRecord = {
        totalQuestions: 0,
        completedQuestions: 0,
        collectedQuestions: [],
        viewedQuestions: [],
        dailyStudy: {},
        lastStudyDate: ''
      }
      wx.setStorageSync('studyRecord', defaultRecord)
      this.globalData.studyRecord = defaultRecord
    }
  },

  updateStudyRecord(record) {
    this.globalData.studyRecord = { ...this.globalData.studyRecord, ...record }
    wx.setStorageSync('studyRecord', this.globalData.studyRecord)
  },

  addCollection(questionId) {
    const collections = this.globalData.studyRecord.collectedQuestions || []
    if (!collections.includes(questionId)) {
      collections.push(questionId)
      this.updateStudyRecord({ collectedQuestions: collections })
    }
  },

  removeCollection(questionId) {
    let collections = this.globalData.studyRecord.collectedQuestions || []
    collections = collections.filter(id => id !== questionId)
    this.updateStudyRecord({ collectedQuestions: collections })
  },

  isCollected(questionId) {
    const collections = this.globalData.studyRecord.collectedQuestions || []
    return collections.includes(questionId)
  },

  logout() {
    this.globalData.userInfo = null
    this.globalData.isLoggedIn = false
    wx.removeStorageSync('userInfo')
    
    const defaultRecord = {
      totalQuestions: 0,
      completedQuestions: 0,
      collectedQuestions: [],
      viewedQuestions: [],
      dailyStudy: {},
      lastStudyDate: ''
    }
    this.globalData.studyRecord = defaultRecord
    wx.removeStorageSync('studyRecord')
  },

  recordView(questionId) {
    const viewed = this.globalData.studyRecord.viewedQuestions || []
    if (!viewed.includes(questionId)) {
      viewed.push(questionId)
      this.updateStudyRecord({
        viewedQuestions: viewed,
        completedQuestions: viewed.length
      })
    }

    const today = new Date().toISOString().split('T')[0]
    const dailyStudy = this.globalData.studyRecord.dailyStudy || {}
    dailyStudy[today] = (dailyStudy[today] || 0) + 1
    this.updateStudyRecord({
      dailyStudy: dailyStudy,
      lastStudyDate: today
    })
  },

  globalData: {
    cloudReady: false,
    userInfo: null,
    isLoggedIn: false,
    studyRecord: {
      totalQuestions: 0,
      completedQuestions: 0,
      collectedQuestions: [],
      viewedQuestions: [],
      dailyStudy: {},
      lastStudyDate: ''
    },
    books: [
      {
        id: 'world-design',
        title: '世界现代设计史',
        author: '王受之',
        year: '2014',
        cover: '/images/book-world-design.png',
        description: '全面介绍世界现代设计的发展历程',
        color: '#1E3A5F'
      },
      {
        id: 'chinese-craft',
        title: '中国工艺美术史',
        author: '田自秉',
        year: '2014',
        cover: '/images/book-chinese-craft.png',
        description: '系统梳理中国工艺美术发展脉络',
        color: '#8B4513'
      },
      {
        id: 'design-art',
        title: '设计艺术学概论',
        author: '余强',
        year: '',
        cover: '/images/book-design-art.png',
        description: '深入探讨设计艺术学的理论体系',
        color: '#2E8B57'
      }
    ],
    questionTypes: [
      { id: 'noun', name: '名词解释', icon: '/images/icon-noun.png' },
      { id: 'short', name: '简答题', icon: '/images/icon-short.png' },
      { id: 'essay', name: '论述题', icon: '/images/icon-essay.png' }
    ]
  }
})
