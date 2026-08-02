const { createWxMock, installPageRuntime } = require('../../test-utils/pageSetup')

describe('pages/collection - 收藏夹状态同步', () => {
  let wxMock
  let runtime
  let page

  beforeEach(() => {
    wxMock = createWxMock().wx
    runtime = installPageRuntime({ wx: wxMock })
    page = runtime.loadPage(require.resolve('../../pages/collection/collection.js'))
  })

  test('未登录时 isLoggedIn=false 且不加载收藏', () => {
    runtime.app.globalData.isLoggedIn = false
    page.onLoad()
    expect(page.data.isLoggedIn).toBe(false)
    expect(page.data.collections).toEqual([])
    expect(page.data.isLoading).toBe(false)
  })

  test('登录后加载收藏列表，显示真实题目并按反序排列', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.addCollection('wd_noun_001')
    runtime.app.addCollection('cc_noun_001')
    runtime.app.addCollection('da_noun_001')

    page.onLoad()

    expect(page.data.collections).toHaveLength(3)
    expect(page.data.collections[0].id).toBe('da_noun_001')
    expect(page.data.collections[2].id).toBe('wd_noun_001')
    page.data.collections.forEach(q => {
      expect(q.isCollected).toBe(true)
      expect(q.bookTitle).toBeTruthy()
    })
  })

  test('onShow 重新进入时重新加载，最新收藏状态不丢', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.addCollection('wd_noun_001')
    page.onLoad()
    expect(page.data.collections).toHaveLength(1)

    runtime.app.addCollection('cc_noun_015')
    page.onShow()
    expect(page.data.collections).toHaveLength(2)
  })

  test('按书籍和题型筛选收藏', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.addCollection('wd_noun_001')
    runtime.app.addCollection('wd_short_001')
    runtime.app.addCollection('cc_essay_001')
    page.onLoad()

    page.switchBookFilter({ currentTarget: { dataset: { filter: 'world-design' } } })
    expect(page.data.filteredCollections.every(q => q.bookId === 'world-design')).toBe(true)
    expect(page.data.filteredCollections).toHaveLength(2)

    page.switchTypeFilter({ currentTarget: { dataset: { filter: 'essay' } } })
    expect(page.data.filteredCollections).toHaveLength(0)

    page.switchBookFilter({ currentTarget: { dataset: { filter: 'all' } } })
    expect(page.data.filteredCollections).toHaveLength(1)
    expect(page.data.filteredCollections[0].type).toBe('essay')
  })

  test('removeCollection 确认后从全局和列表中同时移除', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.addCollection('wd_noun_001')
    runtime.app.addCollection('cc_noun_001')
    page.onLoad()

    page.removeCollection({ currentTarget: { dataset: { id: 'wd_noun_001' } } })

    expect(runtime.app.globalData.studyRecord.collectedQuestions).not.toContain('wd_noun_001')
    expect(page.data.collections.find(q => q.id === 'wd_noun_001')).toBeUndefined()
    expect(page.data.collections).toHaveLength(1)
  })

  test('clearAllCollections 清空全部收藏', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.addCollection('wd_noun_001')
    runtime.app.addCollection('cc_noun_001')
    page.onLoad()

    page.clearAllCollections()

    expect(runtime.app.globalData.studyRecord.collectedQuestions).toEqual([])
    expect(page.data.collections).toEqual([])
    expect(page.data.filteredCollections).toEqual([])
  })

  test('退出登录后 onShow 变为未登录状态，列表不再重新加载', () => {
    runtime.app.globalData.isLoggedIn = true
    runtime.app.addCollection('wd_noun_001')
    page.onLoad()
    expect(page.data.isLoggedIn).toBe(true)

    runtime.app.logout()
    page.onShow()
    expect(page.data.isLoggedIn).toBe(false)
    expect(page.data.isLoading).toBe(false)
  })

  test('handleLogin 跳转到登录页', () => {
    page.handleLogin()
    expect(wxMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/login/login' })
    )
  })
})
