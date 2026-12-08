export type ChangeLogItem = {
  title: string;
};

export type AppVersionEntry = {
  id: string;
  version: string;
  date: string;
  summary: string;
};

export type VersionGroup = {
  version: string;
  date: string;
  summaries: string[];
  ids: string[];
};

export type VersionState = {
  entries: AppVersionEntry[];
  grouped: VersionGroup[];
  history: VersionGroup[];
  installed: VersionGroup | null;
  pending: VersionGroup[];
  flash: string;
};

export type AppVersions = {
  getState: () => VersionState;
  subscribe: (listener: () => void) => () => void;
  refresh: () => Promise<void>;
  checkUpdate: () => Promise<void>;
  applyUpdate: () => Promise<void>;
  dispose: () => void;
};

export const APP_VERSION = {
  version: __APP_VERSION__,
  sha: __GIT_SHA__,
};

export const CHANGE_LOG: readonly ChangeLogItem[] = [
  { title: '大厅技能说明悬浮窗与「科技→训练」术语焕新：1) 匹配出战页补齐当前英雄全部 5 个技能六角徽章（四普通技 + 第五键必杀），点击任意技能图标不再跳转到第二页签，改为原位弹出羊皮纸技能说明悬浮窗（展示技能名称、键位、冷却/能量与基础机制说明）；2) 若该技能当前已被训练加强（已解锁且启用），徽章亮起金星角标并在悬浮窗内额外展示琥珀金高亮「★ 加强说明」区块（暂停或未解锁则只展示基础说明），支持点击空白处、× 或再次点同图标收起；3) 全界面与提示文案统一由「科技 / 科技点」更新为「训练 / 训练点」（含底栏「骑士与训练」、局内顶右「训」面板、设置与 GM「训练点 +100」、结算与荣耀大道段位训练标签），原存档键名无损兼容' },
  { title: '调降战马操控灵敏度、强化重骑冲锋惯性与博弈感：1) 收紧高速转向——满速冲锋角速度由 74°/s 下调至 46°/s（冲锋锥收紧至 ±26°），压弯角速度下调至 54°–112°/s 并加大急拐掉速幅度，高速冲起来后不再能轻易大角度拐弯；2) 拉长勒马掉头缓冲与助跑——180° 勒马减速度降至 7.6–10.6（保留约 2.5 格犁地刹车滑步），收步回旋降至 66°–148°/s（180° 掉头由 0.7s 拉长至约 1.4s，掉头后轻蹬辅助由 5.4 降至 2.15），直道助跑至满速拉长至约 2.45s，让冲锋落空有真实惯性破绽；3) 松缰自然缓降与撞墙惩罚——松开方向输入不再自动满油门加速而是平缓收步，马颈前导角收紧至 48°–82° 增强人马一体感，擦墙/撞墙恢复明显掉速与反弹惩罚' },
  { title: '战马冲锋与真实转向掉头运动重构（告别冰壶滑行手感）：1) 持续前进渐进冲锋——取消常态奔袭时的冰壶式指数减速拖行，保持直行或前方 ±32° 矛线微调时按「沉稳蓄步→奔袭猛提速→极速铁骑冲锋」三段步态曲线越跑越快直抵极速（配合破风流线、马胸弓形气浪与四蹄跨步伸展，松手直行亦维持冲锋势头）；2) 真实压弯与三段式勒马掉头——中角度转向侧蹄抓地微收速并按马速自动收紧转弯半径，大角度拉缰掉头（>102°）触发「四蹄犁地急刹扬尘→后肢收步高速回旋（180° 掉头由 4.0s 缩至约 0.7s）→回正瞬间后肢蓄弹力蹬地起冲」，带 ±180° 旋向锁定防左右摆头；3) 马颈引颈控枪前导与贴栏掠行——高速初勒掉头时限制马身瞬间 180° 倒转彻底消除倒滑冰壶视觉，骑手与马尾随转向离心压弯倾侧，小角度擦碰围栏顺栏掠行不再像桌球弹飞' },
  { title: '全七英雄技能判定、联动机制与数值平衡全面优化：1) 对齐 2× 体型半径——磁环辉环半径 2.0→3.4、镜卫裂镜 2.2→3.3、井绳索爆 2.2→3.1、回索走廊计入马身容差，全部窄扇指向技补齐近距肩部角度容差；2) 闪弧机制闭环——侧闪落地赋追击速与主动撞窗，回印支持枪尖刺中（含掠刃毒刺）引爆，虚影撞窗延至 0.45s 并支持二段提前现身提速；3) 镜卫自撞修复与账本盘活——镜壁前置至 1.95 格（长 3.5 / 3.4s）根治生成卡身自弹，折光延长至 2.2s 且开启即获 14 保底账本，反照附 16 保底伤，裂镜自伤降至 16 仍满额入账 28（溅射 30），大招吃账本增幅且不再清空账本；4) 井绳连招打通——索爆不再炸毁场上索桩，易位减前摇降 CD 加伤并开撞窗与空放短 CD，大招绳阵期间持续向心拉敌；5) 钉壳坦度与连招——甲垒新增技能减伤（不判破甲）且回血提至 28，主动刺盾反伤 34 并强推开撞窗，钉锚定身延至 1.25s（空放 5s）；6) 链生与磁环平衡——盾脉粘附实装 45% 减伤并支持二段提前脱离，援勾朝向优先且弹敌附 16 伤，均血禁止奶敌且单次扣敌封顶 90，磁环壁行弹出提至 12.5 速（支持二段提前弹）且囚环回调至 3.0s；7) 钩刺手感升级——无畏冲锋三步后撤提速至 0.66s 并提升初速与转向角速度，蓄势满 0.45s 支持二段提前弹性弹出' },
  { title: '手机端技能按钮全面放大与防按空拇指热区优化：1) 普通四技能键直径由 60px 提升至 72–80px（矮屏横持保底 ≥68px，触控面积增大 45%–78%），第五键必杀放大至 76–86px（触控面积增大 80%+）并拉出主次层级；2) 键距拓宽至 10–12px 并自屏幕右下角微向内收至自然拇指弧区，瞄准「取消」胶囊放大至 72×36px；3) 新增技能栏外扩 14px 隐形热区垫与 18px 拇指边缘吸附（点在圆边外侧或两键缝隙自动触发最近技能键并反馈按压缩放，彻底杜绝按空与误触画布释放）' },
  { title: '修复 MacBook 16:10 与桌面浏览器全屏裁切战场左右两侧问题：1) 舞台适配由固定高 cover（在 16:10 屏上左右各裁掉 6.3 格导致出生马厩与马球球门出屏）升级为含 ±1.05 围墙与镶铜外框安全边距的全视野 contain，保证全分辨率 100% 看见左右边墙、四角马厩与皇家马球双侧球门；2) 取消切全屏/拉伸窗口时锁死旧窗口比例的限制，新增 fullscreenchange / webkitfullscreenchange / ResizeObserver 与多帧过渡追帧重算，适配 macOS 全屏动画；3) 外围新增深橡木观礼台拼板木缝与铜框承托顶底 HUD，同步优化 MacBook 大屏主大厅展台比例' },
  { title: '钩刺「2·连刺」命中手感全面优化：真实枪距由 2.2 格提升至 3.4 格（第 3 刺终结前探达 3.85 格）并计入敌方马身半径容差，彻底解决英雄 2 倍体型后贴身空刺问题；扇角由 40° 拓宽至 74° 且支持 2v2 扇面多目标横扫；前摇由 0.25s 缩短至 0.14s、连刺间隔缩至 0.12s，新增单刺 ±32° 智能微追侧滑敌骑、踏前追刺前冲动量、前两刺轻滞敌留人与 0.4s 终结硬直，并同步对齐瞄准扇形预览与枪影受击冲击环' },
  { title: '皇家比武主大厅视觉重制与七英雄专属头像立绘上线：1) 全新绘制七位英雄独立半身头像（钩刺/磁环/链生/钉壳/闪弧/井绳/镜卫）与皇冠宝箱插画，彻底替换大厅选人、骑士名册、荣耀大道、2v2对战卡与科技面板中借用技能图的占位；2) 全新绘制七组「英雄+专属坐骑」3/4双人立绘，置于主大厅立体双轴展开羊皮卷展台上，搭配微风鲜草比武场背景；3) 重制顶底雕塑橡木梁、左上鎏金骑士盾段位牌、卷轴下方圆形英雄头像轮盘与六角科技徽章、右侧垂挂纹章战旗及厚橡木镶金「开始匹配」匾额；4) 荣耀大道升级为铜木竖匾+绿勾/银锁+左端枪尖菱形连续鎏金进度轨' },
  { title: '三玩法场地视觉全面差异化与草地踩踏微互动：八杀升级为「红砂骑士比武场」（暖金耙纹沙地、椭圆跑马环道、交错骑枪决斗徽、四角野草簇与红蓝三角旗橡木栏）；占点升级为「古堡石庭与苍翠苔草翼」（错缝石灰岩石板中央广场与东西御道、城堡石垛围墙及南北大片茂密苔草坪）；皇家马球升级为「皇家翡翠鲜草球场」（鲜翠双纹修剪草坪、日光草斑、细密草绒、门前磨砂禁区与白金皇家栏）；全部绿地升级为真实多叶立体草丛并接入微风轻摇与踩踏微互动——骑士或马球经过时附近草簇顺势拨伏压扁并弹性回弹，留下短暂踏草暗痕（沙地/石庭同步对应蹄印沙痕与微擦痕）并轻溅微草叶与边沿野花瓣' },
  { title: '新增段位匹配外围系统（皇家比武主大厅 + 荣耀大道 + 段位解锁科技）：默认进入羊皮纸木框横屏主大厅（匹配出战 / 骑士与科技 / 荣耀大道三页签）；设六大比武场段位（见习草场 0+ 至传奇王座 1250+），含连胜加杯、段位底线保护与按段位缩放 AI 强度；全部英雄与技能科技改为随荣耀杯里程碑免费直解并支持一键领取及自由开关；新增皇冠宝箱（每 3 胜可开启获取双倍奖杯券与荣誉称号）、2v2 战书匹配队列与双方阵营对战卡，以及带段位晋级与返回大厅的全新结算板，老存档进度无损迁移' },
  { title: '战斗全面升级：1) 枪刃前段胶囊判定根治贴身穿模，并新增中距独立枪尖先手穿刺与侧翼掠刺；2) 新增程序化 Web Audio 中古战场音效、重击/拼枪/击破分档顿帧、方向性弹簧镜头微震与受击暖白闪抖；3) 拼枪压制胜出与主动撞重击显性化（十字金铁破势光环与「破势!」「重击!」飘字）、枪尖 CD 转好矛尖寒光闪及眩晕/沉默/定身短签提示；4) 新增 140ms 技能预输入缓冲、撞墙/撞桩强拧窗借力折返轻提速及 2v2 友军减弹并骑顺滑协同；5) 补全镜卫专属 AI、全七英雄满能必杀释放、提前量预判及残血/金冠高悬赏优先集火；6) 补齐钉壳「铁壁撼地」、闪弧「千雷穿影」、井绳「天罗绞杀」、镜卫「圣镜棱光」四位英雄第 5 键必杀与专属特效，新增击破破甲光柱与复活 1.4s 落点预告法阵' },
  { title: '新增第三玩法「皇家马球」（冲锋战球攻门）：设置常规页玩法可选八杀/占点/皇家马球；球场左右底线设 6.4 格宽红蓝球门、编织球网与四根包铁立柱，中场刷出滚动旋转的皇家包铁战球（半径 0.86）；马身触球弹性带球/封堵，以 2.24 枪尖精准击球触发「重枪抽射」（爆发高速与金焰彗星尾迹，不占普攻 CD 并支持借上下墙折线死角入网），全英雄技能联动战球（钩刺钩矛门线拉球、磁环斥波/沉磁井、镜卫镜壁门前折射、井绳索桩/索爆等）；正赛 3 分钟先攻入 3 球获胜（2 球赛点），平分进黄金入球加时，同步接入马球攻防 AI、说明卡与结算科技点奖励' },
  { title: '战斗受击与疾驰扬尘特效焕新：枪尖普攻受击新增迎击面定向矛芒穿刺楔、偏侧破甲震弧与锻铁火星木屑，英雄技能受击新增七英雄专属色中心纹章星芒、扩散符文法环与螺旋升腾晶粒；全时段中高速奔跑/主动撞/超速冲刺新增流动破风气流丝线、弯曲尾流残影与前胸破风弓浪弧；战马后蹄扬尘升级为三层翻滚受光烟云、急刹贴地犁痕与刨飞草泥碎屑，物理与伤害数值不变' },
  { title: '现有双玩法深度调优：占点领地圆坛半径由 2.5 扩至 3.6（适配保底速圈内顺滑巡航）、新增 2.0s 掠阵余温控点（高速穿掠出圈无敌方入圈抵消时保持占领跳分并显示余温金环）及积分权重回归领地核心（占圈每秒 3 分、击破 6 分）；八杀新增斜对角对称马术折返包铁圆桩（半径 0.75，支持撞桩强拧回马枪与壁行）、四角药水升级为 24s 刷新的中轴焦点圣杯神符（提前 4s 地面法阵预告并接入 AI 抢符）、新增连杀金冠悬赏（≥2 连杀顶三尖金冠，终结获 +40 必杀能量与 2.5s 加速）及 7 杀赛点呼吸光效' },
  { title: '钩刺正俯视形象手绘描边重做（与其余六英雄画风统一）：升级披钢金额甲辫鬃纯白重装战马、流线钢金棱盔配长飘羽冠与阵营半披风、左手金锚钩纹章弧盾及双切面深墨描边鎏金倒钩矛头，纳入统一 160×256 七层四蹄步态并支持红蓝阵营分色，碰撞圆与枪尖距不变' },
  { title: '七英雄专属正俯视形象与坐骑分层步态：钩刺纯白战马男骑、磁环霜灰星角灵鹿银辫女术士（左手发光罗盘+三叉导磁杖矛）、链生白金收翼狮鹫双金辫女祭司（六角翠盾+锁链翡翠圣枪）、钉壳重甲战野猪赤髯矮人男铁卫（三刺方塔盾+七道螺旋破甲钻枪）、闪弧暗夜黑猎豹银短发双刃女刺客（反握弯刀+雷光新月战戟）、井绳高地盘角战公羊宽檐猎帽男猎手（斜挎麻绳+缠绳双刺鱼叉）、镜卫几何镜甲水晶独角兽棱镜女圣骑（八角镜盾+长棱镜光剑骑枪）；支持红蓝阵营分色与按坐骑差异化四足步态，碰撞圆与枪尖距不变' },
  { title: '战斗伤害与骑枪拼枪机制重构：枪尖普攻改按各自非对称有效前冲速度结算（保底平蹭由28降至12、常驻上限22、主动撞窗×1.35破限至34），同帧对戳动量占优方触发拼枪压制（败方反戳减半并加深击退），全七英雄主动技能与连携/必杀伤害整体上调约50%至100%，重击飘字放大琥珀金高亮' },
  { title: '镜卫四技能与满额贯射专属特效：折光八角多切面冰晶穹顶/后掠七彩折射光与受击入账棱镜闪、按反照账本环绕1至8枚黄金晶石（满额点亮日冕环）、反照八角圣镜透镜与随账本增幅的金白七彩激光及碎晶爆、裂镜14枚放射冰蓝长镜刃与金晶刺、镜壁八角鎏金端柱与友军撞壁黄金飞翼推进加速；技能数值与碰撞不变' },
  { title: '井绳四技能与双心连环震专属特效：索爆四连发双层拧股火麻绳震环与有桩双心黄金共鸣绳、易位双S反向盘旋麻绳滑轮弧与双端琥珀风旋涡、索桩抛投泥尘圈/常驻金麻牵引绳与友军撞桩黄金弹射闪、回索紧绷金白发光绊索与受缚敌军三圈粗麻绳结；技能数值与碰撞不变' },
  { title: '闪弧四技能与雷响破印专属特效：侧闪原地青蓝残像银羽/绕侧曲弧闪电与敌背双层银金新月斩、掠刃双翼弧形风镰/枪杆金电与命中亮青新月斩、回印天青弯弧落印与旋转四芒金青雷星印、虚影灵体三阶渐隐幻象残影与高速脱离破风弧、回印引爆触发巨型四芒雷星与放射黄雷震波；技能数值与碰撞不变' },
  { title: '钉壳四技能与碎甲连携专属特效：甲垒八片乌铁鎏金重甲环/铆接火星与结束翠金修缮回血脉冲、刺盾12枚放射乌金长刺与受撞赤金反刺穿孔爆闪、顶冲前置三刺黑铁攻城塔盾/重铁双犁沟与琥珀冲击芒、钉锚四角乌铁地桩与紧绷黄金交叉锁链、受钉死目标遭友军冲撞触发12枚飞散乌铁碎片与金芒碎甲连携爆破；技能数值与碰撞不变' },
  { title: '链生五技能专属特效：愈链双极视觉（对友翠金圣链与环绕圣叶、对敌熔岩赤焰链与灼烧余烬）、盾脉发光六边形圣盾与双弧咬合铁链/赤金生命虹吸流、援勾三态专属表现（残友圣锚拉回、满友飞翼牵引、对敌重铜流星锤与黄金新月震波）、扰锋24节乌铜紫电扩圈与受击交叉紫链黄金挂锁、均血皇家黄金天平圣印与参战者翠金神圣链束；技能数值与碰撞不变' },
  { title: '磁环五技能专属特效：辉环双层逆旋黄铜星盘与对敌青金双色感应电弧、斥波70度三重同心鎏金黄铜青光推进弧波与斥退磁闪、壁行双肋后掠银青磁浮飞翼/层流尾迹/擦墙擦柱导轨火花与弹出破风弧、囚环虚线前摇预警/四角乌铁外刺/受困紫电锁链与撞环紫白结界爆闪、沉磁井六臂紫青深渊引力旋涡/充能符石与3.0秒超新星雷暴终爆；技能数值与碰撞不变' },
  { title: '钩刺五技能与四科技专属特效：钩矛紧绷麻绳牵引/咬合火花/空钩弹回与70%远距分界弧、连刺三枪同屏扇面残影与终结刺五角眩晕金星/流血血珠、盾冲前置包铁橡木弧盾与双道犁地辙印/新月震波、蓄势收缩金色张力环/急刹火星与地面发光马蹄铁烙印/携友流光、无畏冲锋三步递增符文震地环与苍蓝鎏金音障风锥；技能数值与碰撞不变' },
  { title: '七英雄俯视剪影差异化与中古材质特效：钩刺弯钩矛、磁环司南圆盾与导磁权杖、链生咬合锁链枪与翠金圆盾、钉壳三刺塔盾与乌钢重矛、闪弧苍银羽翼盔与新月戟、井绳麻绳背带与双刺锚叉、镜卫八角圣晶镜盾与棱镜剑矛；沉磁井/辉环/困圈/索桩/镜壁/重甲/回春等场地与状态圈全面升级中古铁木符文材质，碰撞与枪尖距不变' },
  { title: 'UI 与美术深度焕新：皇家比武草坪与立体木桩/石雕中圈、红方红羽冠与白马去溢色、编号迁至血条微盾章、补齐连贯黄金骑枪杆、全英雄 31 张轻卡通高对比技能图标（满铺无叠字）及科技/结算羊皮纸木框升级' },
  { title: '摩擦扬尘更明显：加大尘团、增加出尘量、略延长消散；同向薄尘/侧滑尘尾/反向短尘团仍按方向差，低速规则与物理不变' },
  { title: '战马后蹄贴地扬尘：同向少、侧滑中、反向多，低速减弱近静止无尘；沿位移反向拖散，不改物理' },
  { title: '自身识别改为血条上方亮金倒三角（深色描边、轻微上下浮动）；只本人可见，替换脚下奶黄环，技能/护盾/无敌等圈不变' },
  { title: '开战倒计时不再显示自测遗留索爆红圈；井绳索爆短闪光与伤害不变，重开与陷阱/磁井/索桩/镜壁/均血生命周期不变' },
  { title: '怎么玩改为 5 条精简说明，末条随八杀/占点切换；? 与设置入口、关闭方式不变' },
  { title: '有新版本弹框的更新按钮移到顶部、版本列表之前，打开即见；无更新与点更新逻辑不变' },
  { title: 'GM 新增初始化：二次确认后清空本机进度并恢复新档 100 点/仅钩刺/未点亮科技，取消不改存档；常规页去掉重开本局与练习入口' },
  { title: '全新存档初始科技点 0→100；GM 每次点击 +1→+100，按钮与漂字同步；已有有效存档含 0 点老档不补发不重置' },
  { title: '横屏摇杆松手按 pointerId 在 window 收 pointerup/cancel，捕获丢失后可再抓；位置/死区/惯性/技能不变' },
  { title: '镜卫四技能接入已确认全幅插画（512 WebP）；第五键必杀仍空槽不挂图；按钮外框/CD/能量环不变，钩刺/磁环/链生/钉壳/闪弧/井绳已上线图不动' },
  { title: '井绳四技能接入已确认全幅插画（512 WebP）；第五键必杀仍空槽不挂图；按钮外框/CD/能量环不变，钩刺/磁环/链生/钉壳/闪弧已上线图不动' },
  { title: '闪弧四技能接入已确认全幅插画（512 WebP）；第五键必杀仍空槽不挂图；按钮外框/CD/能量环不变，钩刺/磁环/链生/钉壳已上线图不动' },
  { title: '钉壳四技能接入已确认全幅插画（512 WebP）；第五键必杀仍空槽不挂图；按钮外框/CD/能量环不变，钩刺/磁环/链生五图不动' },
  { title: '链生五技能接入已确认全幅插画（512 WebP，含第五键均血图）；按钮外框/CD/必杀能量环不变，钩刺与磁环五图不动' },
  { title: '磁环五技能接入已确认全幅插画（512 WebP，含第五键沉磁井图）；按钮外框/CD/必杀能量环不变，钩刺五图与其余英雄剪影不动' },
  { title: '钩刺五技能接入第二版全幅插画（512 WebP，含第五键无畏冲锋图）；按钮外框/CD/必杀能量环不变，其余英雄仍圆形剪影' },
  { title: '设置 GM 页只留「科技点 +1」；去掉旧调试按钮、开关与 Z/X/C/V/F/G/T/Y/H，R 与常规设置/科技/玩法不变' },
  { title: '钩刺蓄势科技改为弹出沿途接触携带友军冲锋；沿用 0.25s 主动撞窗，旧充分蓄力首次撞敌+8取消；旧点亮无损迁移' },
  { title: '科技界面其他英雄按英雄→普通四技能展示同款槽位，名称/图标/顺序读现有技能，一律 todo 不可购买；钩刺四强化与英雄解锁不变' },
  { title: 'A骑装七层四蹄步态：速度驱动错相，低速收步，轻身体起伏与骑手随动尾摆；侧滑后滑保持瞄准朝向；枪尖/碰撞/身份圈不随腿动；缺分层回退整图' },
  { title: '科技树首版：本机资源点永久点亮独立槽位；钩刺免费，其余英雄前三次付费解锁各30之后60；钩刺四技能条件强化；练习试用不解锁不发点；战外购买下场生效' },
  { title: '玩法选择从左上迁到设置常规页；八杀/占点选项、顺序、当前值与换玩法立刻重开不变；左上入口移除' },
  { title: '链生第五键均血：以自身为圆心半径4立刻按百分比算术平均调血，我方再回最大生命10%；降血不走普通伤害/护盾/反伤；其余英雄必杀仍todo' },
  { title: '磁环第五键沉磁井：前方选点最远6格，半径4，落地即吸3秒后爆炸；20+10N完整伤只打敌人；其余英雄必杀仍todo；八杀环境圈与药剂时序不变' },
  { title: '八杀取消随机环境伤害圈（地裂不生成也不伤害）；药剂正式开战第10秒首刷，之后仍每45秒；技能/状态圈与占点时序不变' },
  { title: '撞后 0.3s 青色提示圈去掉；微调强拧窗/触发/时长保留；本人身份圈与技能状态圈、碰撞数值不变' },
  { title: '红方 A 骑装盔甲与盾牌原像素局部换红；蓝方原图；白马/皮肤/长枪/羽冠/马具不染；常驻圈与碰撞数值不变' },
  { title: '常驻身份圈仅本人一层奶黄深棕；友方敌方与重复英雄去掉该类圈；技能/状态圈与红蓝队色、碰撞数值不变' },
  { title: '七英雄红蓝共用同一套 A 骑装（含重复出场）；队色描边保持当前红蓝，不新配色；碰撞/伤害/枪尖/技能/能量/残影不变' },
  { title: '钩刺红蓝共用 A 骑装透明人马（拆枪头对齐 2.24 命中点，约 72×206px）；其余英雄仍圆盾；碰撞/伤害/枪尖/技能/能量不变' },
  { title: '触屏左下常显半透明圆形瞄准摇杆；拖动改朝向、松手回中不放技能；纯鼠标桌面不常显，惯性与技能数值不变' },
  { title: '钩刺无畏冲锋后撤三步每步 0.2s→0.4s，距离仍 0.8 格；冲出初速/加速度/上限/转向/伤害/能量不变' },
  { title: '设置常规页增加「刷新游戏」，点击硬刷新当前页；不清存档、不重开本局' },
  { title: '独立窗等首次稳定横屏后按真正可见区锁定战场比例；网页仍横屏直进即锁，锁后只平移裁切' },
  { title: '枪尖普攻成功掉血后 CD 1s→1.5s（不是 2s）；伤害公式/门槛/进度条逻辑不变' },
  { title: '局内四技能键换上圆形剪影图标 v1（无木环）；切英雄换图、缺图短名、冷却/点击不变；第五键必杀不接头像' },
  { title: '钩刺第五键无畏冲锋：满能量后退三步后沿枪尖加速穿刺；七英雄统一必杀键+能量，其余点 5 显示 todo' },
  { title: '首次稳定横屏（宽≥高）再适配并锁定战场比例；竖窗不按竖屏锁死，横屏期内仍只平移' },
  { title: '钩刺蓄势弹出速度与距离约为原来 1.5 倍（16.5 格/秒）；冷却/时长/摩擦不变' },
  { title: '自己阵亡时屏幕中央偏上显示「复活还需 X 秒」（仅本人、无遮罩）；5s 回场与 2s 无敌不变' },
  { title: '自己离场时场中显示大号回场倒计时（仅本人、整数秒）；5s 回场与 2s 无敌不变，他人仍短 toast' },
  { title: '局内左上英雄选择改到设置常规页「我的英雄」，只换本地玩家；队友仍按开局随机，模式下落保留' },
  { title: '统计行去掉排名序号和队色圆点，保留红1/蓝1 等编号文字；每次进入默认收起，打开状态不持久化' },
  { title: '统计面板去掉行首图标与「我」标记，名称和数值改队色深红/深蓝；页签/收起与口径不变' },
  { title: '进入战场按当前窗适配一次后锁定显示比例；缩窗裁切、扩窗留背景，刷新才重新适配' },
  { title: '局内四技能键接入已定稿 28 张图标；切英雄换图，缺图用短名，冷却/瞄准/点击不变' },
  { title: '本地玩家脚下奶黄色双环+深棕描边，仅本人、随人移动；无头顶小牌、不改碰撞' },
  { title: '钩刺蓄势弹出改按当刻可见枪尖方向，蓄势中转向影响弹出；力度/冷却/时长不变' },
  { title: '右下本局伤害/治疗统计：双方全员、页签切换、可收到右侧；只记实际扣血回血，重开/切模式清零' },
  { title: '新增八杀模式（先到 8 杀、药水、地裂矛阵），占点保留旧领地规则；左上模式下落本地记住' },
  { title: '技能四键放大到约 60px；瞄准中「取消」出现在当前技能正上方' },
  { title: '锁死当前横屏侧：不再 CSS 转 90°，也不允许 180° 对调；无转屏提示' },
  { title: '英雄放大约 2 倍：碰撞半径 1.0，枪尖距 2.24；圆盾/羽冠/矛尖/冲锋残影对齐，技能与世界宽高不动' },
  { title: '战场加宽到 iPhone 18 Pro Max 横屏比例（高 20、宽 20×956/440）；956×440 看全图，更方屏左右略裁无黑边' },
  { title: '永远横屏对局：竖持整屏转 90°（家庭键在右时正向），无转屏提示；锁失败仍旋转，不回退竖屏可玩布局' },
  { title: '系统锁横屏（manifest + orientation.lock）；删掉请横过来遮罩与说明卡转屏文案；横屏 cover + 四角 HUD；画面不翻转' },
  { title: '只要横屏：竖窗盖「请横过来再玩」并暂停对局输入；横窗仍 cover + 四角 HUD；画面不翻转' },
  { title: '战场 cover 铺满无 letterbox；HUD 四角：换英雄左上、比分顶中、?齿轮顶右、技能右下；任意方向不翻转' },
  { title: '撤销骑马主体皮，还原圆盾+羽冠约六成+金矛尖+盾面本队编号；冲锋残影改回圆盾/圆影' },
  { title: '胜利结算板换羊皮纸木框皮；热闹金矛碎裂庆祝点缀；交互与胜负结算不动' },
  { title: '链生愈链友HOT/敌DoT、盾脉贴敌吸血、援勾对敌击退；闪弧侧闪贴背、掠刃荼毒下次枪尖+6' },
  { title: '局内主体换成俯视椭圆战马骑士；冲锋残影跟新皮，无旧圆盾影' },
  { title: '枪尖普攻去掉相对速度门槛；成功掉血后 1s CD，血条下细进度条从空涨到满' },
  { title: '触屏瞄准中点空白=瞄向并释放；滑动只改向；再点技能键仍释放；鼠键逻辑不动' },
  { title: '玩法说明卡与设置模态换羊皮纸木框皮；标题墨色，金仍只点在计时；胜利板不动' },
  { title: '局内 HUD chrome 换皮：羊皮纸+木框 2px；金只点在顶中计时；技能就绪无金闪' },
  { title: '开局与每次 R：队友和两名敌方从含镜卫全池均匀随机；玩家英雄记住上次所选' },
  { title: '钩刺钩矛：二次确认按瞄准预览扇形锁敌，后退滑时圈内敌也能放出' },
  { title: '骑士主体羽冠缩短到约六成；冲锋残影尺寸与逻辑不动' },
  { title: '技能贴战场左下外侧、我/队友下拉贴战场左上外侧；顶中比分与顶右齿轮仍贴窗顶' },
  { title: '顶右齿轮左侧加 ?，打开同一份玩法说明卡；设置「怎么玩」仍可用' },
  { title: 'HUD：左上竖叠我/队友下拉，左下 Skill1–4 横排；顶中比分与顶右齿轮不动' },
  { title: '战场 20×20；领地半径 2.5；红蓝上下两出生；竖/横窗 letterbox，画面不旋转' },
  { title: '纯竖屏操作：战场 letterbox，HUD 按竖窗重排，画面不旋转' },
  { title: '本机固定 2v2：玩家控红1 + 链生简 bot 红2，对 2 蓝简 bot；左下可换队友英雄' },
  { title: '竖持 letterbox，画面不旋转' },
  { title: '镜卫四技能落地：折光 / 反照 / 裂镜 / 镜壁；7 人池，同局可重复选' },
  { title: '竖持强制横屏显示，去掉转屏提示' },
  { title: '战斗飘字仅数字：伤害红橙、治疗绿、护盾青；从结算点上浮淡出' },
  { title: '技能键 CD：12 点起顺时针径向遮罩，剩余秒一位小数；长按提示 CD 中仍可用' },
  { title: 'Layout B 顶中一颗胶囊：红分 | 计时 | 蓝分（小队标）；去掉左上/右上独立比分' },
  { title: '囚环物理关死出不去；各持续技能时长 +2s（钉锚硬控 0.6s 不动）' },
  { title: '长按技能键约 0.4 秒弹出骑士对外名 + 一行效果；松开收起；CD 中也可看；不挡点按进瞄 / 同键释放' },
  { title: '战场 HUD Layout B：角落比分/计时胶囊、右下紧凑技能、左下换英雄；默认隐藏调试；横屏全屏、竖持强制横屏显示' },
  { title: '站点图标：红蓝对撞金矛 favicon / 触屏图标' },
  { title: '对局顶栏可随时换英雄：左下下拉指定 7 人；只换 kit，血量/位置/对局不变；GM · H 仍循环' },
  { title: '井绳四技能落地：索爆 / 易位 / 索桩 / 回索；GM · H 循环钩刺 / 磁环 / 链生 / 钉壳 / 闪弧 / 井绳' },
  { title: '闪弧四技能落地：侧闪 / 掠刃 / 回印 / 虚影；GM · H 循环钩刺 / 磁环 / 链生 / 钉壳 / 闪弧' },
];

export const ACKED_VERSION_KEY = 'idea9PinballAckedVersion';
export const HISTORY_LIMIT = 10;
export const POLL_MS = 10_000;

const RELOAD_PARAM = '_reload';
const FLASH_MS = 2000;

export function isAppVersionEntry(value: unknown): value is AppVersionEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    typeof entry.version === 'string' &&
    typeof entry.date === 'string' &&
    typeof entry.summary === 'string'
  );
}

export function parseVersions(data: unknown): AppVersionEntry[] {
  if (!Array.isArray(data)) {
    return [];
  }
  return data.filter(isAppVersionEntry);
}

/** 按 `version` 分组，保持文件顺序（新→旧）。 */
export function groupVersions(entries: AppVersionEntry[]): VersionGroup[] {
  const groups: VersionGroup[] = [];
  const byVersion = new Map<string, VersionGroup>();
  for (const entry of entries) {
    let group = byVersion.get(entry.version);
    if (!group) {
      group = { version: entry.version, date: entry.date, summaries: [], ids: [] };
      byVersion.set(entry.version, group);
      groups.push(group);
    }
    group.summaries.push(entry.summary);
    group.ids.push(entry.id);
    if (entry.date > group.date) {
      group.date = entry.date;
    }
  }
  return groups;
}

export function findGroupIndex(groups: VersionGroup[], acked: string | null): number {
  if (!acked) {
    return -1;
  }
  return groups.findIndex((group) => group.ids.includes(acked) || group.version === acked);
}

function versionsUrl(): string {
  return `${import.meta.env.BASE_URL}versions.json?t=${Date.now()}`;
}

function readAcked(): string | null {
  try {
    return localStorage.getItem(ACKED_VERSION_KEY);
  } catch {
    return null;
  }
}

function writeAcked(id: string): void {
  try {
    localStorage.setItem(ACKED_VERSION_KEY, id);
  } catch {
    // ignore quota / private mode
  }
}

function stripReloadParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(RELOAD_PARAM)) {
    return;
  }
  url.searchParams.delete(RELOAD_PARAM);
  history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

export function hardReload(): void {
  const url = new URL(window.location.href);
  url.searchParams.set(RELOAD_PARAM, String(Date.now()));
  window.location.replace(url.toString());
}

export function createAppVersions(): AppVersions {
  let entries: AppVersionEntry[] = [];
  let ackedId: string | null = readAcked();
  let flash = '';
  let flashTimer = 0;
  let timer = 0;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const snapshot = (): VersionState => {
    const grouped = groupVersions(entries);
    const idx = findGroupIndex(grouped, ackedId);
    const installed = idx === -1 ? (grouped[0] ?? null) : grouped[idx];
    const pending = !ackedId
      ? grouped[0]
        ? [grouped[0]]
        : []
      : idx === -1
        ? grouped
        : grouped.slice(0, idx);
    return {
      entries,
      grouped,
      history: grouped.slice(0, HISTORY_LIMIT),
      installed,
      pending,
      flash,
    };
  };

  const showFlash = (message: string): void => {
    flash = message;
    emit();
    if (flashTimer) {
      window.clearTimeout(flashTimer);
    }
    flashTimer = window.setTimeout(() => {
      flash = '';
      flashTimer = 0;
      emit();
    }, FLASH_MS);
  };

  const refresh = async (): Promise<void> => {
    try {
      const response = await fetch(versionsUrl(), { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const next = parseVersions(await response.json());
      if (!next.length) {
        return;
      }
      ackedId = readAcked();
      entries = next;
      emit();
    } catch {
      // ignore network errors; next poll retries
    }
  };

  const clearCaches = async (reloadDelayMs = 0): Promise<void> => {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // still reload so the shell refetches
    }
    if (reloadDelayMs > 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, reloadDelayMs);
      });
    }
    hardReload();
  };

  const applyUpdate = async (): Promise<void> => {
    const newest = entries[0];
    if (newest) {
      writeAcked(newest.id);
      ackedId = newest.id;
      emit();
    }
    try {
      await clearCaches();
    } catch {
      hardReload();
    }
  };

  const checkUpdate = async (): Promise<void> => {
    await refresh();
    const state = snapshot();
    if (!state.entries.length) {
      showFlash('暂时读不到版本说明');
      return;
    }
    if (state.pending.length) {
      showFlash('有新版本');
      return;
    }
    showFlash('已是最新');
  };

  stripReloadParam();
  void refresh();
  timer = window.setInterval(() => {
    void refresh();
  }, POLL_MS);

  return {
    getState: snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    checkUpdate,
    applyUpdate,
    dispose: () => {
      if (timer) {
        window.clearInterval(timer);
        timer = 0;
      }
      if (flashTimer) {
        window.clearTimeout(flashTimer);
        flashTimer = 0;
      }
      listeners.clear();
    },
  };
}
