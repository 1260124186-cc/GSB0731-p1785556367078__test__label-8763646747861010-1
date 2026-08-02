const { createWxMock, installPageRuntime } = require('../../test-utils/pageSetup')

describe('pages/search - 关键词搜索与历史记录', () => {
  let wxMock
  let storage
  let runtime
  let page

  beforeEach(() => {
    jest.useFakeTimers()
    const mockCtx = createWxMock()
    wxMock = mockCtx.wx
    storage = mockCtx.storage
    runtime = installPageRuntime({ wx: wxMock })
    page = runtime.loadPage(require.resolve('../../pages/search/search.js'))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('onLoad 从 storage 读取搜索历史', () => {
    storage.searchHistory = ['包豪斯', '青铜器']
    page.onLoad()
    expect(page.data.searchHistory).toEqual(['包豪斯', '青铜器'])
  })

  test('doSearch 能搜索真实题库关键词并写入历史', () => {
    page.onLoad()
    page.setData({ keyword: '包豪斯' })
    page.doSearch()
    jest.runAllTimers()

    expect(page.data.hasSearched).toBe(true)
    expect(page.data.searchResults.length).toBeGreaterThan(0)
    expect(page.data.searchResults.some(q => q.id === 'wd_noun_012')).toBe(true)
    expect(page.data.searchHistory[0]).toBe('包豪斯')
    expect(storage.searchHistory[0]).toBe('包豪斯')
  })

  test('搜索结果中每道题都带有 bookTitle 字段，便于跨页展示', () => {
    page.onLoad()
    page.setData({ keyword: '设计' })
    page.doSearch()
    jest.runAllTimers()

    expect(page.data.searchResults.length).toBeGreaterThan(0)
    page.data.searchResults.forEach(q => {
      expect(typeof q.bookTitle).toBe('string')
      expect(q.bookTitle.length).toBeGreaterThan(0)
      expect(q).toHaveProperty('isCollected')
    })
  })

  test('重复搜索相同关键词不会在历史中产生重复，且置顶', () => {
    page.onLoad()
    page.setData({ keyword: '包豪斯' })
    page.doSearch()
    page.setData({ keyword: '工艺美术运动' })
    page.doSearch()
    page.setData({ keyword: '包豪斯' })
    page.doSearch()
    jest.runAllTimers()

    expect(page.data.searchHistory.filter(k => k === '包豪斯')).toHaveLength(1)
    expect(page.data.searchHistory[0]).toBe('包豪斯')
  })

  test('历史最多保留 10 条，新搜索挤出最旧的', () => {
    page.onLoad()
    for (let i = 0; i < 12; i++) {
      page.setData({ keyword: `关键词${i}` })
      page.doSearch()
    }
    jest.runAllTimers()
    expect(page.data.searchHistory).toHaveLength(10)
    expect(page.data.searchHistory[0]).toBe('关键词11')
    expect(page.data.searchHistory).not.toContain('关键词0')
    expect(page.data.searchHistory).not.toContain('关键词1')
  })

  test('空关键词不触发搜索，弹出提示', () => {
    page.onLoad()
    page.setData({ keyword: '   ' })
    page.doSearch()
    jest.runAllTimers()
    expect(wxMock.showToast).toHaveBeenCalled()
    expect(page.data.searchResults).toEqual([])
  })

  test('点击热词/历史词会用该关键词执行搜索', () => {
    page.onLoad()
    page.onHotKeywordTap({ currentTarget: { dataset: { keyword: '青铜器' } } })
    jest.runAllTimers()
    expect(page.data.keyword).toBe('青铜器')
    expect(page.data.searchResults.length).toBeGreaterThan(0)

    page.onHistoryTap({ currentTarget: { dataset: { keyword: '包豪斯' } } })
    jest.runAllTimers()
    expect(page.data.keyword).toBe('包豪斯')
  })

  test('书籍/题型过滤只在已搜索时重新搜索，并正确筛选', () => {
    page.onLoad()
    page.switchBookFilter({ currentTarget: { dataset: { filter: 'design-art' } } })
    jest.runAllTimers()
    expect(page.data.searchResults).toHaveLength(0)

    page.setData({ keyword: '设计' })
    page.doSearch()
    jest.runAllTimers()
    const allDesign = page.data.searchResults.length

    page.switchTypeFilter({ currentTarget: { dataset: { filter: 'essay' } } })
    jest.runAllTimers()
    expect(page.data.searchResults.length).toBeLessThan(allDesign)
    page.data.searchResults.forEach(q => {
      expect(q.bookId).toBe('design-art')
      expect(q.type).toBe('essay')
    })
  })

  test('clearInput 清空关键词和结果', () => {
    page.onLoad()
    page.setData({ keyword: '包豪斯' })
    page.doSearch()
    jest.runAllTimers()
    page.clearInput()
    expect(page.data.keyword).toBe('')
    expect(page.data.searchResults).toEqual([])
    expect(page.data.hasSearched).toBe(false)
  })

  test('clearHistory 确认后清空历史并删除 storage', () => {
    storage.searchHistory = ['a', 'b']
    page.onLoad()
    page.clearHistory()
    expect(page.data.searchHistory).toEqual([])
    expect(wxMock.removeStorageSync).toHaveBeenCalledWith('searchHistory')
  })

  test('onShow 时同步最新收藏状态，不丢失已有搜索结果', () => {
    runtime.app.globalData.isLoggedIn = true
    page.onLoad()
    page.setData({ keyword: '包豪斯' })
    page.doSearch()
    jest.runAllTimers()

    const firstId = page.data.searchResults[0].id
    runtime.app.addCollection(firstId)
    page.onShow()

    const updated = page.data.searchResults.find(q => q.id === firstId)
    expect(updated.isCollected).toBe(true)
    expect(page.data.searchResults.length).toBeGreaterThan(0)
  })

  test('toggleCollection 未登录弹登录提示；登录后切换且无重复数据', () => {
    page.onLoad()
    page.setData({ keyword: '包豪斯' })
    page.doSearch()
    jest.runAllTimers()

    page.toggleCollection({ currentTarget: { dataset: { id: page.data.searchResults[0].id, index: 0 } } })
    expect(wxMock.showModal).toHaveBeenCalled()

    runtime.app.globalData.isLoggedIn = true
    const targetId = page.data.searchResults[0].id
    page.toggleCollection({ currentTarget: { dataset: { id: targetId, index: 0 } } })
    page.toggleCollection({ currentTarget: { dataset: { id: targetId, index: 0 } } })
    page.toggleCollection({ currentTarget: { dataset: { id: targetId, index: 0 } } })

    const collected = runtime.app.globalData.studyRecord.collectedQuestions
    expect(collected.filter(id => id === targetId)).toHaveLength(1)
  })
})
