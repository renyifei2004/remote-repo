# Research Workspace 后端配置说明

当前 GitHub Pages 前端已经支持公开浏览、Markdown 编辑预览、本机草稿、文件树，以及评论界面。要启用跨设备 GitHub 保存、项目文件管理和老师免登录共享评论，需要部署本目录的 Cloudflare Worker + D1。

## 1. 架构

- GitHub Pages：托管前端。
- Cloudflare Worker：处理 GitHub OAuth、文件读写和评论 API。
- Cloudflare D1：保存登录会话和评论。
- Cloudflare Turnstile：免登录评论的防垃圾验证。
- 老师不需要 GitHub 账号；只有项目所有者登录 GitHub 后才能修改仓库文件。

## 2. 创建 Cloudflare D1

在 Cloudflare Dashboard 创建 D1 数据库，名称填写 memt-edge-workspace。记录 Database ID。

也可以在本地安装 Wrangler 后执行：

    npx wrangler login
    npx wrangler d1 create memt-edge-workspace

将返回的 Database ID 添加到 GitHub 仓库：
Settings → Secrets and variables → Actions → New repository secret

名称：D1_DATABASE_ID。

## 3. 创建 Cloudflare API Token

在 Cloudflare Dashboard → My Profile → API Tokens 创建 Token，至少需要：
- Workers Scripts: Edit
- D1: Edit
- Account: Read（如创建向导要求）

把 Token 保存为 GitHub Actions Secret：CLOUDFLARE_API_TOKEN。
把 Cloudflare Account ID 保存为：CLOUDFLARE_ACCOUNT_ID。

## 4. 创建 Turnstile（免登录评论防垃圾）

在 Cloudflare Dashboard → Turnstile 新建 Widget：
- Widget domain：renyifei2004.github.io
- Widget mode：Managed

将 Site Key 保存为 GitHub Secret：TURNSTILE_SITE_KEY。
将 Secret Key 保存为：TURNSTILE_SECRET_KEY。

评论不要求老师登录，但需要完成人机验证；每个 IP 默认 10 分钟最多提交 5 条评论。

## 5. 首次部署 Worker

进入 GitHub Actions，运行 Deploy workspace API 工作流。部署成功后，Cloudflare 会给出 Worker URL，形式如下：

    https://memt-edge-workspace.<你的 Cloudflare 子域名>.workers.dev

## 6. 配置 GitHub OAuth（仅项目所有者编辑文件时使用）

在 GitHub → Settings → Developer settings → OAuth Apps → New OAuth App 创建 OAuth App：

- Application name：MemT-Edge Research Workspace
- Homepage URL：https://renyifei2004.github.io/remote-repo/
- Authorization callback URL：https://memt-edge-workspace.<你的 Cloudflare 子域名>.workers.dev/auth/callback

将 Client ID 保存为 GitHub Secret：GITHUB_OAUTH_CLIENT_ID。
生成 Client Secret 并保存为：GITHUB_OAUTH_CLIENT_SECRET。

再次运行 Deploy workspace API 工作流，使 OAuth 凭据写入 Worker。

OAuth App 只授权 public_repo，Worker 只允许仓库所有者 renyifei2004 修改 docs/ 下的文件。访问者不能通过评论接口修改仓库内容。

## 7. 配置前端 API 地址

部署 Worker 后，将 docs/config.js 中的 apiBase 设置为实际 Worker URL，例如：

    window.WORKSPACE_CONFIG = {
      apiBase: "https://memt-edge-workspace.<你的 Cloudflare 子域名>.workers.dev"
    };

提交到 GitHub。GitHub Pages 会自动重新部署。

## 8. 启用后检查

- 打开网页，状态显示“公开只读”。
- 使用项目所有者 GitHub 账号登录后，状态应显示“GitHub 已授权”。
- 保存 Markdown 后，检查 GitHub docs/ 文件是否出现新 commit。
- 以无 GitHub 登录状态提交一条测试评论，刷新页面后仍能看到评论。
- 用另一个浏览器打开网页，确认评论仍然存在。

## 9. 当前未配置时的行为

在 Worker 部署并写入 docs/config.js 前：
- 文件树和 Markdown 内容来自公开 GitHub 仓库。
- 编辑内容可以保存在当前浏览器的本机草稿，也可以下载 .md。
- 评论可以暂存为本机草稿，但其他人看不到。
- 新建、移动、删除和 GitHub 保存操作需要后端和所有者登录。

不要把 GitHub Token、OAuth Client Secret 或 Turnstile Secret Key 写入 docs/、HTML、JavaScript 或其他公开文件。
