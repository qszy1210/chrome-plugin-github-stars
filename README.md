# GitHub Stars Manager

一个用于管理 GitHub Star 仓库的 Chrome 浏览器扩展。使用标签分类管理你的 Star 项目，数据通过 Chrome 账号跨设备同步。

## 功能特性

- 📌 **标签分类** - 为你的 Star 仓库添加自定义标签
- 🔍 **快速搜索** - 搜索仓库名称、描述或标签
- 🎯 **标签筛选** - 按标签快速筛选仓库
- 🔄 **自动同步** - 数据跟随 Chrome 账号跨设备同步
- 🎨 **现代 UI** - 深色主题，开发者友好设计
- ⚡ **快捷操作** - 右键菜单直接添加仓库

## 安装方法

### 1. 准备图标

在 `icons/` 目录下放置以下尺寸的图标文件：
- `icon16.png` - 16x16 像素
- `icon48.png` - 48x48 像素
- `icon128.png` - 128x128 像素

你可以使用 [这里](https://github.com/logoprovider/github-star) 的 GitHub Star 图标，或创建自己的图标。

### 2. 加载扩展

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`
2. 开启右上角的「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本项目根目录
5. 扩展加载完成！

### 3. 配置 GitHub Token

1. 点击扩展图标，打开弹窗
2. 点击「设置」按钮
3. 点击「创建 Token」链接，跳转到 GitHub
4. 创建一个新的 Personal Access Token，需要 `public_repo` 权限
5. 复制 Token 并粘贴到设置页面
6. 点击「保存」和「验证」

## 使用说明

### 添加标签

1. 在弹窗中找到要添加标签的仓库
2. 点击仓库卡片右下角的 `+` 按钮
3. 在弹出窗口中输入标签名称，点击「添加」
4. 标签会立即保存并同步

### 搜索和筛选

- 使用顶部搜索框搜索仓库
- 点击标签进行筛选
- 再次点击已选标签取消筛选
- 点击「清除筛选」重置所有筛选

### 同步数据

点击右上角的刷新按钮可以手动同步最新的 Star 数据。

## 数据存储

所有数据存储在 Chrome 的 `storage.sync` 中，这意味着：

- 数据会跟随你的 Chrome 账号同步
- 在不同设备上登录相同 Chrome 账号即可获取数据
- 数据仅存储在你的 Google 账户中，不会发送到第三方服务器

## 项目结构

```
chrome-plugin-github-stars/
├── manifest.json              # 扩展配置文件
├── src/
│   ├── popup/                 # 弹窗
│   │   ├── popup.html
│   │   ├── popup.js
│   │   └── popup.css
│   ├── options/               # 设置页
│   │   ├── options.html
│   │   ├── options.js
│   │   └── options.css
│   ├── background/            # 后台服务
│   │   └── service-worker.js
│   ├── utils/                 # 工具函数
│   │   ├── github-api.js
│   │   └── storage.js
│   └── components/            # 组件
│       └── repo-card.js
├── icons/                     # 图标文件
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

## 技术栈

- **Manifest V3** - Chrome 扩展最新标准
- **Vanilla JavaScript** - 无框架依赖
- **Chrome Storage API** - 跨设备同步存储
- **GitHub REST API** - 获取 Starred 仓库

## 开发

### 本地开发

1. 修改代码后，在 `chrome://extensions/` 点击刷新按钮
2. 修改 `service-worker.js` 需要点击扩展的「重新加载」
3. 修改 popup 或 options 页面只需关闭重新打开

### 调试

- Popup: 右键点击扩展图标 → 检查弹出内容
- Options: 在设置页右键 → 检查
- Service Worker: 在扩展详情页点击「Service Worker」链接

## 许可证

MIT License

## 贡献

欢迎提交 Issue 和 Pull Request！
