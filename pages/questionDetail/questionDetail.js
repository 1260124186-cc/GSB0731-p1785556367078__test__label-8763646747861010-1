const app = getApp()

const worldDesignData = require('../../data/world-design.js')
const chineseCraftData = require('../../data/chinese-craft.js')
const designArtData = require('../../data/design-art.js')

Page({
  data: {
    questionId: '',
    question: null,
    bookInfo: null,
    showAnswer: false,
    isCollected: false,
    isLoggedIn: false,
    
    relatedQuestions: [],
    
    prevQuestion: null,
    nextQuestion: null,
    currentIndex: 0,
    totalCount: 0
  },

  onLoad(options) {
    const { questionId, listIndex } = options
    
    if (questionId) {
      this.setData({ 
        questionId,
        currentIndex: listIndex ? parseInt(listIndex) : 0
      })
      this.loadQuestion(questionId)
    }
  },

  onShow() {
    const isLoggedIn = app.globalData.isLoggedIn
    this.setData({ isLoggedIn })
    
    if (this.data.questionId) {
      if (isLoggedIn) {
        const isCollected = app.isCollected(this.data.questionId)
        this.setData({ isCollected })
      } else {
        this.setData({ isCollected: false })
      }
    }
  },

  loadQuestion(questionId) {
    const allQuestions = [
      ...worldDesignData.questions,
      ...chineseCraftData.questions,
      ...designArtData.questions
    ]

    const question = allQuestions.find(q => q.id === questionId)
    
    if (!question) {
      wx.showToast({
        title: '题目不存在',
        icon: 'none'
      })
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
      return
    }

    const bookInfo = app.globalData.books.find(b => b.id === question.bookId)

    const isLoggedIn = app.globalData.isLoggedIn
    const isCollected = isLoggedIn ? app.isCollected(questionId) : false

    if (isLoggedIn) {
      app.recordView(questionId)
    }

    let sameTypeQuestions = allQuestions.filter(
      q => q.bookId === question.bookId && q.type === question.type
    )
    
    const currentIdx = sameTypeQuestions.findIndex(q => q.id === questionId)
    const prevQuestion = currentIdx > 0 ? sameTypeQuestions[currentIdx - 1] : null
    const nextQuestion = currentIdx < sameTypeQuestions.length - 1 ? sameTypeQuestions[currentIdx + 1] : null

    let relatedQuestions = allQuestions.filter(q => {
      if (q.id === questionId) return false
      if (q.bookId === question.bookId && q.chapter === question.chapter) return true
      if (question.keywords && q.keywords) {
        return question.keywords.some(kw => q.keywords.includes(kw))
      }
      return false
    }).slice(0, 5)

    this.setData({
      question,
      bookInfo,
      isCollected,
      isLoggedIn,
      showAnswer: false,
      prevQuestion,
      nextQuestion,
      currentIndex: currentIdx,
      totalCount: sameTypeQuestions.length,
      relatedQuestions
    })

    const typeNames = { noun: '名词解释', short: '简答题', essay: '论述题' }
    wx.setNavigationBarTitle({
      title: typeNames[question.type] || '题目详情'
    })
  },

  toggleAnswer() {
    this.setData({
      showAnswer: !this.data.showAnswer
    })
  },

  toggleCollection() {
    if (!app.globalData.isLoggedIn) {
      this.showLoginPrompt()
      return
    }

    const { questionId, isCollected } = this.data

    if (isCollected) {
      app.removeCollection(questionId)
    } else {
      app.addCollection(questionId)
    }

    this.setData({
      isCollected: !isCollected
    })

    wx.showToast({
      title: isCollected ? '已取消收藏' : '已收藏',
      icon: 'none'
    })
  },

  showLoginPrompt() {
    wx.showModal({
      title: '提示',
      content: '登录后可使用收藏和分享功能，是否立即登录？',
      confirmText: '去登录',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: '/pages/login/login'
          })
        }
      }
    })
  },

  goPrev() {
    if (this.data.prevQuestion) {
      this.loadQuestion(this.data.prevQuestion.id)
    }
  },

  goNext() {
    if (this.data.nextQuestion) {
      this.loadQuestion(this.data.nextQuestion.id)
    }
  },

  navigateToRelated(e) {
    const questionId = e.currentTarget.dataset.id
    this.loadQuestion(questionId)
  },

  copyAnswer() {
    if (this.data.question && this.data.question.answer) {
      wx.setClipboardData({
        data: this.data.question.answer,
        success: () => {
          wx.showToast({
            title: '答案已复制',
            icon: 'success'
          })
        }
      })
    }
  },

  handleShare() {
    if (!app.globalData.isLoggedIn) {
      this.showLoginPrompt()
      return
    }
  },

  onShareAppMessage() {
    const { question, bookInfo } = this.data
    return {
      title: `【${bookInfo.title}】${question.question}`,
      path: `/pages/questionDetail/questionDetail?questionId=${question.id}`
    }
  }
})
