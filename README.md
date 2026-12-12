# Music Center Web（Svelte 5 客户端）

[`music-center`](../music-center) 音乐与 CD 播放中心的现代毛玻璃风格 Web 客户端，基于 **Svelte 5（Runes）+ Vite + TypeScript** 构建。开发阶段通过 Vite 反向代理联调，生产构建产物可直接由服务端同源托管。

---

## 功能特性

- **沉浸式正在播放**：
  - 左侧歌曲信息卡与右侧悬浮歌词区均支持独立收起/展开（信息收起为左上角迷你封面，全收起可完整欣赏氛围背景）。
  - 无外壳悬浮歌词搭配自适应柔光/暗投影与上下边缘渐隐，支持实时高亮滚动与点击歌词行跳转进度。
  - 支持曲库与 CD 音轨的**纯前端在线搜索歌词**（LRCLIB，自动按时间轴与时长匹配度排序）以及**一键繁转简**（`opencc-js/t2cn` 按需懒加载）。
- **音乐曲库与批量管理**：
  - 顶部融合搜索栏，支持按歌名、歌手、专辑、格式实时过滤。
  - **批量管理模式**：支持全选 / Shift 范围连选、批量播放、批量添加到歌单与批量删除。
  - **单曲编辑弹窗**：修改标题/歌手/专辑，支持本地上传或**在线搜索高清专辑封面**（iTunes），以及 LRC 歌词编辑、在线搜词与繁转简。
- **歌单管理**：
  - 自由创建、编辑与删除歌单，同一首歌曲可同时加入多个歌单。
  - 双栏独立滚动视图，支持从曲库批量选歌加入、一键顺序/随机播放、以及**前端拖拽自由调整歌单内曲目顺序**（乐观更新并同步持久化）。
- **USB CD 光驱**：
  - 实时接收光驱热插拔与换盘推送，展示设备信息、音轨列表与 DiscID。
  - **前端在线搜盘与封面匹配**：支持 MusicBrainz 关键词搜索与按 DiscID 精准匹配（内置 1.15s 节流、503 自动退避重试与内存缓存），自动从 Cover Art Archive / iTunes 抓取高清封面，也支持手动编辑信息与本地上传封面。
- **批量上传音乐**：
  - 宽屏双栏布局，拖拽/多选 FLAC、MP3、M4A、WAV、OGG 等音频。
  - 浏览器端自动计算 SHA-256（含非安全 HTTP 局域网环境的纯 TS SHA-256 降级实现）并提取音频标签、内嵌封面与内嵌歌词。
  - 支持上传前在线预匹配歌词，以及勾选目标歌单在入库后自动归类。
- **多色与深色主题 + 氛围背景**：
  - 内置 **6 套毛玻璃主题**（浅色：晴空靛蓝、樱花粉黛、森系薄荷；深色：午夜星云、琥珀黑胶、极光深海），侧边栏底部支持一键明暗切换。
  - 支持「跟随专辑封面柔光 / 服务端背景图 / 纯净渐变」三种氛围背景模式，雾面浓度（`0% ~ 95%`）与模糊强度（`0 ~ 80px`）自由调节。
- **系统监控与全局快捷键**：
  - 展示服务端健康状态、运行时长、版本、OS 平台、存储空间占用条与 WebSocket 连接状态。
  - 全局快捷键：`Space` 播放/暂停、`←/→` 快退/快进 5 秒、`↑/↓` 音量调节、`M` 静音切换。

---

## 技术栈

- **框架**：Svelte 5（Runes：`$state` / `$derived` / `$effect` / `$props`）
- **构建与类型**：Vite 6 + TypeScript + `svelte-check`
- **核心库**：
  - `lucide-svelte`：矢量图标
  - `music-metadata`：浏览器端音频标签、内嵌封面与内嵌歌词解析
  - `opencc-js`：按需分包的繁体中文转简体中文转换

---

## 快速开始

### 安装依赖

```bash
npm install
```

### 开发联调模式（Vite 反向代理）

确保服务端 `music-center` 已在 `3000` 端口运行，然后启动前端开发服务器：

```bash
npm run dev
```

默认访问 `http://localhost:5173`，Vite 会自动将 `/api`、`/static` 与 `/ws` 代理至 `http://localhost:3000`。
如需指向其他后端地址，可通过环境变量覆盖：

```bash
VITE_BACKEND_URL=http://192.168.1.10:3000 npm run dev
```

### 生产构建与部署

```bash
npm run build
```

构建产物输出至 `dist/` 目录，默认会被同级 `music-center` 服务端自动托管（也可通过服务端的 `CLIENT_DIST_PATH` 环境变量指定路径）。

---

## 常用脚本

```bash
npm run dev      # 启动 Vite 开发服务器（含后端代理）
npm run check    # 运行 svelte-check 类型与模板检查
npm run build    # 构建生产包至 dist/
npm run preview  # 本地预览 dist/ 构建产物
```

---

## 目录结构

```text
src/
├── main.ts                  # 应用入口
├── App.svelte               # 全局布局壳与键盘快捷键
├── styles/
│   └── theme.css            # 6 套浅/深色毛玻璃主题与通用控件样式
├── lib/
│   ├── types.ts             # 与服务端对齐的数据模型定义
│   ├── api.ts               # REST API 封装
│   ├── ws.ts                # 自动重连 WebSocket 客户端
│   ├── lrc.ts               # LRC 歌词解析与二分定位
│   ├── audio-meta.ts        # SHA-256（含 HTTP 降级）与音频元数据/封面/歌词提取
│   ├── online-lyrics.ts     # LRCLIB 在线歌词检索
│   ├── online-cover.ts      # iTunes 在线专辑封面检索
│   ├── online-cd.ts         # MusicBrainz（节流/缓存）+ CAA/iTunes 光盘检索
│   ├── zh-convert.ts        # OpenCC 繁转简懒加载封装
│   ├── modal.ts             # 弹窗遮罩防误关工具
│   ├── format.ts            # 时间/字节/模式格式化工具
│   └── stores/              # Svelte 5 Runes 状态层（player / library / playlist / background / theme / system / router / toast）
├── components/              # 共享组件与弹窗（Backdrop / Sidebar / PlayerBar / QueueDrawer / TrackEditModal / AddToPlaylistModal / LyricsSearchModal / CoverSearchModal / CdMetadataModal / ToastContainer）
└── views/                   # 七大功能视图（NowPlaying / Library / Playlists / Cd / Upload / Backgrounds / System）
```
