# 绿色化学·创想实验室（在线教学平台）

本项目依据《STEM导向中学化学绿色创新实验开发与教学实践研究》大创项目申报书制作，包含四个实验主题、学生个人方案表单、附件上传、教师审核后台、审核通过后公开展示、实时刷新及 CSV 汇总导出。

## 一、技术组成

- 前端：React + Vite
- 在线数据库、身份验证、私有文件存储、实时订阅：Supabase
- 部署：Vercel / Netlify / 任意支持 Vite 静态站点的平台
- 学生：不需要注册，填写姓名和班级后提交
- 教师：Supabase Auth 邮箱密码登录；必须加入 `admin_users` 才有审核权限

> 当前代码包是完整的可部署项目源代码，但不是已经上线的公网网站。必须先创建 Supabase 项目并配置环境变量，之后部署前端，才能生成真正可长期访问的二维码。

## 二、部署步骤

### 1. 创建 Supabase 项目
1. 打开 https://supabase.com/ 并创建项目。
2. 进入项目的 SQL Editor。
3. 将 `supabase/schema.sql` 全部复制执行。
4. 进入 Project Settings -> API，复制 Project URL 和 anon/public key。

### 2. 创建教师账号并授权
1. Supabase Dashboard -> Authentication -> Users -> Add user，创建教师邮箱和密码。
2. 复制该用户的 UUID。
3. 在 SQL Editor 执行（将 UUID 替换为真实值）：

```sql
insert into public.admin_users(user_id, display_name)
values ('教师用户UUID', '化学教师');
```

只有加入 `admin_users` 的已登录账号可以看到待审核方案并执行审核。不要把 service_role key 放进前端。

### 3. 配置前端环境变量
在项目根目录复制 `.env.example` 为 `.env`，填写：

```env
VITE_SUPABASE_URL=https://你的项目ID.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=你的publishable客户端公钥
```

注意：优先使用 `sb_publishable_...` 客户端公开密钥。旧版 `anon` 公钥也可兼容。绝对不要把 `service_role` / `sb_secret_...` 密钥写进前端或提交到代码仓库。

### 4. 本地运行与构建

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

浏览器打开终端显示的本地地址。正式构建：

```bash
npm run build
```

生成的 `dist` 文件夹可部署到 Vercel、Netlify 或其他静态托管服务。

### 5. GitHub Pages 部署（本项目已提供 Actions 工作流）
1. 将本项目根目录中的全部文件上传到 GitHub 仓库根目录，确认 `package.json`、`index.html`、`src/`、`supabase/`、`.github/workflows/deploy.yml` 均在仓库根目录。
2. 仓库 Settings -> Pages -> Build and deployment -> Source 选择 `GitHub Actions`。
3. 仓库 Settings -> Secrets and variables -> Actions，添加以下 Repository secrets：
   - `VITE_SUPABASE_URL`：Supabase Project URL。
   - `VITE_SUPABASE_ANON_KEY`：Supabase `sb_publishable_...` 客户端公开密钥（仅公开客户端密钥；绝不能使用 `sb_secret_...` 或 service_role）。
4. 本项目 `vite.config.js` 的 `base` 已设置为 `/stem-green-chemistry-platform/`，因此仓库名称必须是 `stem-green-chemistry-platform`。若仓库名称不同，需同步修改 `base`。
5. 提交文件到 `main` 分支后，GitHub Actions 会自动执行构建和部署。部署完成后，在 Actions 的部署任务或 Settings -> Pages 中查看公开网址。
6. GitHub Free 账户的 Pages 需要公开仓库；将仓库改为 Public 前，先检查历史提交和文件中没有 `.env`、数据库密码、`sb_secret_...` 或 service_role 密钥。Publishable key 是设计用于客户端的公开密钥，但数据库仍必须正确配置 RLS。

> 注意：GitHub Pages 是静态托管，Supabase 继续负责数据库、身份验证和文件存储。请勿把任何服务端密钥放进前端代码、GitHub 文件或 Vite 环境变量。
## 三、平台功能说明

### 学生端
- 无需注册，填写姓名、班级。
- 选择四个实验主题之一。
- 在线填写实验目的、原理、材料器材、变量控制、步骤、预期结果、安全措施和数据计划。
- 支持 PDF、Word、Excel、PNG、JPG 附件，单文件上限 15 MB。
- 提交后默认待审核；学生端公开墙只显示已审核通过方案。

### 教师端
- 教师邮箱密码登录。
- 待审核、已公开、已退回分类。
- 查看学生方案与安全措施。
- 下载附件（临时签名链接）。
- 审核通过后公开，或退回修改。
- 导出 CSV 汇总表。
- 学生公开墙订阅数据库变化并自动刷新。

## 四、重要说明与后续建议

1. **匿名提交的身份核验有限**：当前学生只填写姓名和班级，不强制注册；这意味着姓名不是经过验证的身份凭证。若用于正式教学评价，建议后续增加班级邀请码、教师发放的一次性提交码或校园账号验证。
2. **附件与隐私**：附件桶为私有存储；待审核附件只有管理员可读，审核通过后才允许公开访问。请勿上传身份证、手机号等无关个人信息。
3. **学生隐私展示**：公开展示卡片默认不显示姓名，只显示班级；教师后台可查看姓名。
4. **方案编辑**：当前版本支持学生提交、教师审核/退回，不含学生登录后的自主修改历史。若需要退回后修改并再次提交，建议下一迭代增加“提交编号+修改口令”。
5. **评论互评**：当前首版没有开放学生评论，避免匿名环境下出现不当内容；可在课堂试用后增加教师可控的互评模块。
6. **安全审核**：平台不是实验安全许可系统。尤其申报书涉及氯化钴温致变色体系、废旧塑料溶解改性等内容，教师应根据实际试剂浓度、溶剂 SDS、通风条件、废弃物处置要求逐项审核。平台方案通过审核不代表自动获得实验操作许可。
7. **数据备份**：建议在 Supabase 中定期导出数据库备份，并限制教师后台账号权限。

## 五、四个实验主题（依据申报书）
1. 谁是最强“水果电池”？——不同电极与电解质对电压稳定性的探究。
2. 温致变色材料制备及温度指示剂制作。
3. 果皮/天然材料对微型塑料的吸附性能探究。
4. 废旧塑料的简易改性与环保利用。

## 六、二维码
部署成功后，将 Vercel/Netlify 给出的 HTTPS 公网网址粘贴到任意二维码生成器即可。不要使用本地 `localhost` 地址制作课堂二维码。
