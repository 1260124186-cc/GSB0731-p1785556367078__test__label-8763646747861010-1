# 设计考研题库微信小程序

## How to Run

1. **安装微信开发者工具**
   - 下载地址：https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html
   - 安装完成后使用微信扫码登录

2. **导入项目**
   - 打开微信开发者工具
   - 点击「项目」->「导入项目」
   - 选择项目根目录（包含 `app.json` 的目录）
   - 填写 AppID（可使用测试号或申请正式 AppID）
   - 点击「导入」

3. **配置 AppID**
   - 打开 `project.config.json` 文件
   - 将 `appid` 字段修改为你的小程序 AppID
   - 如果没有 AppID，可以选择「使用测试号」

4. **补充图片资源**
   - 参照 `images/README.md` 准备 TabBar 图标等资源
   - 将图片放入 `images/` 目录

5. **配置云开发（可选）**
   - 在微信开发者工具中点击「云开发」按钮
   - 开通云开发服务，创建环境（如 `design-exam-cloud`）
   - 在云开发控制台创建数据库集合：`questions`、`user_records`、`statistics`
   - 修改 `app.js` 中的云环境 ID：`env: 'design-exam-cloud'`
   - 右键 `cloudfunctions` 目录下的云函数，选择「上传并部署」

6. **导入题库到云端（可选）**
   - 在小程序页面调用 `require('../../utils/initCloudData.js').initCloudDatabase()`
   - 或在云开发控制台手动导入 JSON 数据

7. **编译运行**
   - 点击开发者工具顶部的「编译」按钮
   - 在模拟器中预览效果
   - 点击「预览」可在手机上体验

## Services

| 功能模块 | 描述 | 页面路径 |
|---------|------|---------|
| 用户登录 | 微信一键登录/免登录体验，支持退出登录 | `pages/login/login` |
| 首页 | 三本教材入口、每日一题、学习统计 | `pages/index/index` |
| 书籍详情 | 题型分类（名词解释/简答/论述）、章节目录 | `pages/bookDetail/bookDetail` |
| 题目列表 | 题目浏览、筛选（全部/未学习/已收藏）、分页加载 | `pages/questionList/questionList` |
| 题目详情 | 题目内容、参考答案（可滚动）、收藏同步、上下题切换、分享 | `pages/questionDetail/questionDetail` |
| 搜索 | 全局搜索、搜索历史、热门关键词 | `pages/search/search` |
| 个人中心 | 学习统计、各书籍进度、收藏夹入口、退出登录 | `pages/profile/profile` |
| 收藏夹 | 收藏题目管理、筛选（无需登录即可使用） | `pages/collection/collection` |

**数据服务**：
- 云题库：支持微信云开发，题目数据存储在云数据库，可动态更新
- 本地题库：`data/world-design.js`、`data/chinese-craft.js`、`data/design-art.js`（作为备用）
- 云函数：`cloudfunctions/getQuestions`（题目查询）、`cloudfunctions/userRecord`（用户记录）
- 工具函数：`utils/cloudApi.js`（云API）、`utils/initCloudData.js`（数据初始化）、`utils/api.js`

## 测试账号

本小程序支持以下登录方式：

| 登录方式 | 说明 |
|---------|------|
| 微信授权登录 | 点击「微信一键登录」，授权获取微信头像和昵称，可使用完整功能 |
| 免登录体验 | 点击「暂不登录，先看看」，可浏览题目，但收藏和分享需登录 |

**功能权限说明**：

| 功能 | 未登录 | 已登录 |
|-----|-------|-------|
| 浏览题目 | ✅ | ✅ |
| 查看答案 | ✅ | ✅ |
| 搜索题目 | ✅ | ✅ |
| 收藏题目 | ❌ 提示登录 | ✅ |
| 分享题目 | ❌ 提示登录 | ✅ |
| 学习记录 | ❌ 不记录 | ✅ |
| 查看收藏夹 | ❌ 提示登录 | ✅ |

**注意**：
- 学习记录和收藏数据保存在本地存储，更换设备后数据不会同步
- 无需注册账号，无需手机号验证
- 登录后可在「我的」页面退出登录，退出后学习记录将被清除

## 题目内容

我现在正在参与设计类考研。但是对于设计史方面的资料。网上或者说我可以获取的信息资料太少。我希望你可以根据我这个痛点开发个微信小程序，可以造福我们设计类考生。从应试教育的出发点。针对《世界现代设计史》2014王受之、《中国工艺美术史》2014田自秉、《设计艺术学概论》余强。这三本书是我考试的出题范围。根据这些参考书。从时间、人物、名词解释、论述等角度设计一款微信小程序，符合应用交互逻辑。1.登录界面。2首页。（首页有《世界现代设计史》2014王受之、《中国工艺美术史》2014田自秉、《设计艺术学概论》余强选项）。每一个参考书目分类下面新建二级页面。每个参考书目的二级页面是名词解释，简答题，论述题。然后搞一个云题库。量大一点。剩余的页面根据现有的要求辅助开发。助力考生上岸。

### 题型说明

| 题型 | 数量 | 说明 |
|-----|------|-----|
| 名词解释 | 50+ | 核心概念、人物、作品的定义和解释 |
| 简答题 | 15+ | 特点归纳、原因分析、对比说明 |
| 论述题 | 10+ | 深度分析、历史演变、综合评价 |

### 功能需求

1. **登录界面**：微信授权登录或免登录体验，简洁品牌展示
2. **首页**：三本参考书目入口，每日一题推荐，学习统计
3. **二级页面**：每本书分为名词解释、简答题、论述题三个分类
4. **题目列表**：支持筛选、分页加载、收藏标记
5. **题目详情**：题目内容、参考答案、相关知识点、上下题切换
6. **云题库**：大量预置题目，覆盖考试重点（可选，支持本地数据运行）
7. **辅助功能**：搜索、收藏、学习进度统计、退出登录

---

## 项目结构

```
label-01363/
├── app.js                 # 小程序入口，云开发初始化，全局数据管理
├── app.json               # 全局配置，页面路由，TabBar
├── app.wxss               # 全局样式，CSS变量
├── project.config.json    # 项目配置（含云函数根目录配置）
├── sitemap.json           # 索引配置
├── cloudfunctions/        # 云函数目录
│   ├── getQuestions/      # 题目查询云函数
│   │   ├── index.js       # 云函数主逻辑
│   │   ├── package.json   # 依赖配置
│   │   └── config.json    # 权限配置
│   └── userRecord/        # 用户记录云函数
│       ├── index.js       # 云函数主逻辑
│       ├── package.json   # 依赖配置
│       └── config.json    # 权限配置
├── pages/
│   ├── login/             # 登录页
│   ├── index/             # 首页
│   ├── bookDetail/        # 书籍详情页
│   ├── questionList/      # 题目列表页
│   ├── questionDetail/    # 题目详情页
│   ├── search/            # 搜索页
│   ├── profile/           # 个人中心页
│   └── collection/        # 收藏页
├── data/
│   ├── world-design.js    # 《世界现代设计史》题库（本地备份）
│   ├── chinese-craft.js   # 《中国工艺美术史》题库（本地备份）
│   └── design-art.js      # 《设计艺术学概论》题库（本地备份）
├── utils/
│   ├── cloudApi.js        # 云题库API封装
│   ├── initCloudData.js   # 云数据库初始化工具
│   ├── util.js            # 通用工具函数
│   └── api.js             # 本地数据接口封装
└── images/                # 图片资源
```

## 技术特点

- **免登录体验**：无需登录即可使用全部功能，降低用户使用门槛
- **云开发支持**：可选使用微信云开发，题库数据存储在云端，支持动态更新和扩展
- **双模式运行**：云端不可用时自动降级到本地数据，确保离线可用
- **原生开发**：使用微信小程序原生框架，无第三方依赖
- **本地存储**：学习记录和收藏数据保存在本地，无需网络即可使用
- **响应式设计**：适配多种机型屏幕尺寸
- **现代 UI**：简洁现代的界面设计，符合设计类学生审美
- **高效交互**：分页加载、筛选过滤、搜索等功能优化用户体验
- **状态同步**：列表页与详情页收藏状态实时同步
- **底部安全区**：适配 iPhone 等带底部安全区域的设备
- **登录管理**：支持登录/退出登录，退出时清除学习数据

## 云开发说明

### 数据库集合

| 集合名称 | 说明 | 主要字段 |
|---------|------|---------|
| `questions` | 题目集合 | id, bookId, type, chapter, question, answer, keywords, examFrequency |
| `user_records` | 用户学习记录 | openId, collectedQuestions, viewedQuestions, dailyStudy |
| `statistics` | 统计数据 | total, books (各书籍题目数量统计) |

### 云函数

| 云函数 | 功能 | 主要接口 |
|-------|------|---------|
| `getQuestions` | 题目查询 | getQuestions, searchQuestions, getQuestionById, getStatistics, batchImport |
| `userRecord` | 用户记录 | getRecord, syncRecord, addCollection, removeCollection, recordView |

### 初始化步骤

1. 在微信开发者工具中开通云开发
2. 创建云开发环境，记录环境 ID
3. 在云开发控制台创建上述三个数据库集合
4. 修改 `app.js` 中 `wx.cloud.init` 的 `env` 参数为你的环境 ID
5. 右键点击 `cloudfunctions` 下的云函数目录，选择「上传并部署：云端安装依赖」
6. 调用 `initCloudData.js` 中的 `initCloudDatabase()` 函数导入本地题库到云端

## 扩展说明

如需扩充题库，可按以下格式在 `data/` 目录下的对应文件中添加题目：

```javascript
{
  id: 'wd_noun_xxx',           // 唯一ID
  bookId: 'world-design',      // 书籍ID
  chapter: 1,                  // 章节号
  chapterName: '章节名称',      // 章节名
  type: 'noun',                // 题型：noun/short/essay
  difficulty: 2,               // 难度：1-3
  question: '题目内容',         // 题目
  answer: '参考答案...',        // 答案
  keywords: ['关键词1'],        // 关键词
  relatedPeople: ['人物'],      // 相关人物
  year: '1919',                // 相关年份
  examFrequency: 5             // 考频：1-5
}
```

## 版权声明

本小程序仅供学习交流使用，题目内容仅供参考，请以正版教材为准。

---

**祝各位考研顺利，成功上岸！** 🎓
