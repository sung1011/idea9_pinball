# idea9_pinball (骑士冲杀) - 常用操作 Makefile

SHELL := /bin/bash
.DEFAULT_GOAL := help

NPM          ?= npm
NODE         ?= node
TSC          := ./node_modules/.bin/tsc
VITE         := ./node_modules/.bin/vite
PORT         ?= 5173
PREVIEW_PORT ?= 4173
VERIFY_PORT  ?= 14173
BASE_PATH    := /idea9_pinball/
PROD_URL     := https://sung1011.github.io/idea9_pinball/
CHROME       ?= /Applications/Google Chrome.app/Contents/MacOS/Google Chrome

export SLUG SUMMARY HIGHLIGHTS VER

.PHONY: help install i ci \
        dev dev-open lan preview open open-prod stop \
        typecheck tc verify-json check build verify test balance-sim \
        version bump status st deploy \
        stats size clean clean-all reinstall

##@ 帮助与概览
help: ## 显示所有可用命令说明
	@awk 'BEGIN { \
		FS = ":.*## "; \
		printf "\n\033[1;36midea9_pinball (骑士冲杀)\033[0m — 常用命令速查\n"; \
		printf "用法: \033[36mmake <target>\033[0m  (可选变量: PORT=5173 PREVIEW_PORT=4173)\n"; \
	} \
	/^##@/ { printf "\n\033[1;33m%s\033[0m\n", substr($$0, 5) } \
	/^[a-zA-Z0-9_-]+:.*## / { printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2 } \
	END { \
		printf "\n示例:\n"; \
		printf "  \033[2mmake dev\033[0m                                        # 启动本地开发服\n"; \
		printf "  \033[2mmake lan\033[0m                                        # 打印局域网地址供手机横屏实机测试\n"; \
		printf "  \033[2mmake check\033[0m                                      # TS 类型检查 + JSON/日志同步校验\n"; \
		printf "  \033[2mmake bump SLUG=fix-aim SUMMARY=\"修复瞄准边界\"\033[0m   # 追加新版本号与更新日志\n\n"; \
	}' $(MAKEFILE_LIST)

version: ## 查看当前版本号、Git 信息与最近 5 条更新记录
	@$(NODE) -e '\
		const fs = require("fs"); \
		const { execSync } = require("child_process"); \
		const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")); \
		const versions = JSON.parse(fs.readFileSync("public/versions.json", "utf8")); \
		const latest = versions[0] || {}; \
		let branch = "-", sha = "-"; \
		try { \
			branch = execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf8" }).trim(); \
			sha = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim(); \
		} catch {} \
		console.log(`项目名称 : $${pkg.name} (package: $${pkg.version})`); \
		console.log(`当前版本 : $${latest.version || "-"} ($${latest.id || "-"}) @ $${latest.date || "-"}`); \
		console.log(`Git 状态 : $${branch} @ $${sha}  (共 $${versions.length} 条版本记录)`); \
		console.log(`线上地址 : '"$(PROD_URL)"'`); \
		console.log("\n最近 5 条版本更新:"); \
		for (const item of versions.slice(0, 5)) { \
			const text = item.summary.length > 72 ? item.summary.slice(0, 72) + "..." : item.summary; \
			console.log(`  - [$${item.version}] ($${item.date}) $${text}`); \
		} \
	'

##@ 依赖安装
node_modules: package.json package-lock.json
	$(NPM) install
	@touch node_modules

install: ## 安装或更新项目依赖 (npm install)
	$(NPM) install
	@touch node_modules

i: install ## install 的简写别名

ci: ## 按 lockfile 严格安装依赖 (与 GitHub Actions 一致)
	$(NPM) ci
	@touch node_modules

##@ 本地开发与预览
dev: node_modules ## 启动本地 Vite 开发服务器 (默认端口 5173)
	$(VITE) --port $(PORT)

dev-open: node_modules ## 启动本地开发服务器并自动在浏览器打开
	$(VITE) --port $(PORT) --open

lan: node_modules ## 显示局域网手机测试地址并启动开发服务器
	@IP=$$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || ifconfig | awk '/inet / && $$2 != "127.0.0.1" {print $$2; exit}'); \
	echo ""; \
	echo "  本机访问 : http://localhost:$(PORT)$(BASE_PATH)"; \
	if [ -n "$$IP" ]; then \
		echo "  手机局域网: http://$$IP:$(PORT)$(BASE_PATH)"; \
	fi; \
	echo ""
	$(VITE) --host --port $(PORT)

preview: build ## 构建生产包并启动本地预览服务器 (默认端口 4173)
	$(VITE) preview --host --port $(PREVIEW_PORT)

open: ## 在默认浏览器打开本地开发页
	open "http://localhost:$(PORT)$(BASE_PATH)"

open-prod: ## 在默认浏览器打开线上 GitHub Pages
	open "$(PROD_URL)"

stop: ## 释放开发/预览端口上残留的监听进程 (5173 / 4173)
	@killed=0; \
	for p in $(PORT) $(PREVIEW_PORT); do \
		pids=$$(lsof -tiTCP:$$p -sTCP:LISTEN 2>/dev/null || true); \
		if [ -n "$$pids" ]; then \
			echo "停止端口 $$p 上的监听进程 (PID: $$pids)..."; \
			kill $$pids 2>/dev/null || true; \
			killed=1; \
		fi; \
	done; \
	if [ "$$killed" -eq 0 ]; then \
		echo "端口 $(PORT) / $(PREVIEW_PORT) 当前无监听进程。"; \
	fi

##@ 质量检查与构建
typecheck: node_modules ## 运行 TypeScript 类型检查 (tsc --noEmit)
	$(TSC) --noEmit

tc: typecheck ## typecheck 的简写别名

verify-json: ## 校验 JSON 配置与 versions.json / latest.json / CHANGE_LOG 同步状态
	@$(NODE) scripts/verify-json.mjs

check: typecheck verify-json ## 快速静态检查 (TS 类型检查 + JSON/版本校验)

build: node_modules verify-json ## 生产环境完整构建 (tsc + vite build -> dist/)
	$(NPM) run build

test: node_modules ## 脱离浏览器运行纯逻辑 Node 自检套件 (毫秒~秒级)
	$(NPM) test

balance-sim: node_modules ## 10 骑士蒙特卡洛自动化平衡性压测 (--quick 快速模式)
	$(NPM) run balance:sim -- --quick

verify: build ## 无头浏览器全量启动自检 (?verify=1 覆盖 84+ verify* 用例)
	$(NPM) run verify:browser

##@ 版本与发布
bump: ## 追加新版本记录 (用法: make bump SLUG=xxx SUMMARY="说明" [VER=0.0.x])
	@$(NODE) scripts/bump-version.mjs

status: ## 查看当前版本、Git 工作区状态与最近提交
	@$(MAKE) --no-print-directory version
	@echo ""
	@git status -sb
	@printf "\n最近 5 次提交:\n"
	@git --no-pager log -n 5 --oneline

st: status ## status 的简写别名

deploy: check build ## 校验构建后推送 main 分支触发 GitHub Pages 部署
	@branch=$$(git rev-parse --abbrev-ref HEAD); \
	if [ "$$branch" != "main" ]; then \
		echo "✗ 当前分支为 $$branch，仅允许在 main 分支执行 make deploy。"; \
		exit 1; \
	fi; \
	dirty_tracked=$$(git status --porcelain -uno); \
	dirty_untracked=$$(git ls-files --others --exclude-standard | grep -vE '^\.(vscode|idea)(/|$$)' || true); \
	if [ -n "$$dirty_tracked" ] || [ -n "$$dirty_untracked" ]; then \
		echo "✗ 工作区存在未提交的改动，请先 git commit 后再执行 make deploy:"; \
		git status -s; \
		exit 1; \
	fi; \
	echo "正在推送 main 到 origin 以触发 GitHub Pages 自动部署..."; \
	git push origin main; \
	echo "✓ 已推送，稍后可访问: $(PROD_URL)"

##@ 统计与清理
stats: ## 统计代码规模、模块数量与资源/产物体积
	@echo "=== 代码与模块统计 ==="
	@printf "TS 源码文件数 : %s\n" "$$(find src -name '*.ts' | wc -l | tr -d ' ')"
	@printf "verify 自检数 : %s\n" "$$(find src/core -name 'verify*.ts' | wc -l | tr -d ' ')"
	@printf "英雄 Kit 数   : %s\n" "$$(find src/heroes -name '*Kit.ts' | wc -l | tr -d ' ')"
	@printf "TS/CSS 总行数 : %s\n" "$$(find src -type f \( -name '*.ts' -o -name '*.css' \) -exec cat {} + | wc -l | tr -d ' ')"
	@echo ""
	@echo "=== 资源与构建体积 ==="
	@printf "public/ 资源  : %s\n" "$$(du -sh public 2>/dev/null | cut -f1)"
	@if [ -d dist ]; then \
		printf "dist/ 产物    : %s\n" "$$(du -sh dist 2>/dev/null | cut -f1)"; \
	else \
		echo "dist/ 产物    : (尚未构建，可运行 make build)"; \
	fi

size: stats ## stats 的别名

clean: ## 清理构建产物与 Vite 缓存 (dist, .vite)
	rm -rf dist .vite
	@echo "✓ 已清理 dist 与 .vite"

clean-all: clean ## 深度清理 (含 node_modules)
	rm -rf node_modules
	@echo "✓ 已清理 node_modules"

reinstall: clean-all install ## 深度清理并重新安装依赖
