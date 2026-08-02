const { createWxMock, installPageRuntime } = require('../../test-utils/pageSetup')

describe('pages/profile - 个人中心与学习统计', () => {
  let wxMock
  let runtime
  let page

  beforeEach(() => {
    wxMock = createWxMock().wx
    runtime = installPageRuntime({ wx: wxMock })
    page = runtime.loadPage(require.resolve('../../pages/profile/profile.js'))
  })

  test('未登录状态初始化：isLoggedIn=false，统计为 0', () => {
    page.onLoad()
    expect(page.data.isLoggedIn).toBe(false)
    expect(page.data.userInfo).toBeNull()
    expect(page.data.studyStats.totalQuestions).toBe(97)
    expect(page.data.studyStats.completedQuestions).toBe(0)
    expect(page.data.studyStats.collectedCount).toBe(0)
  })

  test('登录后展示用户信息及学习统计', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.globalData.userInfo = { nickName: '考研人', avatarUrl: '/images/default-avatar.png' }
    runtime.app.addCollection('wd_noun_001')
    runtime.app.addCollection('cc_noun_001')
    runtime.app.recordView('wd_noun_001')
    runtime.app.recordView('wd_noun_002')

    page.onLoad()

    expect(page.data.isLoggedIn).toBe(true)
    expect(page.data.userInfo.nickName).toBe('考研人')
    expect(page.data.studyStats.completedQuestions).toBe(2)
    expect(page.data.studyStats.collectedCount).toBe(2)
    expect(page.data.studyStats.studyDays).toBe(1)
    expect(page.data.studyStats.todayCount).toBe(2)
  })

  test('三本书学习进度分别计算', () => {
    runtime.app.recordView('wd_noun_001')
    runtime.app.recordView('wd_noun_002')
    runtime.app.recordView('cc_noun_001')
    page.onLoad()

    const wd = page.data.bookProgress.find(b => b.id === 'world-design')
    const cc = page.data.bookProgress.find(b => b.id === 'chinese-craft')
    const da = page.data.bookProgress.find(b => b.id === 'design-art')

    expect(wd.totalCount).toBe(35)
    expect(wd.viewedCount).toBe(2)
    expect(wd.progress).toBe(Math.round((2 / 35) * 100))

    expect(cc.totalCount).toBe(34)
    expect(cc.viewedCount).toBe(1)

    expect(da.totalCount).toBe(28)
    expect(da.viewedCount).toBe(0)
  })

  test('onShow 每次进入都会重新计算，跨页状态实时同步', () => {
    page.onLoad()
    expect(page.data.studyStats.completedQuestions).toBe(0)

    runtime.app.recordView('wd_noun_001')
    runtime.app.addCollection('da_noun_001')
    page.onShow()

    expect(page.data.studyStats.completedQuestions).toBe(1)
    expect(page.data.studyStats.collectedCount).toBe(1)
    const da = page.data.bookProgress.find(b => b.id === 'design-art')
    expect(da.viewedCount).toBe(0)
  })

  test('handleLogout 确认后退出登录并重置学习记录，页面状态即时更新', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.globalData.userInfo = { nickName: '考研人' }
    runtime.app.addCollection('wd_noun_001')
    runtime.app.recordView('wd_noun_001')
    page.onLoad()

    page.handleLogout()

    expect(runtime.app.globalData.isLoggedIn).toBe(false)
    expect(runtime.app.globalData.userInfo).toBeNull()
    expect(runtime.app.globalData.studyRecord.collectedQuestions).toEqual([])
    expect(runtime.app.globalData.studyRecord.viewedQuestions).toEqual([])
    expect(page.data.isLoggedIn).toBe(false)
    expect(page.data.studyStats.collectedCount).toBe(0)
    expect(page.data.studyStats.completedQuestions).toBe(0)
    expect(wxMock.showToast).toHaveBeenCalled()
  })

  test('handleMenuClick：有 url 跳转页面，有 action 调用对应方法', () => {
    page.onLoad()
    page.handleMenuClick({ currentTarget: { dataset: { item: { id: 'collection', url: '/pages/collection/collection' } } } })
    expect(wxMock.navigateTo).toHaveBeenCalledWith({ url: '/pages/collection/collection' })

    page.showHistory = jest.fn()
    page.handleMenuClick({ currentTarget: { dataset: { item: { id: 'history', action: 'showHistory' } } } })
    expect(page.showHistory).toHaveBeenCalled()
  })

  test('showHistory 在无记录/有记录时弹出不同内容', () => {
    page.onLoad()
    page.showHistory()
    const firstCall = wxMock.showModal.mock.calls[0][0]
    expect(firstCall.content).toContain('暂无学习记录')

    runtime.app.globalData.studyRecord.dailyStudy = {
      '2026-07-30': 3,
      '2026-08-01': 5
    }
    page.showHistory()
    const secondCall = wxMock.showModal.mock.calls[1][0]
    expect(secondCall.content).toContain('2026-08-01')
    expect(secondCall.content).toContain('5 道题')
  })

  test('clearStudyRecord 确认后清空学习记录并刷新统计', () => {
    runtime.app.recordView('wd_noun_001')
    runtime.app.addCollection('cc_noun_001')
    page.onLoad()
    expect(page.data.studyStats.completedQuestions).toBe(1)

    page.clearStudyRecord()
    expect(runtime.app.globalData.studyRecord.viewedQuestions).toEqual([])
    expect(runtime.app.globalData.studyRecord.collectedQuestions).toEqual([])
    expect(page.data.studyStats.completedQuestions).toBe(0)
    expect(page.data.studyStats.collectedCount).toBe(0)
    page.data.bookProgress.forEach(b => expect(b.viewedCount).toBe(0))
  })

  test('handleLogin 跳转到登录页', () => {
    page.onLoad()
    page.handleLogin()
    expect(wxMock.navigateTo).toHaveBeenCalledWith({ url: '/pages/login/login' })
  })
})
