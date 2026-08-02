function createWxMock() {
  const storage = {}
  const wx = {
    getStorageSync: jest.fn(key =>
      Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : ''
    ),
    setStorageSync: jest.fn((key, value) => {
      storage[key] = value
    }),
    removeStorageSync: jest.fn(key => {
      delete storage[key]
    }),
    cloud: undefined,
    showLoading: jest.fn(),
    hideLoading: jest.fn(),
    showToast: jest.fn(),
    showModal: jest.fn(({ success }) => success && success({ confirm: true, cancel: false })),
    navigateTo: jest.fn(),
    switchTab: jest.fn(),
    redirectTo: jest.fn(),
    navigateBack: jest.fn(),
    setNavigationBarTitle: jest.fn(),
    stopPullDownRefresh: jest.fn(),
    setClipboardData: jest.fn(({ success }) => success && success()),
    getUserProfile: jest.fn()
  }
  return { wx, storage }
}

function createAppInstance() {
  return {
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
    },

    initCloudEnv() {
      this.globalData.cloudReady = false
    },
    initUserInfo() {
      const userInfo = this.globalData.userInfo
      if (userInfo) {
        this.globalData.isLoggedIn = true
      }
    },
    initStudyRecord() {
      if (!this.globalData.studyRecord) {
        this.globalData.studyRecord = {
          totalQuestions: 0,
          completedQuestions: 0,
          collectedQuestions: [],
          viewedQuestions: [],
          dailyStudy: {},
          lastStudyDate: ''
        }
      }
    },
    updateStudyRecord(record) {
      this.globalData.studyRecord = { ...this.globalData.studyRecord, ...record }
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
      this.globalData.studyRecord = {
        totalQuestions: 0,
        completedQuestions: 0,
        collectedQuestions: [],
        viewedQuestions: [],
        dailyStudy: {},
        lastStudyDate: ''
      }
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
    }
  }
}

function installPageRuntime({ app, wx, getCurrentPagesImpl } = {}) {
  const appInstance = app || createAppInstance()
  let pageConfig = null

  global.App = config => config
  global.getApp = () => appInstance
  global.Page = config => {
    pageConfig = config
    return config
  }
  global.getCurrentPages =
    getCurrentPagesImpl ||
    (() => [])

  if (wx) {
    global.wx = wx
  }

  return {
    app: appInstance,
    getConfig: () => pageConfig,
    loadPage(pagePath) {
      pageConfig = null
      jest.isolateModules(() => {
        require(pagePath)
      })
      return this.createPageInstance()
    },
    createPageInstance(initialData) {
      if (!pageConfig) {
        throw new Error('Page not registered; call loadPage first')
      }
      const instance = {
        data: JSON.parse(JSON.stringify(pageConfig.data || {})),
        setData(patch) {
          Object.keys(patch).forEach(key => {
            this.data[key] = patch[key]
          })
        },
        ...pageConfig
      }
      if (initialData) {
        instance.setData(initialData)
      }
      return instance
    }
  }
}

module.exports = {
  createWxMock,
  createAppInstance,
  installPageRuntime
}
