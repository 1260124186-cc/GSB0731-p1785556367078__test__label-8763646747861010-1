const { createWxMock, installPageRuntime } = require('../../test-utils/pageSetup')

describe('pages/bookDetail - 书籍详情与学习进度', () => {
  let wxMock
  let runtime
  let page

  beforeEach(() => {
    wxMock = createWxMock().wx
    runtime = installPageRuntime({ wx: wxMock })
    page = runtime.loadPage(require.resolve('../../pages/bookDetail/bookDetail.js'))
  })

  test('加载世界现代设计史：题型/章节/进度数据正确', () => {
    page.onLoad({ bookId: 'world-design' })
    expect(page.data.bookInfo.id).toBe('world-design')
    expect(page.data.bookInfo.title).toBe('世界现代设计史')
    expect(page.data.typeStats).toEqual({ noun: 26, short: 6, essay: 3 })

    expect(page.data.chapters).toHaveLength(8)
    expect(page.data.chapters[0]).toEqual({
      chapter: 1,
      chapterName: '现代设计的萌芽',
      count: 6
    })
    expect(page.data.chapters[7].chapter).toBe(8)

    expect(page.data.viewedCount).toBe(0)
    expect(page.data.studyProgress).toBe(0)
  })

  test('加载中国工艺美术史、设计艺术学概论时统计正确', () => {
    page.onLoad({ bookId: 'chinese-craft' })
    expect(page.data.typeStats).toEqual({ noun: 28, short: 4, essay: 2 })
    expect(page.data.chapters).toHaveLength(9)

    page.onLoad({ bookId: 'design-art' })
    expect(page.data.typeStats).toEqual({ noun: 22, short: 4, essay: 2 })
    expect(page.data.chapters).toHaveLength(6)
  })

  test('未知 bookId 时显示加载失败提示', () => {
    page.onLoad({ bookId: 'unknown' })
    expect(wxMock.showToast).toHaveBeenCalled()
  })

  test('浏览题目后 onShow 重新计算进度，进度百分比正确', () => {
    page.onLoad({ bookId: 'world-design' })

    const wdNounIds = require('../../data/world-design.js').questions
      .filter(q => q.type === 'noun')
      .slice(0, 7)
      .map(q => q.id)

    wdNounIds.forEach(id => runtime.app.recordView(id))

    page.onShow()
    expect(page.data.viewedCount).toBe(7)
    expect(page.data.studyProgress).toBe(Math.round((7 / 35) * 100))
  })

  test('学习全部题目后进度为 100%', () => {
    page.onLoad({ bookId: 'design-art' })
    require('../../data/design-art.js').questions.forEach(q => runtime.app.recordView(q.id))
    page.onShow()
    expect(page.data.viewedCount).toBe(28)
    expect(page.data.studyProgress).toBe(100)
  })

  test('navigateToQuestionList 携带 bookId 与 type', () => {
    page.onLoad({ bookId: 'world-design' })
    page.navigateToQuestionList({ currentTarget: { dataset: { type: 'short' } } })
    expect(wxMock.navigateTo).toHaveBeenCalledWith({
      url: '/pages/questionList/questionList?bookId=world-design&type=short'
    })
  })

  test('navigateToChapter 携带 bookId 与 chapter', () => {
    page.onLoad({ bookId: 'chinese-craft' })
    page.navigateToChapter({ currentTarget: { dataset: { chapter: 6 } } })
    expect(wxMock.navigateTo).toHaveBeenCalledWith({
      url: '/pages/questionList/questionList?bookId=chinese-craft&chapter=6'
    })
  })

  test('startRandomStudy 携带 random 模式', () => {
    page.onLoad({ bookId: 'design-art' })
    page.startRandomStudy()
    expect(wxMock.navigateTo).toHaveBeenCalledWith({
      url: '/pages/questionList/questionList?bookId=design-art&mode=random'
    })
  })
})
