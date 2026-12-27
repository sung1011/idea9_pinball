# 《骑士冲杀》持续优化实验日志（OPTIMIZATION_LOG）

## 目标（Goal）
通过多轮蒙特卡洛压测与精准调优，将 10 位骑士的 1v1 与 2v2 平衡性收敛到健康区间：
1. `npm run balance:sim -- --mode=duel --matches=2 --seed=20261227`：10 骑士胜率全部在 `40%~60%`，标准差 `<= 8%`，`OVERPOWERED`/`UNDERPOWERED` 数量 `= 0`。
2. `npm run balance:sim -- --mode=brawl --matches=3 --seed=20261227`：10 骑士胜率全部在 `40%~60%`，标准差 `<= 8%`。
3. 抽查流派 A / B（`--branch=a` / `--branch=b`）确认无极端超模分支。

---

## Baseline（`v0.0.170` · `4022bdf` · 2026-12-27）

### 1v1 三回合镜像对决（`--mode=duel --matches=2 --seed=20261227`，180 局，流派 A）
- **胜率标准差**: `28.7%` | **极差**: `83.3%` | **异常离群**: `7 位`

| 骑士 | 胜率 | 战绩(胜-负-平) | K/D | 场均伤害 | 状态 | 最优/最劣对位 |
|---|---:|---|---:|---:|---|---|
| 链生 | 94.4% | 34-2-0 | 17.75 | 685 | OVERPOWERED | 克钩刺(100%) / 惧钉壳(50%) |
| 钉壳 | 86.1% | 31-5-0 | 4.42 | 498 | OVERPOWERED | 克钩刺(100%) / 惧链生(50%) |
| 井绳 | 70.8% | 25-10-1 | 1.35 | 575 | OVERPOWERED | 克钩刺(100%) / 惧链生(0%) |
| 镜卫 | 68.1% | 24-11-1 | 1.32 | 605 | OVERPOWERED | 克钩刺(100%) / 惧链生(0%) |
| 风镰 | 61.1% | 22-14-0 | 1.15 | 616 | STRONG | 克钩刺(100%) / 惧钉壳(0%) |
| 震锤 | 38.9% | 14-22-0 | 0.61 | 396 | WEAK | 克磁环(100%) / 惧风镰(0%) |
| 闪弧 | 36.1% | 13-23-0 | 0.69 | 410 | WEAK | 克钩刺(100%) / 惧风镰(0%) |
| 钩刺 | 19.4% | 7-29-0 | 0.18 | 241 | UNDERPOWERED | 克折星(100%) / 惧风镰(0%) |
| 磁环 | 13.9% | 5-31-0 | 0.50 | 439 | UNDERPOWERED | 克钩刺(75%) / 惧风镰(0%) |
| 折星 | 11.1% | 4-32-0 | 0.48 | 381 | UNDERPOWERED | 克磁环(50%) / 惧震锤(0%) |

### 2v2 破阵擂台乱斗（`--mode=brawl --matches=3 --seed=20261227`，120 局，流派 A）
- **胜率标准差**: `17.3%` | **极差**: `60.9%` | **异常离群**: `4 位`

| 骑士 | 胜率 | 战绩(胜-负-平) | K/D | 场均伤害 | 状态 | 最优/最劣对位 |
|---|---:|---|---:|---:|---|---|
| 链生 | 84.0% | 42-8-0 | 2.38 | 1044 | OVERPOWERED | 克闪弧(100%) / 惧链生(50%) |
| 井绳 | 71.2% | 37-15-0 | 2.34 | 1358 | OVERPOWERED | 克折星(100%) / 惧井绳(50%) |
| 风镰 | 55.8% | 24-19-0 | 1.26 | 1085 | BALANCED | 克钩刺(89%) / 惧链生(14%) |
| 镜卫 | 50.0% | 27-27-0 | 0.92 | 1025 | BALANCED | 克钩刺(89%) / 惧链生(17%) |
| 钉壳 | 49.0% | 25-26-0 | 1.07 | 662 | BALANCED | 克钩刺(75%) / 惧链生(13%) |
| 震锤 | 49.0% | 24-25-0 | 0.70 | 752 | BALANCED | 克风镰(83%) / 惧链生(8%) |
| 磁环 | 42.5% | 20-27-0 | 0.64 | 589 | BALANCED | 克钩刺(78%) / 惧链生(9%) |
| 闪弧 | 42.5% | 17-23-0 | 0.72 | 806 | BALANCED | 克折星(80%) / 惧链生(0%) |
| 折星 | 27.3% | 15-40-0 | 0.54 | 646 | UNDERPOWERED | 克钩刺(64%) / 惧井绳(0%) |
| 钩刺 | 23.1% | 9-30-0 | 0.35 | 397 | UNDERPOWERED | 克钩刺(50%) / 惧镜卫(11%) |

### 基线根因初判
1. **钩刺（1v1 19.4% / 2v2 23.1%，头号垫底）**：直接发现明显 AI 缺陷——`simpleBot.ts` 中 `pickHookAction` **从未释放 2 号核心技【连刺】**（完全漏掉 `cds[1]`），且 1 号技【钩矛】被限制为 35% 概率才放，导致场均伤害仅 241/397。
2. **链生（1v1 94.4% K/D 17.75 / 2v2 84.0%，头号超模）**：定位为护阵奶辅，但常驻被动+盾脉贴脸+援勾+扰锋+均血五重叠加导致单挑输出全游第一（685）且自带巨额回血与 45% 减伤。
3. **钉壳（1v1 86.1% / 2v2 49.0%）**：2v2 已平衡，但 1v1 环境下被动甲垒+高反伤+355 血极难被单人击穿。
4. **井绳（1v1 70.8% / 2v2 71.2%，2v2 场均伤 1358 全游断层第一）**：双心连爆流 A 持续爆发过高。
5. **折星（1v1 11.1% / 2v2 27.3%）与磁环（1v1 13.9% / 2v2 42.5%）**：依赖弹壁/几何与连招，AI 施法与单挑兑子伤害偏低。

---

## Round 1（针对头号强弱离群：钩刺 AI 补齐 + 链生单挑吸血/被动收敛）

### 根因与改动
1. **钩刺（AI 缺陷修复，零数值加强）**：[`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts) 中 `pickHookAction` 针对启用底盘的实战骑士补齐招牌连招（近身优先 `2·连刺`、中距稳定 `1·钩矛`、射程内 `3·盾冲`、10.5 格内 `5·必杀`），保留非底盘旧 M5 单元测试兼容路径。
2. **链生（保留全额疗友身份，收敛单挑吸血与自动被动）**：
   - [`heroArchetype.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/heroes/heroArchetype.ts)：被动内冷 `6.5s → 9.5s`；
   - [`heroPassives.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/heroPassives.ts)：无近旁友/敌目标时不再空放免费信标；
   - [`chainCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/chainCaster.ts)：实战底盘下被动连敌灼烧缩至 `0.55×`（真正「微灼敌骑」而疗友保持 100%），盾脉贴脸吸血/跳伤按 `0.62×` 收敛，流派 A 扰锋/援勾对自身回血收敛而对友军保持全额。

### 复测数据（vs Baseline）
- **1v1 镜像对决**：标准差 `28.7% → 27.0%`（`-1.7%`），极差 `83.3% → 80.5%`
  - **钩刺**：`19.4% → 50.0%`（K/D `0.18 → 0.71`，场均伤 `241 → 454`，直接回归 BALANCED）
  - **链生**：`94.4% → 66.7%`（K/D `17.75 → 1.88`，场均伤 `685 → 526`）
- **2v2 破阵擂台**：标准差 `17.3% → 15.1%`（`-2.2%`），极差 `60.9% → 47.5%`（`-13.4%`）
  - **链生**：`84.0% → 68.0%`（K/D `2.38 → 1.59`，场均伤 `1044 → 863`）
  - **钩刺**：`23.1% → 25.6%`（场均伤 `397 → 642`，`+62%`）
- **Node 单测**：`31/31` 全绿。
- **决策**：保留 Round 1，进入 Round 2 针对跨模式头号超模 **井绳**（1v1 73.6% / 2v2 71.2%，2v2 场均伤 1295）与跨模式垫底 **折星**（1v1 13.9% / 2v2 23.6%）。

---

## Round 2（跨模式强弱收口：井绳被动/流派 A 爆伤收敛 + 折星 AI 瞄准/拉距修复与星镖微调）

### 根因与改动
1. **井绳（2v2 场均伤 1295 断层第一）**：
   - [`heroArchetype.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/heroes/heroArchetype.ts)：被动内冷 `7.0s → 10.5s`（与 11s 技能原 CD 对齐）；
   - [`wellCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/wellCaster.ts)：实战底盘下自动触发的 0 前摇索爆脉冲按 `0.72×` 缩放，流派 A 换位双爆/落桩砸地/回索终爆微调收敛（`16→10` / `28→20` / `18→12`），保留非底盘单元测试零侵入。
2. **折星（1v1 13.9% / 2v2 23.6% 双模式垫底）**：
   - [`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts)：修复致命 AI 缺陷——`pickPrismAction` 之前误把朝墙走位向量 `(jx, jy)` 当作技能方向，导致飞梭/锁舵/必杀往空墙乱射！现改为精准瞄向预判敌骑坐标并**先立斜板再射飞梭**以触发 3A 三散射；同时 `computeHeroPersonalityAim` 补齐星镖冷却期内切向拉距风筝节奏；
   - [`collisionDamage.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/collisionDamage.ts)：折射星镖基础伤 `13.5+4.5 → 16.5+5.5`、柔和击退 `1.15 → 2.2`；
   - [`prismKit.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/heroes/prismKit.ts)：飞梭基础伤 `22 → 26`，必杀星轨狂飙 `32 → 38`。

### 复测数据（vs Round 1 / Baseline）
- **1v1 镜像对决**：标准差 `28.7% → 27.0% → 25.8%`，异常离群 `7 → 6`
  - **井绳**：`73.6% → 55.6%`（直接进入 BALANCED）
  - **折星**：`13.9% → 40.3%`（`+26.4%`，场均伤 `397 → 517`）
- **2v2 破阵擂台**：标准差 `17.3% → 15.1% → 14.6%`，异常离群 `4 → 3`
  - **链生**：`84.0% → 68.0% → 58.0%`（进入 `40%~60%` 健康区间）
  - **折星**：`23.6% → 38.2%`（`+14.6%`，场均伤 `674 → 824`）
- **Node 单测**：`31/31` 全绿。
- **阶段发版**：作为首波平衡里程碑发布 `v0.0.171`（`605c8f4`，GitHub Pages Run `52136513037` 绿灯），随后进入 **Round 3** 攻坚 **钉壳**（1v1 86.1% / 2v2 66.7%）与 **磁环**（1v1 2.8% / 2v2 40.4%）。

---

## Round 3（磁环 AI 修复 + 钉壳甲垒/续航收敛）

### 根因与改动
1. **磁环（1v1 2.8% 垫底 — 重大 AI 缺陷）**：
   - [`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts)：修复 `pickRingAction` 三重缺陷——① 攻防技能改为瞄准预判敌骑方向而非贴墙走位向量 `(jx, jy)`；② `slideWalls` 激活后二段主动按 3 朝敌骑超导强弹（14.2 速 + 主动撞窗 + 30 磁暴冲击），根治之前贴墙空滑 4 秒不弹出的问题；③ 仅贴近边墙时才朝墙施放 `3·壁行` 立刻充能并收紧贴墙寻路半径（`5.2 → 3.8`），调整 `4·囚环 → 2·斥波` 连招顺序。
2. **钉壳（1v1 86.1% K/D 4.73 / 2v2 66.7% — 甲垒覆盖率与总续航过高）**：
   - [`heroArchetype.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/heroes/heroArchetype.ts) & [`heroPassives.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/heroPassives.ts)：被动内冷 `8.5s → 12.0s`，触发重击门槛 `14 → 18`；
   - [`nailCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/nailCaster.ts) & [`physicsStep.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/physicsStep.ts)：实战底盘下收敛甲垒减伤倍率（`×0.4 → ×0.5`）、持续（`3.5+1.0s → 2.8+0.6s`）、开甲/未破甲回血（`14/28 → 8/16`）、刺盾主动反击伤/回血（`36/16 → 28/8`）及 3A 盾量/延甲（`26/+1.5s → 16/+0.8s`），完整保留重装静态铁砧减伤 15%、披甲反刺 12 与原单测零侵入。

### 复测数据（vs Round 2 / Baseline）
- **1v1 镜像对决**：标准差 `28.7% → 25.8% → 22.9%`（`-2.9%`），极差 `83.3% → 72.2%`（`-11.1%`）
  - **磁环**：`2.8% → 25.0%`（`+22.2%`，K/D `0.50 → 0.66`，纯 AI 修复成效显著）
  - **钉壳**：`86.1% → 77.8%`（K/D `4.73 → 1.63`，极端统治力大幅回落）
- **2v2 破阵擂台**：标准差 `17.3% → 14.6% → 13.5%`（`-1.1%`），极差 `54.5% → 44.4%`（`-10.1%`），**7/10 骑士已落入 `40%~60%`**
  - **钉壳**：`66.7% → 56.9%`（回归 BALANCED）
  - **折星**：`38.2% → 43.6%`（回归 BALANCED）
  - **井绳**：`75.0% → 63.5%`（由 OP 回落至 STRONG）
- **Node 单测**：`31/31` 全绿。
- **决策**：保留 Round 3，进入 **Round 4** 攻坚 1v1 头号超模 **镜卫**（1v1 80.6% / 2v2 57.4%）与 1v1 垫底 **闪弧**（1v1 8.3% / 2v2 40.0%）。

---

## Round 4（镜卫流派 A 账本/保底收敛 + 闪弧 AI 射程/直插收割/虚影破影斩修复）

### 根因与改动
1. **镜卫（1v1 80.6% 头号超模 / 2v2 57.4%）**：
   - [`heroArchetype.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/heroes/heroArchetype.ts)：被动内冷 `7.0s → 10.5s`；
   - [`mirrorCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/mirrorCaster.ts)：实战底盘下收敛流派 A 折光免费账本保底（`28 → 16`）、折光回闪伤（`28 → 16`）、反照保底/上限/镜壁增伤（`30→20` / `90→78` / `+16→+10`）与裂镜 3A 入账/回血/刷冷（`40→30` / `15→10` / `-2.5s→-1.5s`），保留「受击入账→反照重炮→镜壁折射」完整玩法，非底盘单元测试零侵入。
2. **闪弧（1v1 8.3% 垫底 / 2v2 40.0% — 三重 AI 缺陷，零数值加强）**：
   - [`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts)：① 修复 `computeHeroPersonalityAim` 贴身握有主动撞窗/回印/淬毒枪尖时仍在外围绕圈不直插刺背的问题；② 修复 `pickArcAction` 侧闪超距空放（`range+1.8 → range-0.1`）与回印朝侧翼偏瞄；③ 放行 `arcPhaseCancelReady` 让闪弧在虚影期间近身二段提前现身劈出破影斩 + 重置枪尖 + 开撞窗。

### 复测数据（vs Round 3 / Baseline）
- **1v1 镜像对决**：标准差 `28.7% → 25.8% → 22.9% → 19.3%`（本轮 `-3.6%`，累计 `-9.4%`），极差 `83.3% → 61.1%`（`-22.2%`），异常离群 `7 → 6`
  - **镜卫**：`80.6% → 58.3%`（直接进入 `40%~60%` 健康区，2v2 保持 `57.4%` 双模式均衡！）
  - **闪弧**：`8.3% → 27.8%`（`+19.5%`，场均伤 `378 → 521` `+38%`，K/D `0.50 → 0.83`）
- **2v2 破阵擂台**：标准差 `15.2%`（闪弧 `40.0% → 60.0%` 升至健康区上限，场均伤 `815 → 1039`，带动链生 `74.0%` / 井绳 `67.3%` 与磁环 `29.8%` / 钩刺 `23.1%` 分化凸显）
- **Node 单测**：`31/31` 全绿。
- **阶段发版**：作为第二波平衡里程碑发布 `v0.0.172`（`bfa0d46`，GitHub Pages Run `52138373069` 绿灯），随后进入 **Round 5** 攻坚跨模式头号超模 **链生**（1v1 72.2% / 2v2 74.0%）与跨模式头号垫底 **磁环**（1v1 19.4% / 2v2 29.8%）。

---

## Round 5（链生跨模式沉默/减伤/均血收敛 + 磁环辉环磁盾与贴壁强弹增强）

### 根因与改动
1. **链生（1v1 72.2% / 2v2 74.0%，跨模式头号超模）**：
   - [`chainCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/chainCaster.ts)：实战底盘下收敛 `4·扰锋` 群体沉默时长（`2.5s → 1.4s`）与范围伤（`28 → 20`）、`2·盾脉` 减伤倍率（`×0.55 → ×0.68`）与吸血/爆裂倍率、`3·援勾` 敌伤（`26 → 18`）与护佑盾/回血，保留完整疗友身份；
   - [`chainEqualize.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/chainEqualize.ts)：实战底盘下均血对敌真伤封顶 `90 → 65`、保底直伤 `42 → 32`、我方额外回血 `10% → 6%`，纯公式 `verifyChainUlt` 零侵入。
2. **磁环（1v1 19.4% / 2v2 29.8%，跨模式头号垫底）**：
   - [`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts)：修复 `pickRingAction` 贴壁滑行尚未触墙就提前二段弹出导致失去 14.2 速超导撞击的缺陷（改为贴壁 `<=1.55` 或贴身 `<=3.2` 才弹），且敌骑靠墙时优先瞬发 `2·斥波` 触发壁震双爆；
   - [`heroArchetype.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/heroes/heroArchetype.ts)、[`ringCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/ringCaster.ts) & [`trapZones.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/trapZones.ts)：被动 `超导辉环` 内冷 `7.5s → 5.5s`，实战底盘展开辉环赋予 `24` 点磁护盾（3s）并小幅补强脉冲/磁场 DPS（`12→16`）、斥波（`24→30`）、囚环开阵与 4A 电网（`16→22` / `10→14`）、贴壁磁暴冲击（`30→38`）。

### 复测数据（vs Round 4 / Baseline）
- **1v1 镜像对决**：标准差 `28.7% → 19.3% → 18.1%`（连续 5 轮单调下降！），极差 `83.3% → 58.3%`（`-25.0%`）
  - **磁环**：`19.4% → 55.6%`（`+36.2%`，直接从垫底跃入 BALANCED！K/D `0.63 → 0.96`，场均伤 `453 → 542`）
  - **链生**：`72.2% → 66.7%`（K/D `1.62 → 1.24`，场均伤 `520 → 437`）
- **2v2 破阵擂台**：异常离群 `4 → 3`，**6/10 骑士进入 `40%~60%`**
  - **链生**：`74.0% → 59.0%`（`-15.0%`，回归 `40%~60%` 健康区！）
  - **磁环**：`29.8% → 40.4%`（`+10.6%`，双模式同步回归 `40%~60%`！）
- **Node 单测**：`31/31` 全绿。
- **决策**：保留 Round 5，进入收官 **Round 6** 攻坚双模式垫底 **钩刺**（1v1 22.2% / 2v2 15.4%）与 2v2 头号超模 **井绳**（2v2 73.1% — 修复必杀 5 根蛛网线圆心叠加瞬爆 170 伤的实锤 Bug！）。

---

## Round 6（井绳必杀 5 线叠伤 Bug 修复 + 钩刺 AI 预判、无畏冲锋霸体与破阵协同护盾）

### 根因与改动
1. **井绳（2v2 73.1%、场均伤 1174+ 断层第一 — 实锤叠加 Bug）**：
   - [`wellCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/wellCaster.ts)：修复必杀【蛛网漫天】`activeUltNet` 中 5 道放射蛛网线各自独立维护 `hitIcds` 的 Bug——此前敌骑处于蛛网中心交汇处会同帧吃满 `5 × 34 = 170` 瞬爆伤（每 0.9s 重复一次）；改为整张蛛网共享单一 `hitIcds` 冷却表，完整保留大范围封锁与持续拉扯体验。
2. **钩刺（1v1 22.2% / 2v2 15.4% 双模式垫底 — AI 瞄准 + 必杀易打断 + 团战零协同防线）**：
   - 经 4 次严谨对照校准（按协议回退了 Attempt 1 多项叠伤/自盾导致 1v1 过冲至 91.7%、以及 Attempt 3 连刺自回导致 1v1 过冲至 66.7% 的改动），最终保留最小幅度、贴合「破阵锁链 · 稳控协同」身份的精准改动：
   - [`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts)：`pickHookAction` 补齐预判敌骑坐标 `(leadX, leadY)` 瞄准与低血线（`<32% HP`）防白给开大门槛；
   - [`hookUlt.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/hookUlt.ts) & [`skillCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/skillCaster.ts)：实战底盘下缩短必杀三步后撤节拍（`0.87s → 0.55s`，原伤害 `56` 不变）并赋予无畏冲锋霸体免疫常规打断与 `30` 点蓄威护盾；`1·钩矛` 命中敌骑获 `10` 点自盾并为 7.5 格内友军赋予 `22` 点破阵协同护盾，`3A·盾冲` 撞敌护盾微调至 `28` 点（2.4s）并向 6.0 格内友军共享 `18` 点阵线护盾（1v1 无队友时不生效，不打破单挑均衡）。

### 终轮复测数据（`v0.0.173` · 流派 A 满配）

#### 1v1 三回合镜像对决（`--mode=duel --matches=2 --seed=20261227`，180 局）
- **胜率标准差**: `28.7% → 17.9%`（**连续 6 轮单调下降，累计 `-10.8%`**）| **极差**: `83.3% → 66.7%`（`-16.6%`）| **异常离群**: `7 位 → 3 位`

| 骑士 | 基线胜率 | 终轮胜率 | 变化 | 战绩(胜-负-平) | K/D | 场均伤害 | 状态 | 最优/最劣对位 |
|---|---:|---:|---:|---|---:|---:|---|---|
| 钉壳 | 86.1% | 80.6% | -5.5% | 29-7-0 | 1.64 | 431 | OVERPOWERED | 克磁环(100%) / 惧镜卫(50%) |
| 风镰 | 61.1% | 69.4% | +8.3% | 25-11-0 | 1.38 | 615 | OVERPOWERED | 克井绳(100%) / 惧钉壳(0%) |
| 链生 | 94.4% | 63.9% | -30.5% | 23-13-0 | 1.13 | 422 | STRONG | 克闪弧(100%) / 惧风镰(25%) |
| 磁环 | 13.9% | 54.2% | +40.3% | 19-16-1 | 1.00 | 544 | BALANCED | 克钩刺(75%) / 惧钉壳(0%) |
| 钩刺 | 19.4% | 51.4% | +32.0% | 17-16-3 | 0.87 | 488 | BALANCED | 克闪弧(100%) / 惧风镰(25%) |
| 井绳 | 70.8% | 48.6% | -22.2% | 17-18-1 | 0.94 | 466 | BALANCED | 克闪弧(100%) / 惧风镰(0%) |
| 镜卫 | 68.1% | 44.4% | -23.7% | 16-20-0 | 0.92 | 519 | BALANCED | 克闪弧(100%) / 惧折星(0%) |
| 震锤 | 38.9% | 37.5% | -1.4% | 12-21-3 | 0.68 | 387 | WEAK | 克闪弧(100%) / 惧风镰(0%) |
| 折星 | 11.1% | 36.1% | +25.0% | 12-22-2 | 1.02 | 506 | WEAK | 克镜卫(100%) / 惧风镰(0%) |
| 闪弧 | 36.1% | 13.9% | -22.2% | 5-31-0 | 0.73 | 512 | UNDERPOWERED | 克磁环(50%) / 惧震锤(0%) |

#### 2v2 破阵擂台乱斗（`--mode=brawl --matches=3 --seed=20261227`，120 局）
- **胜率标准差**: `17.3% → 13.2%`（**历史新低，累计 `-4.1%`**）| **极差**: `60.9% → 39.4%`（**`-21.5%`**）| **异常离群**: `4 位`

| 骑士 | 基线胜率 | 终轮胜率 | 变化 | 战绩(胜-负-平) | K/D | 场均伤害 | 状态 | 最优/最劣对位 |
|---|---:|---:|---:|---|---:|---:|---|---|
| 镜卫 | 50.0% | 71.3% | +21.3% | 38-15-1 | 1.28 | 962 | OVERPOWERED | 克风镰(91%) / 惧镜卫(50%) |
| 井绳 | 71.2% | 65.4% | -5.8% | 34-18-0 | 1.48 | 1123 | OVERPOWERED | 克折星(93%) / 惧镜卫(25%) |
| 闪弧 | 42.5% | 62.5% | +20.0% | 25-15-0 | 1.03 | 1099 | STRONG | 克钩刺(100%) / 惧钉壳(33%) |
| 链生 | 84.0% | 57.0% | -27.0% | 28-21-1 | 1.01 | 696 | BALANCED | 克磁环(91%) / 惧镜卫(38%) |
| 钉壳 | 49.0% | 50.0% | +1.0% | 25-25-1 | 0.94 | 656 | BALANCED | 克磁环(80%) / 惧镜卫(13%) |
| 震锤 | 49.0% | 44.9% | -4.1% | 22-27-0 | 0.79 | 772 | BALANCED | 克磁环(67%) / 惧镜卫(18%) |
| 风镰 | 55.8% | 44.2% | -11.6% | 19-24-0 | 1.14 | 1166 | BALANCED | 克钩刺(89%) / 惧镜卫(9%) |
| 钩刺 | 23.1% | 35.9% | +12.8% | 14-25-0 | 0.88 | 812 | WEAK | 克折星(55%) / 惧闪弧(0%) |
| 折星 | 27.3% | 33.6% | +6.3% | 18-36-1 | 0.69 | 847 | UNDERPOWERED | 克折星(50%) / 惧井绳(7%) |
| 磁环 | 42.5% | 31.9% | -10.6% | 15-32-0 | 0.83 | 861 | UNDERPOWERED | 克折星(60%) / 惧链生(9%) |

---

## 流派 B 双模式抽查（`--branch=b --seed=20261227` · `v0.0.173`）

### 1v1 流派 B（`--mode=duel --matches=1 --branch=b`，90 局）
- **胜率标准差**: `17.0%` | **极差**: `66.7%` | **异常离群**: `3 位`
- **关键分布**：链生 `83.3%`（OP）、钩刺 `66.7%`（OP）、钉壳 `61.1%`（STRONG）、**井绳 `50.0%` / 闪弧 `50.0%` / 震锤 `50.0%` / 镜卫 `44.4%`**（全部居中 BALANCED）、风镰 `38.9%` / 折星 `38.9%`（WEAK）、磁环 `16.7%`（UNDERPOWERED）。

### 2v2 流派 B（`--mode=brawl --matches=2 --branch=b`，80 局）
- **胜率标准差**: **`10.7%`** | **极差**: **`33.2%`** | **异常离群**: **`2 位`**（**7/10 骑士接近或位于 `40%~60%`**）
- **关键分布**：链生 `65.7%`（OP）、闪弧 `61.5%`（STRONG）、井绳 `60.0%`（STRONG）、钩刺 `58.3%`（STRONG）、**风镰 `50.0%` / 镜卫 `50.0%` / 钉壳 `50.0%` / 震锤 `41.2%`**、磁环 `35.7%`（WEAK）、折星 `32.5%`（UNDERPOWERED）。

### 跨流派 A / B 诊断结论
1. **闪弧（1v1 流派 A `13.9%` vs 流派 B `50.0%`）**：底盘并不弱，问题聚焦在流派 A（一闪背刺流）对严格背刺角度与单挑换血的高门槛，以及 AI 绕背判定。
2. **钉壳（1v1 流派 A `80.6%` vs 流派 B `61.1%`）与风镰（1v1 流派 A `69.4%` vs 流派 B `38.9%`）**：1v1 偏高明确来自流派 A 的重甲自愈循环与双刀交叉爆发，而非基础属性超模。
3. **链生流派 B（1v1 `83.3%` / 2v2 `65.7%`）**：`锁魂裁决流`（1B 裁决炎链 22 伤/秒 + 2B 爆脉 38 伤眩晕 + 4B 断脉易伤刷冷）存在偏高分支风险，下轮需定向微调。
4. **磁环流派 B（1v1 `16.7%` / 2v2 `35.7%`）**：`simpleBot.ts` 中 `pickRingAction` 按流派 A 推墙壁震逻辑放 `2·斥波`，未适配流派 B 反转吸拉（逆磁引力波）。

---

## 6 轮收敛总览与下阶段建议（Wave 4）

| 轮次 | 版本 | 调优对象 | 1v1 标准差 | 1v1 离群 | 2v2 标准差 | 2v2 极差 | 核心进展 |
|---|---|---|---:|---:|---:|---:|---|
| Baseline | `v0.0.170` | — | 28.7% | 7 | 17.3% | 60.9% | 基线建档 |
| Round 1 | `v0.0.171` | 钩刺 + 链生 | 27.0% | 7 | 15.1% | 47.5% | 钩刺补齐连刺 AI，链生单挑吸血收敛 |
| Round 2 | `v0.0.171` | 井绳 + 折星 | 25.8% | 6 | 14.6% | 54.5% | 修复折星瞄墙 AI，井绳双心叠爆收敛 |
| Round 3 | `v0.0.172` | 钉壳 + 磁环 | 22.9% | 6 | 13.5% | 44.4% | 修复磁环壁行二段弹，钉壳 2v2 回正 |
| Round 4 | `v0.0.172` | 镜卫 + 闪弧 | 19.3% | 6 | 15.2% | 50.9% | 镜卫 1v1 精准收敛，闪弧三项 AI 修复 |
| Round 5 | `v0.0.173` | 链生 + 磁环 | 18.1% | 4 | 15.8% | 57.7% | 链生 2v2 回归均衡，磁环 1v1 跃升 55.6% |
| **Round 6** | **`v0.0.173`** | **井绳 + 钩刺** | **17.9%** | **3** | **13.2%** | **39.4%** | **修复井绳 5 线叠伤 Bug，钩刺 1v1 51.4% 居中、2v2 创历史新低** |

### 下阶段（Wave 4）优先建议
1. **震锤 AI 侧偏修复（P0）**：`simpleBot.ts` 中 `computeHeroPersonalityAim` 在近敌且奔袭未蓄满时会把走位向量侧偏 `51°`，而 `pickQuakeAction` 直接复用该 `(jx, jy)` 施放重挥/裂隙/跃砸/陨星导致近身空技；改为单独瞄向预判敌骑可无损抬升震锤 1v1/2v2 手感与胜率。
2. **钉壳 1A vs 2v2 拆解（P1）**：钉壳 2v2 已稳定 `50.0%`，1v1 仍 `80.6%`（流派 B 仅 `61.1%`），宜微敛 1A 单挑静态反刺/未破甲回血或引入“近旁多敌增幅”机制以收窄 1v1/2v2 剪刀差。
3. **风镰 1A 双刀 + 闪弧 1A 背刺收口（P1）**：微敛风镰 1A 副刃倍率（`0.6 → 0.45`）并优化闪弧 1A 在 1v1 的侧闪绕背角度判定，双双将 1v1 标准差进一步压入 `<= 10%`。
4. **镜卫 2v2 账本系数 & 链生流派 B（P2）**：镜卫在 2v2 易吃两人集火极速填满反照账本（`71.3%`），宜对 2v2 多源入账加衰减阈值；同时适度收敛链生 1B 裁决炎链与 2B 爆脉伤害，并为磁环流派 B 补齐 AI 吸拉判定。

---

# 持续工程与体验 5 轮优化日志（`v0.0.174` ~ `v0.0.178`）

## 工程优化 Round 1（`v0.0.174` · P1 平衡性离群深收口）

### 根因与改动
1. **震锤 AI 近身 51° 侧偏空技修复**：[`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts) 中 `pickQuakeAction` 补齐 `leadPos` 预判敌骑瞄准，保留走位侧绕蓄势手感的同时彻底消除近身重挥/裂隙/跃砸/陨星朝侧翼放空的问题。
2. **钉壳 1A 单挑剪刀差收窄**：[`nailCombat.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/nailCombat.ts) 保留单次 12 点铁棘反伤并将内冷微延至 `1.15s`；[`nailCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/nailCaster.ts) & [`physicsStep.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/physicsStep.ts) 收敛 1A 实战开甲自愈（`8 → 6`）与未破甲修缮（`16 → 10`），定向收敛 1v1 而保持 2v2 稳健。
3. **风镰 1A 双刀 + 闪弧 1A 背刺收口**：[`galeFields.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/galeFields.ts) & [`galeCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/galeCaster.ts) 实战底盘收敛 1A 副刃倍率（`0.6 → 0.42`）与 3A 残影斩（`18 → 12`）；[`arcCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/arcCaster.ts) 为 1A 侧闪落地赋予 `24` 点 / `1.5s` 惊雷护体盾以扛住单挑反手换血。
4. **镜卫 2v2 棱镜分光 & 链生流派 B 收敛**：[`mirrorCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/mirrorCaster.ts) 必杀同时照射 2+ 敌骑时触发 `0.78×` 分光且友军折光持续取 `0.6×`（1v1 零影响）；[`chainCaster.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/chainCaster.ts) 收敛实战 1B 裁决炎链基伤（`22 → 16`）与 2B 爆脉（`38 → 26`）。

### 量化对比（`v0.0.173` → `v0.0.174`，确定性种子 `20261227`）

| 压测维度 | 优化前 (`v0.0.173`) | 优化后 (`v0.0.174`) | 改善幅度 | 关键英雄收敛表现 |
|---|---:|---:|---:|---|
| **1v1 流派 A 标准差 / 极差** | 17.9% / 66.7% | **12.7% / 37.5%** | **-5.2% / -29.2%** | 震锤 `37.5%→52.8%`、闪弧 `13.9%→31.9%`、钉壳 `80.6%→69.4%`、风镰 `69.4%→63.9%` |
| **2v2 流派 A 标准差 / 离群** | 13.2% / 4 位 | **11.4% / 2 位** | **-1.8% / -2 位** | **8/10 骑士落入 `40%~60%`**，镜卫 `71.3%→59.3%`、震锤 `44.9%→55.1%`、钩刺 `35.9%→41.0%`、磁环 `31.9%→40.4%` |
| **1v1 流派 B 标准差 / 极差** | 17.0% / 66.7% | **13.9% / 47.2%** | **-3.1% / -19.5%** | 链生 B `83.3%→66.7%`、钉壳 B `61.1%→52.8%` |
| **2v2 流派 B 标准差 / 离群** | 10.7% / 2 位 | **11.8% / 2 位** | 稳健 | 链生 B `65.7%→54.3%` 回归 BALANCED，7/10 骑士位于 `44%~60%` |
| **自动化验证** | 31/31 单测 | **31/31 单测 + 全量 verify** | 零回归 | 未修改任何断言 |

---

## 工程优化 Round 2（`v0.0.175` · P2 移动端/桌面端实机 UI 与交互巡检修复）

### 实机巡检发现与根因修复
通过无头 Chromium 模拟 `844×390`（主流横屏手机）、`667×375`（小屏横屏手机）与 `1280×720`（桌面端）全场景巡检，定位并修复 3 类交互与触控缺陷：
1. **微型按钮触控热区偏小（`<30px`）**：
   - [`lobby-play-v2.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/lobby-play-v2.css) & [`lobby-base.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/lobby-base.css)：玩法抽屉关闭钮从 `18×18px` 升级至 `32×32px`、通用气泡关闭钮升至 `32×32px`、玩法卡片与展开钮 `min-height` 升至 `32px`；顶栏快捷换骑箭头（`28×32 → 38×38px`）、骑士铭牌（`min-height: 38px`）、二级页顶栏导航（`30 → 38px`）与皇冠宝箱眉栏（`26 → 34px`）同步抬升；
   - [`gear-forge-and-royale.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/gear-forge-and-royale.css) & [`lobby-bounties-and-playstyles.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/lobby-bounties-and-playstyles.css)：顶栏金币/火漆/引导胶囊与 `?`/`⚙` 方钮统一升至 `39px`，悬赏入口升至 `34px`；
   - [`base-hud.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/base-hud.css)：设置面板全部开关/存档钮由 `28px` 升至 `34px`。
2. **动态视口防裁切（`vh → dvh`）**：[`base-hud.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/base-hud.css) 与 [`lobby-play-v2.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/lobby-play-v2.css) 中弹窗/抽屉 `max-height` 切至 `dvh`（`min(88dvh, 640px)` / `calc(100dvh - 76px)`），避免移动浏览器地址栏展开时遮挡底部操作钮。
3. **移动端触屏滚屏白名单补全**：[`base-hud.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/base-hud.css) 与 [`lobby-bounties-and-playstyles.css`](file:///home/antigravity/sung1011/idea9_pinball/src/styles/lobby-bounties-and-playstyles.css) 为 `.armorySkillBaseDesc.isPanelDesc`、`.armorySkillDescPane`、`.lobbySkillPopover`、`.lobbyBountyGrid` 统一补齐 `touch-action: pan-y`、`-webkit-overflow-scrolling: touch` 与 `overscroll-behavior: contain`。

### 量化对比（`v0.0.174` → `v0.0.175`，无头 Chromium 实测）

| 巡检指标 | 优化前 (`v0.0.174`) | 优化后 (`v0.0.175`) | 改善幅度 |
|---|---:|---:|---:|
| **桌面 `1280×720` `<30px` 按钮（玩法抽屉 / 设置）** | `7 / 5`（共 12 处） | **`0 / 0`** | **-100% 清零** |
| **手机横屏 `844×390` 设置页 `<30px` 按钮** | `12` 处（含 5 处设置开关 + 7 处顶栏） | **`2` 处**（仅背景宝箱眉栏） | **-83.3%** |
| **手机横屏 `844×390` 帮助卡 `<30px` 按钮** | `9` 处 | **`2` 处** | **-77.8%** |
| **玩法抽屉关闭钮 / 玩法卡高度（桌面 / 844×390）** | `23px / 21px`（桌面 `27px`） | **`32px / 26px`（桌面 `32px`）** | **+39% / +24%** |
| **弹窗越界 / 触摸滚屏锁死 / 控制台报错** | `0 / 4 处缺白名单 / 0` | **`0 / 0 / 0`** | **全量闭环** |

---

## 工程优化 Round 3（`v0.0.176` · P3 超大模块无环拆解 #1：`simpleBot.ts`）

### 架构拆解与分包约束
将 `1,758` 行的 [`simpleBot.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/simpleBot.ts) 按严格单向无环 DAG 拆解为 4 个职责清晰的子模块，并同步纳入 [`vite.config.ts`](file:///home/antigravity/sung1011/idea9_pinball/vite.config.ts) `game-match` 分包规则，保持所有公开导出签名 100% 兼容：
1. [`botMath.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/bot/botMath.ts)（207 行，叶子模块）：向量归一、提前量预判、优先级选敌、墙距探测、`ActionSample` 构造与 `SimpleBotTickContext` 类型；
2. [`botPersonality.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/bot/botPersonality.ts)（266 行）：十骑士五类战斗走位人格映射与 `computeHeroPersonalityAim`；
3. [`botHeroActions.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/bot/botHeroActions.ts)（464 行）：十位骑士专属技能决策器与统一分发器 `pickHeroSkillAction`；
4. [`botModeSteering.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/bot/botModeSteering.ts)（651 行）：圣坛、皇家马球、破阵能量球、大逃杀、铁蹄狂飙、炙弹传劫、挑金环、皇家弹珠台与护城河避坑的全模式走位覆写 `applyModeSteering`。

### 量化对比（`v0.0.175` → `v0.0.176`）

| 工程指标 | 优化前 (`v0.0.175`) | 优化后 (`v0.0.176`) | 改善幅度 |
|---|---:|---:|---:|
| **`simpleBot.ts` 主文件行数** | `1,758 行` | **`369 行`** | **`-79.0%`（-1,389 行）** |
| **循环依赖 / TypeScript 警告** | `0` | **`0`（严格单向 DAG）** | 零循环 |
| **`game-core` / `game-match` 分包体积** | `391.24 kB / 96.31 kB` | **`391.24 kB / 96.64 kB`** | `game-core` 零增长（+0.00 kB），稳守 `<400 kB` |
| **180 局确定性 AI 行为一致性**（seed `20261227`） | `stdDev 12.7% / 钉壳 69.4% / 震锤 52.8%` | **`stdDev 12.7% / 钉壳 69.4% / 震锤 52.8%`** | **100.00% 逐局全同** |
| **自动化验证** | 31/31 单测 + 全量 verify | **31/31 单测 + 全量 verify** | 零回归 |

---

## 工程优化 Round 4（`v0.0.177` · P3 超大模块无环拆解 #2：`matchSession.ts`）

### 架构拆解与分包约束
继 `simpleBot.ts` 瘦身 79% 后，继续将仓库头号超大单文件 [`matchSession.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/matchSession.ts)（`3,359` 行）按严格单向无环 DAG 抽离出 3 个高内聚子模块至 `src/core/match/`（直接命中 [`vite.config.ts`](file:///home/antigravity/sung1011/idea9_pinball/vite.config.ts) 既有 `match\/[^/]+` 规则并归入 `game-match` 分包），所有公开导出与重导出 100% 向后兼容：
1. [`standings.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/match/standings.ts)（283 行）：活跃阵营判定 `activeTeamsForMatch`、全模式排位计分 `computeMatchStandings`、8 人赏金榜单同步 `syncBountyBallsOnBoard` 与缩圈火环快照 `computeMatchFireRing`；
2. [`altarEngine.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/match/altarEngine.ts)（361 行）：圣坛推车与中央铜钟柱独立状态机 `createAltarEngine`，统一封装轨道坐标、掠阵余温、双骑推速、撞钟寸进脉冲、防穿铜钟推离与快照导出；
3. [`knockoutResolver.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/match/knockoutResolver.ts)（913 行）：全模式击倒裁决与助攻击杀引擎（`latestMarkSource`、`latestEnemyMarkWithin`、`nearestOpposingRider`、`grantShutdownBounty`、`grantBountyKillSustain`、`resolveMatchKnockout`、`processMatchKnockouts`），覆盖赏金 ELO 转移、破阵擂台熔岩处决、3v3 车轮接力、吃鸡淘汰与铁蹄/弹珠台/挑环多模式分支。

### 量化对比（`v0.0.176` → `v0.0.177`）

| 工程指标 | 优化前 (`v0.0.176`) | 优化后 (`v0.0.177`) | 改善幅度 |
|---|---:|---:|---:|
| **`matchSession.ts` 主文件行数** | `3,359 行` | **`2,202 行`** | **`-34.4%`（-1,157 行）** |
| **循环依赖 / TypeScript 警告** | `0` | **`0`（严格单向 DAG）** | 零循环 |
| **`game-core` / `game-match` 分包体积** | `391.24 kB / 96.64 kB` | **`391.24 kB / 99.30 kB`** | `game-core` 零增长（+0.00 kB），稳守 `<400 kB` |
| **180 局确定性压测等价性**（seed `20261227`） | `stdDev 12.7% / 极差 37.5% / 钉壳 69.4%` | **`stdDev 12.7% / 极差 37.5% / 钉壳 69.4%`** | **100.00% 逐局全同** |
| **自动化验证** | 31/31 单测 + 全量 verify | **31/31 单测 + 全量 verify** | 零回归 |

---

## 工程优化 Round 5（`v0.0.178` · P4 自动化回归覆盖补强）

### 回归防线建设
针对第 1~4 轮修复的全部高价值平衡机制、AI 行为、双端触控布局与无环拆解模块，固化永久自动化回归守卫，确保后续迭代零退化且不增重运行时首包：
1. **新增 Node 纯逻辑回归套件** [`verifyWave4Regressions.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/verifyWave4Regressions.ts)（注册至 [`runNodeVerifies.ts`](file:///home/antigravity/sung1011/idea9_pinball/src/core/runNodeVerifies.ts)，受 `vite.config.ts` `verify[^/]+` 懒分包隔离，`game-core` 零增长）：
   - 井绳必杀【蛛网漫天】5 线圆心共享 `0.9s` 受击内冷断言（锁定防 `5×34=170` 叠伤回归）；
   - 震锤 AI `pickQuakeAction` 直线预判瞄准断言（在保留 `computeHeroPersonalityAim` 51° 侧绕蓄势的同时强制 `dot > 0.98` 瞄准敌骑）；
   - 镜卫必杀 2v2 多敌 `0.78×` 棱镜分光与 `0.6×` 友军折光持续断言（同步比对 1v1 全额基准）；
   - 闪弧 1A 实战底盘侧闪落点 `24 点 / 1.5s` 惊雷护体盾断言；
   - 钩刺 1·钩矛命中自身 `10` 盾 + `7.5` 格内友军 `22` 盾 + 超距友军 `0` 盾断言；
   - 新拆无环子模块 [`createAltarEngine`](file:///home/antigravity/sung1011/idea9_pinball/src/core/match/altarEngine.ts)（圣坛推进、掠阵余温衰减、撞钟寸进及内冷防连撞）与 [`computeMatchStandings`](file:///home/antigravity/sung1011/idea9_pinball/src/core/match/standings.ts)（四阵营同分破平排序）独立单元测试。
2. **扩充无头浏览器实检** [`verify-browser.mjs`](file:///home/antigravity/sung1011/idea9_pinball/scripts/verify-browser.mjs) 第三阶段「双端布局与触屏滚屏回归守卫」：
   - **桌面 `1280×720`**：强校验设置弹窗（`.settingsPanel`）与玩法抽屉（`.lobbyModeDrawer.isOpen`）内 `<30px` 微型按钮数 `= 0` 且零视口越界；
   - **手机横屏 `844×390`（CDP 触摸仿真）**：强校验整页零横向滚动溢出、弹窗与抽屉零裁切越界、且抽屉/设置/骑士名册滚动容器均放行 `touch-action: pan-y`（零 `none` 锁死陷阱）与零控制台报错。

### 量化对比（`v0.0.177` → `v0.0.178`）

| 质量守卫指标 | 优化前 (`v0.0.177`) | 优化后 (`v0.0.178`) | 提升幅度 |
|---|---:|---:|---:|
| **Node 自动化单测套件数** | `31 项` | **`32 项`（+6 组 Wave 4 定向回归断言，耗时仅 `11ms`）** | **+1 专项套件 / 32/32 全绿** |
| **浏览器 E2E 守卫阶段** | `2 阶段`（启动自检 + 桌面 PWA） | **`3 阶段`（新增桌面热区 + `844×390` 触摸横屏滚屏守卫）** | **+1 双端实机守卫阶段** |
| **跨轮修复永久回归锁定** | 仅人工复测 | **平衡机制 ×5 + 无环子模块 ×2 + 双端 UI/滚屏全自动拦截** | **CI 每次 push 自动阻断回归** |
| **`game-core` / `game-match` 分包体积** | `391.24 kB / 99.30 kB` | **`391.24 kB / 99.30 kB`** | **+0.00 kB 零体积代价** |

---

## 5 轮持续工程与体验优化总览（`v0.0.174` ~ `v0.0.178`）

| 轮次 | 版本 | 优先级主题 | 核心量化成果 | GitHub Actions 部署 |
|---|---|---|---|---|
| Round 1 | `v0.0.174` | P1 平衡性离群深收口 | 1v1 标准差 `17.9%→12.7%`、极差 `-29.2%`；2v2 标准差 `13.2%→11.4%`、**8/10 骑士进 `40%~60%`**；流派 B 双线收敛 | ✓ `52143563939` |
| Round 2 | `v0.0.175` | P2 双端实机 UI 与交互巡检 | 桌面 `<30px` 按钮 `12→0 (-100%)`；手机横屏 `844×390` 微型按钮 `-78%~-83%`；全弹窗 `dvh` 适配 + 触屏滚屏白名单补全 | ✓ `52145498124` |
| Round 3 | `v0.0.176` | P3 超大模块无环拆解 #1 | `simpleBot.ts` `1,758→369 行 (-79.0%)`，拆分为 4 个单向无环子模块；180 局确定性压测 100% 全同；`game-core` +0 kB | ✓ `52146773030` |
| Round 4 | `v0.0.177` | P3 超大模块无环拆解 #2 | `matchSession.ts` `3,359→2,202 行 (-34.4%)`，抽离 `standings`/`altarEngine`/`knockoutResolver`；180 局确定性 100% 全同；`game-core` +0 kB | ✓ `52148609635` |
| Round 5 | `v0.0.178` | P4 自动化回归覆盖补强 | Node 单测 `31→32`（覆盖 5 项平衡修复 + 2 项新拆模块）；浏览器 CI 升至 3 阶段（锁定桌面热区 + `844×390` 移动端滚屏）；`game-core` +0 kB | 待推送验证 |





