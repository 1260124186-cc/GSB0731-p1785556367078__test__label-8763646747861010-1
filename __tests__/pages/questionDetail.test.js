const { createWxMock, installPageRuntime } = require('../../test-utils/pageSetup')

describe('pages/questionDetail - 题目详情与跨页状态同步', () => {
  let wxMock
  let runtime
  let page

  beforeEach(() => {
    jest.useFakeTimers()
    wxMock = createWxMock().wx
    runtime = installPageRuntime({ wx: wxMock })
    page = runtime.loadPage(require.resolve('../../pages/questionDetail/questionDetail.js'))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('onLoad 加载真实题目，包含答案、关联题、上下题', () => {
    page.onLoad({ questionId: 'wd_noun_002', listIndex: '1' })
    expect(page.data.question.id).toBe('wd_noun_002')
    expect(page.data.question.question).toContain('威廉·莫里斯')
    expect(page.data.question.answer.length).toBeGreaterThan(0)
    expect(page.data.bookInfo.id).toBe('world-design')
    expect(page.data.prevQuestion).not.toBeNull()
    expect(page.data.nextQuestion).not.toBeNull()
    expect(page.data.totalCount).toBe(26)
    expect(page.data.relatedQuestions.length).toBeGreaterThan(0)
  })

  test('登录状态下加载题目会记录浏览，重复打开不重复计数', () => {
    runtime.app.globalData.isLoggedIn = true

    page.onLoad({ questionId: 'wd_noun_001' })
    page.onLoad({ questionId: 'wd_noun_001' })
    page.onLoad({ questionId: 'wd_noun_001' })

    const viewed = runtime.app.globalData.studyRecord.viewedQuestions
    expect(viewed.filter(id => id === 'wd_noun_001')).toHaveLength(1)
    expect(runtime.app.globalData.studyRecord.completedQuestions).toBe(1)
  })

  test('未登录状态不记录浏览', () => {
    runtime.app.globalData.isLoggedIn = false
    page.onLoad({ questionId: 'wd_noun_001' })
    expect(runtime.app.globalData.studyRecord.viewedQuestions).toHaveLength(0)
  })

  test('上下题跳转：goPrev/goNext 切换到同书同类型相邻题目', () => {
    page.onLoad({ questionId: 'wd_noun_002' })
    expect(page.data.prevQuestion.id).toBe('wd_noun_001')
    expect(page.data.nextQuestion.id).toBe('wd_noun_003')

    page.goNext()
    expect(page.data.question.id).toBe('wd_noun_003')
    expect(page.data.prevQuestion.id).toBe('wd_noun_002')

    page.goPrev()
    expect(page.data.question.id).toBe('wd_noun_002')
  })

  test('第一道题没有上一题，最后一道题没有下一题', () => {
    page.onLoad({ questionId: 'wd_noun_001' })
    expect(page.data.prevQuestion).toBeNull()
    expect(page.data.nextQuestion).not.toBeNull()

    page.onLoad({ questionId: 'wd_noun_026' })
    expect(page.data.prevQuestion).not.toBeNull()
    expect(page.data.nextQuestion).toBeNull()
  })

  test('toggleCollection 登录后收藏/取消，重复点击不产生重复数据', () => {
    runtime.app.globalData.isLoggedIn = true
    page.onLoad({ questionId: 'wd_noun_005' })

    page.toggleCollection()
    page.toggleCollection()
    page.toggleCollection()
    const collected = runtime.app.globalData.studyRecord.collectedQuestions
    expect(collected.filter(id => id === 'wd_noun_005')).toHaveLength(1)
    expect(page.data.isCollected).toBe(true)

    page.toggleCollection()
    expect(runtime.app.globalData.studyRecord.collectedQuestions).not.toContain('wd_noun_005')
    expect(page.data.isCollected).toBe(false)
  })

  test('未登录时 toggleCollection 弹出登录提示', () => {
    runtime.app.globalData.isLoggedIn = false
    page.onLoad({ questionId: 'wd_noun_005' })
    page.toggleCollection()
    expect(wxMock.showModal).toHaveBeenCalled()
  })

  test('onShow 重新显示时从全局状态刷新收藏状态，状态不丢', () => {
    runtime.app.globalData.isLoggedIn = true
    page.onLoad({ questionId: 'wd_noun_005' })
    expect(page.data.isCollected).toBe(false)

    runtime.app.addCollection('wd_noun_005')
    page.onShow()
    expect(page.data.isCollected).toBe(true)

    runtime.app.removeCollection('wd_noun_005')
    page.onShow()
    expect(page.data.isCollected).toBe(false)
  })

  test('退出登录后 onShow 将 isCollected 重置为 false', () => {
    runtime.app.globalData.isLoggedIn = true
    page.onLoad({ questionId: 'wd_noun_005' })
    page.toggleCollection()
    expect(page.data.isCollected).toBe(true)

    runtime.app.logout()
    page.onShow()
    expect(page.data.isLoggedIn).toBe(false)
    expect(page.data.isCollected).toBe(false)
  })

  test('不存在的题目显示提示并触发 navigateBack', () => {
    page.onLoad({ questionId: 'ghost_id' })
    expect(wxMock.showToast).toHaveBeenCalled()
    jest.runAllTimers()
    expect(wxMock.navigateBack).toHaveBeenCalled()
  })

  test('navigateToRelated 点击关联题能切换题目', () => {
    page.onLoad({ questionId: 'wd_noun_001' })
    const related = page.data.relatedQuestions[0]
    expect(related).toBeTruthy()
    page.navigateToRelated({ currentTarget: { dataset: { id: related.id } } })
    expect(page.data.question.id).toBe(related.id)
  })

  test('toggleAnswer 切换答案显示状态', () => {
    page.onLoad({ questionId: 'wd_noun_001' })
    expect(page.data.showAnswer).toBe(false)
    page.toggleAnswer()
    expect(page.data.showAnswer).toBe(true)
    page.toggleAnswer()
    expect(page.data.showAnswer).toBe(false)
  })
})
