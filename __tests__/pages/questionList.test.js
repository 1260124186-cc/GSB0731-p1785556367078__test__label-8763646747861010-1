const { createWxMock, installPageRuntime } = require('../../test-utils/pageSetup')

function flushTimers() {
  jest.runAllTimers()
}

describe('pages/questionList - 加载与筛选', () => {
  let wxMock
  let runtime
  let page

  beforeEach(() => {
    jest.useFakeTimers()
    wxMock = createWxMock().wx
    runtime = installPageRuntime({ wx: wxMock })
    page = runtime.loadPage(require.resolve('../../pages/questionList/questionList.js'))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('按书加载时 questions 数量与本地数据一致', () => {
    page.onLoad({ bookId: 'world-design' })
    flushTimers()
    expect(page.data.questions).toHaveLength(35)
    expect(page.data.pageTitle).toBe('世界现代设计史')
    expect(page.data.displayQuestions.length).toBeGreaterThan(0)
    expect(page.data.displayQuestions.length).toBeLessThanOrEqual(20)
  })

  test('按 type 加载时所有题目类型一致，标题为题型名', () => {
    page.onLoad({ bookId: 'chinese-craft', type: 'essay' })
    flushTimers()
    expect(page.data.questions).toHaveLength(2)
    expect(page.data.pageTitle).toBe('论述题')
    page.data.questions.forEach(q => expect(q.type).toBe('essay'))
  })

  test('按 chapter 加载时章节号和名称正确', () => {
    page.onLoad({ bookId: 'world-design', chapter: '1' })
    flushTimers()
    expect(page.data.pageTitle).toBe('第1章')
    page.data.questions.forEach(q => {
      expect(q.chapter).toBe(1)
      expect(q.chapterName).toBe('现代设计的萌芽')
    })
  })

  test('random 模式下题目顺序被打乱但数量不变', () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.3)
    page.onLoad({ bookId: 'design-art', mode: 'random' })
    flushTimers()
    randomSpy.mockRestore()
    expect(page.data.questions).toHaveLength(28)
    expect(page.data.pageTitle).toBe('随机练习')
  })

  test('未学习筛选只显示 isViewed=false 的题目', () => {
    runtime.app.globalData.studyRecord.viewedQuestions = ['wd_noun_001', 'wd_noun_002']
    page.onLoad({ bookId: 'world-design' })
    flushTimers()

    page.switchFilter({ currentTarget: { dataset: { filter: 'unread' } } })
    flushTimers()

    expect(page.data.currentFilter).toBe('unread')
    expect(page.data.filteredQuestions.every(q => !q.isViewed)).toBe(true)
    expect(page.data.filteredQuestions).toHaveLength(33)
  })

  test('已收藏筛选只显示 isCollected=true 的题目', () => {
    runtime.app.addCollection('wd_noun_001')
    runtime.app.addCollection('wd_noun_005')
    page.onLoad({ bookId: 'world-design' })
    flushTimers()

    page.switchFilter({ currentTarget: { dataset: { filter: 'collected' } } })
    flushTimers()

    expect(page.data.currentFilter).toBe('collected')
    expect(page.data.filteredQuestions.every(q => q.isCollected)).toBe(true)
    expect(page.data.filteredQuestions).toHaveLength(2)
  })

  test('loadMore 分页：第一次 20 条，滚动到底后追加且 hasMore 最终为 false', () => {
    page.onLoad({ bookId: 'world-design' })
    flushTimers()
    expect(page.data.displayQuestions).toHaveLength(20)
    expect(page.data.hasMore).toBe(true)

    page.onReachBottom()
    flushTimers()
    expect(page.data.displayQuestions).toHaveLength(35)
    expect(page.data.hasMore).toBe(false)
  })

  test('navigateToDetail 使用 questionId 和 index 拼接 URL', () => {
    page.onLoad({ bookId: 'world-design' })
    flushTimers()
    const target = page.data.displayQuestions[0]
    page.navigateToDetail({
      currentTarget: { dataset: { id: target.id, index: 0 } }
    })
    expect(wxMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining(`questionId=${target.id}`)
      })
    )
  })

  test('未登录时点击收藏弹出登录提示', () => {
    runtime.app.globalData.isLoggedIn = false
    page.onLoad({ bookId: 'world-design' })
    flushTimers()

    page.toggleCollection({ currentTarget: { dataset: { id: 'wd_noun_001', index: 0 } } })
    expect(wxMock.showModal).toHaveBeenCalled()
  })

  test('登录后点击收藏：重复收藏不会产生重复数据', () => {
    runtime.app.globalData.isLoggedIn = true
    page.onLoad({ bookId: 'world-design' })
    flushTimers()

    const targetIndex = 0
    const targetId = page.data.displayQuestions[targetIndex].id

    page.toggleCollection({ currentTarget: { dataset: { id: targetId, index: targetIndex } } })
    page.toggleCollection({ currentTarget: { dataset: { id: targetId, index: targetIndex } } })
    page.toggleCollection({ currentTarget: { dataset: { id: targetId, index: targetIndex } } })

    const collected = runtime.app.globalData.studyRecord.collectedQuestions
    expect(collected.filter(id => id === targetId)).toHaveLength(1)
    expect(page.data.displayQuestions[targetIndex].isCollected).toBe(true)
  })

  test('onShow 再次进入页面时刷新收藏/学习状态，不重置题目', () => {
    runtime.app.globalData.isLoggedIn = true
    page.onLoad({ bookId: 'world-design' })
    flushTimers()
    const initialLength = page.data.questions.length

    runtime.app.addCollection('wd_noun_003')
    runtime.app.recordView('wd_noun_003')
    page.onShow()

    expect(page.data.questions).toHaveLength(initialLength)
    const updated = page.data.questions.find(q => q.id === 'wd_noun_003')
    expect(updated.isCollected).toBe(true)
    expect(updated.isViewed).toBe(true)
  })
})
