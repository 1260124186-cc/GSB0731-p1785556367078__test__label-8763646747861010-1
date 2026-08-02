const app = getApp()

Page({
  data: {
    isLoading: false,
    canUseGetUserProfile: false,
    agreed: false
  },

  onLoad() {
    if (app.globalData.isLoggedIn) {
      this.navigateToIndex()
      return
    }
    
    if (wx.getUserProfile) {
      this.setData({
        canUseGetUserProfile: true
      })
    }
  },

  toggleAgreement() {
    this.setData({
      agreed: !this.data.agreed
    })
  },

  handleLogin() {
    if (!this.data.agreed) {
      wx.showToast({
        title: '请先同意用户协议',
        icon: 'none'
      })
      return
    }

    this.setData({ isLoading: true })

    if (this.data.canUseGetUserProfile) {
      wx.getUserProfile({
        desc: '用于完善用户资料',
        success: (res) => {
          this.handleLoginSuccess(res.userInfo)
        },
        fail: (err) => {
          console.log('获取用户信息失败', err)
          this.handleLoginFail()
        }
      })
    } else {
      this.handleLoginSuccess({
        nickName: '设计考研人',
        avatarUrl: '/images/default-avatar.png'
      })
    }
  },

  handleGuestLogin() {
    app.globalData.userInfo = null
    app.globalData.isLoggedIn = false
    
    wx.switchTab({
      url: '/pages/index/index'
    })
  },

  handleLoginSuccess(userInfo) {
    app.globalData.userInfo = userInfo
    app.globalData.isLoggedIn = true
    wx.setStorageSync('userInfo', userInfo)
    
    this.setData({ isLoading: false })
    
    wx.showToast({
      title: '登录成功',
      icon: 'success',
      duration: 1500
    })

    setTimeout(() => {
      this.navigateToIndex()
    }, 1500)
  },

  handleLoginFail() {
    this.setData({ isLoading: false })
    wx.showToast({
      title: '登录失败，请重试',
      icon: 'none'
    })
  },

  navigateToIndex() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
    } else {
      wx.switchTab({
        url: '/pages/index/index'
      })
    }
  },

  viewUserAgreement() {
    wx.showModal({
      title: '用户协议',
      content: '欢迎使用设计考研题库小程序。本程序仅供学习交流使用，所有题目内容仅供参考，请以正版教材为准。使用本程序即表示您同意遵守相关法律法规。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  viewPrivacyPolicy() {
    wx.showModal({
      title: '隐私政策',
      content: '我们重视您的隐私保护。本程序仅收集必要的用户信息用于提供服务，不会将您的信息用于其他用途或分享给第三方。',
      showCancel: false,
      confirmText: '我知道了'
    })
  }
})
