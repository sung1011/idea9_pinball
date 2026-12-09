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

export SLUG SUMMARY VER

.PHONY: help install i ci \
        dev dev-open lan preview open open-prod stop \
        typecheck tc verify-json check build verify test \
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

verify-json: ## 校验 JSON 配置与 versions.json / CHANGE_LOG 同步状态
	@$(NODE) -e '\
		const fs = require("fs"); \
		for (const file of ["package.json", "tsconfig.json", "public/site.webmanifest", "public/versions.json"]) { \
			JSON.parse(fs.readFileSync(file, "utf8")); \
		} \
		const versions = JSON.parse(fs.readFileSync("public/versions.json", "utf8")); \
		if (!Array.isArray(versions) || versions.length === 0) { \
			throw new Error("public/versions.json 为空或不是数组"); \
		} \
		const seen = new Set(); \
		for (const [idx, v] of versions.entries()) { \
			if (!v.id || !v.version || !/^\d{4}-\d{2}-\d{2}$$/.test(v.date) || !v.summary) { \
				throw new Error(`public/versions.json 第 $${idx} 项字段不完整: $${JSON.stringify(v)}`); \
			} \
			if (seen.has(v.id)) { \
				throw new Error(`public/versions.json 存在重复 id: $${v.id}`); \
			} \
			seen.add(v.id); \
		} \
		const appVerSrc = fs.readFileSync("src/ui/appVersion.ts", "utf8"); \
		const m = appVerSrc.match(/CHANGE_LOG:\s*readonly\s+ChangeLogItem\[\]\s*=\s*\[\s*\{\s*title:\s*(['\''"])([\s\S]*?)\1\s*\}/); \
		if (m) { \
			const firstTitle = m[2].replace(/\\(['\''"\\])/g, "$$1"); \
			if (firstTitle !== versions[0].summary) { \
				console.warn("⚠ 提示: versions.json 首条 summary 与 appVersion.ts CHANGE_LOG 首条不一致"); \
			} \
		} \
		console.log(`✓ JSON 校验通过 (versions.json 共 $${versions.length} 条，最新 $${versions[0].version})`); \
	'

check: typecheck verify-json ## 快速静态检查 (TS 类型检查 + JSON/版本校验)

build: node_modules verify-json ## 生产环境完整构建 (tsc + vite build -> dist/)
	$(NPM) run build

verify: build ## 无头浏览器启动自检 (运行 boot 内全部 verify* 用例)
	@if [ ! -x "$(CHROME)" ]; then \
		echo "未找到 Google Chrome: $(CHROME)"; \
		echo "可通过 CHROME=/path/to/chrome make verify 指定浏览器路径。"; \
		exit 1; \
	fi
	@TMP_PROFILE=$$(mktemp -d); \
	SERVER_PID=""; \
	cleanup() { \
		if [ -n "$$SERVER_PID" ]; then kill "$$SERVER_PID" 2>/dev/null || true; fi; \
		rm -rf "$$TMP_PROFILE"; \
	}; \
	trap cleanup EXIT INT TERM; \
	$(VITE) preview --host 127.0.0.1 --port $(VERIFY_PORT) --strictPort >/dev/null 2>&1 & \
	SERVER_PID=$$!; \
	ready=0; \
	for _ in $$(seq 1 30); do \
		if lsof -tiTCP:$(VERIFY_PORT) -sTCP:LISTEN >/dev/null 2>&1; then ready=1; break; fi; \
		sleep 0.15; \
	done; \
	if [ "$$ready" -ne 1 ]; then \
		echo "✗ 启动临时预览服务失败 (端口 $(VERIFY_PORT))"; \
		exit 1; \
	fi; \
	echo "正在无头 Chrome 中执行启动自检 (verify*)..."; \
	ERR_LOG="$$TMP_PROFILE/chrome_err.log"; \
	DOM=$$("$(CHROME)" --headless=new --disable-gpu --no-first-run --no-default-browser-check \
		--enable-logging=stderr --user-data-dir="$$TMP_PROFILE" --virtual-time-budget=5000 \
		--dump-dom "http://127.0.0.1:$(VERIFY_PORT)$(BASE_PATH)" 2>"$$ERR_LOG" || true); \
	if printf '%s' "$$DOM" | grep -q 'data-verify-boot="ok"'; then \
		echo "✓ 启动自检全部通过 (data-verify-boot=\"ok\")"; \
	else \
		echo "✗ 启动自检未通过，未检测到 data-verify-boot=\"ok\""; \
		grep -E "CONSOLE|Uncaught|Error" "$$ERR_LOG" | head -n 20 || true; \
		exit 1; \
	fi

test: verify ## verify 的别名

##@ 版本与发布
bump: ## 追加新版本记录 (用法: make bump SLUG=xxx SUMMARY="说明" [VER=0.0.x])
	@if [ -z "$$SLUG" ] || [ -z "$$SUMMARY" ]; then \
		echo "用法: make bump SLUG=feature-name SUMMARY=\"本次更新说明\" [VER=0.0.117]"; \
		exit 1; \
	fi
	@$(NODE) -e '\
		const fs = require("fs"); \
		const slug = process.env.SLUG.trim().replace(/^v?\d+\.\d+\.\d+-/, ""); \
		const summary = process.env.SUMMARY.trim(); \
		const versionsPath = "public/versions.json"; \
		const versions = JSON.parse(fs.readFileSync(versionsPath, "utf8")); \
		let ver = (process.env.VER || "").trim().replace(/^v/, ""); \
		if (!ver) { \
			const cur = (versions[0] && versions[0].version) || "0.0.0"; \
			const parts = cur.split(".").map(Number); \
			if (parts.length !== 3 || parts.some(Number.isNaN)) { \
				throw new Error(`无法自动递增版本号: $${cur}，请显式传入 VER=x.y.z`); \
			} \
			parts[2] += 1; \
			ver = parts.join("."); \
		} \
		const id = `v$${ver}-$${slug}`; \
		if (versions.some((v) => v.id === id)) { \
			throw new Error(`版本 id 已存在: $${id}`); \
		} \
		const now = new Date(); \
		const date = [ \
			now.getFullYear(), \
			String(now.getMonth() + 1).padStart(2, "0"), \
			String(now.getDate()).padStart(2, "0"), \
		].join("-"); \
		const entry = { id, version: ver, date, summary }; \
		versions.unshift(entry); \
		fs.writeFileSync(versionsPath, JSON.stringify(versions, null, 2) + "\n"); \
		const appVerPath = "src/ui/appVersion.ts"; \
		const appVerSrc = fs.readFileSync(appVerPath, "utf8"); \
		const marker = "export const CHANGE_LOG: readonly ChangeLogItem[] = [\n"; \
		if (!appVerSrc.includes(marker)) { \
			throw new Error("未在 src/ui/appVersion.ts 中找到 CHANGE_LOG 锚点"); \
		} \
		const escaped = summary.replace(/\\/g, "\\\\").replace(/'\''/g, "\\'\''"); \
		const nextSrc = appVerSrc.replace(marker, `$${marker}  { title: '\''$${escaped}'\'' },\n`); \
		fs.writeFileSync(appVerPath, nextSrc); \
		console.log(`✓ 已追加版本 $${id} ($${date}) 并同步 src/ui/appVersion.ts`); \
	'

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
