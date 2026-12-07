# 公司通用管理系统（EMS）

企业内部办公管理系统：账号组织、审批中心、考勤、薪资、招聘、客户销售、项目任务、行政资产、公告知识库、系统设置与报表，共 11 个业务模块，基于 **RLS（行级安全）** 做真实数据隔离。

## 技术栈（全免费额度）

| 层 | 选型 | 免费额度 |
|---|---|---|
| 前端+后端 | Next.js 15 App Router + TypeScript + Tailwind v4（服务端渲染，无客户端组件） | Vercel Hobby |
| 数据库/认证/存储 | Supabase（Postgres + Auth + Storage） | Supabase Free |
| CI | GitHub Actions（tsc + node:test 单测） | GitHub Free |
| 托管代码 | GitHub | 公开仓库免费 |

## 快速开始

```bash
npm install
cp .env.example .env.local   # 填入 Supabase 三个变量
npm run dev
```

## 环境变量

| 变量 | 说明 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 匿名 key（前端用） |
| `SUPABASE_SERVICE_ROLE_KEY` | 服务端密钥（仅服务端，建员工账号用） |
| `NEXT_PUBLIC_SITE_URL` | 站点地址（Auth 重定向回跳） |

## 数据库初始化（重复可执行）

在 Supabase SQL Editor 按顺序执行：

1. `supabase/migrations/001_schema.sql` —— 50 张表 + 权限辅助函数
2. `supabase/migrations/002_policies.sql` —— 全部表 RLS 策略（强制隔离）
3. `supabase/migrations/003_functions.sql` —— 业务 RPC（审批/考勤/薪资/资产/公告…）
4. `supabase/migrations/004_seed.sql` —— 演示数据：1 公司 + 7 个演示账号 + 组织/字典/公告

演示账号（密码统一 `Ems@2026!demo`）：见 `docs/`（admin / hr / mgr / fin / emp-sales / emp-wh / emp-it，`@demo.ems` 域名邮箱）。

> Supabase 控制台需关闭 Email 确认（Authentication → Providers → Email → Confirm email = OFF），否则首次登录需收信。

## 测试

```bash
npm run typecheck   # tsc --noEmit
npm test            # node --test tests/unit（21 个用例：权限、考勤重叠、个税、表单解析）
```

## 目录结构

```
src/app/(app)/      25 个业务路由页面（服务端渲染）
src/app/actions/    10 个 Server Actions 模块
src/core/           业务核心（个税、权限矩阵、审批流、考勤规则）
supabase/migrations/  001-004 迁移（表/RLS/函数/种子）
docs/               架构与部署文档
tests/unit/         node:test 单元测试
```

## 详细文档

- `docs/01-BASELINE.md` —— 需求基线与验收清单
- 架构/模块/部署/成本说明见 `docs/`

## 许可

仅供学习与内部使用。
