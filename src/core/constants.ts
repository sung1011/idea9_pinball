/** iPhone 18 Pro Max 横屏逻辑像素；战场比例锁定此屏 */
export const IPHONE_LANDSCAPE_LOGICAL_WIDTH = 956;
export const IPHONE_LANDSCAPE_LOGICAL_HEIGHT = 440;
/** 物理像素 2868×1320，与逻辑 956:440 = 239:110 同比例 */
export const IPHONE_LANDSCAPE_PHYSICAL_WIDTH = 2868;
export const IPHONE_LANDSCAPE_PHYSICAL_HEIGHT = 1320;

/** 逻辑地图高度（格） */
export const MAP_HEIGHT = 20;

/** 逻辑地图宽度（格）；高仍 20，宽按 iPhone 18 Pro Max 横屏 956:440 */
export const MAP_WIDTH = (MAP_HEIGHT * IPHONE_LANDSCAPE_LOGICAL_WIDTH) / IPHONE_LANDSCAPE_LOGICAL_HEIGHT;

/** 玩家半径（格）；相对初版 0.5 放大 2 倍，与骑士皮/枪尖对齐 */
export const BALL_RADIUS = 1.0;

/** 圆角矩形场地的角半径（格） */
export const ARENA_CORNER_RADIUS = 1.5;

/** 拔河圣坛起始圆心在地图中心，半径 3.6 格（大于保底速最小盘旋半径 3.18 格，支持圈内巡航） */
export const CONTROL_POINT = {
  x: MAP_WIDTH / 2,
  y: MAP_HEIGHT / 2,
  radius: 3.6,
} as const;

/** 占点掠阵余温（秒）：高速穿掠出圈后，若无敌方实际入圈抵消，仍保留 2.0s 占领推进权重 */
export const CONTROL_AFTERGLOW_SEC = 2;

/** 拔河圣坛铁轨单侧推进全行程（格）：从中央推抵任一端终线（±14.2 格 = 100% 进度）即刻绝杀获胜 */
export const ALTAR_RAIL_HALF_SPAN = 14.2;
export const ALTAR_MIN_X = CONTROL_POINT.x - ALTAR_RAIL_HALF_SPAN;
export const ALTAR_MAX_X = CONTROL_POINT.x + ALTAR_RAIL_HALF_SPAN;

/** 圣坛中央实体「撞钟铜柱」半径与高速撞钟寸进参数 */
export const ALTAR_BELL_RADIUS = 0.56;
export const ALTAR_PUSH_SPEED_SOLO = 0.72;
export const ALTAR_PUSH_SPEED_DUO = 1.08;
export const ALTAR_BELL_RAM_MIN_SPEED = 5.8;
export const ALTAR_BELL_RAM_SHIFT = 1.14;
export const ALTAR_BELL_RAM_ICD = 1.6;

/**
 * 矮柱尺寸：设计锁「1×2 格」，俯视长轴水平，斜对角护卫中轴推轨南北两翼，让开圣坛铁轨与出生栏。
 */
export const PILLAR_WIDTH = 2;
export const PILLAR_HEIGHT = 1;

export const LEFT_PILLAR = {
  x: MAP_WIDTH * 0.22,
  y: MAP_HEIGHT * 0.8,
} as const;

export const RIGHT_PILLAR = {
  x: MAP_WIDTH * 0.78,
  y: MAP_HEIGHT * 0.2,
} as const;

/** 八杀马术折返圆桩：斜对角对称布置，让开中央主冲锋航道与出生栏 */
export const EIGHT_KILL_POST_RADIUS = 0.75;

export const LEFT_JOUST_POST = {
  x: MAP_WIDTH * 0.34,
  y: MAP_HEIGHT * 0.28,
} as const;

export const RIGHT_JOUST_POST = {
  x: MAP_WIDTH * 0.66,
  y: MAP_HEIGHT * 0.72,
} as const;

/** 基础移速上限（格/秒） */
export const SPEED_CAP = 8;

/**
 * 粘滞摩擦：满速 8 约 2 秒滑到爬行 0.4。
 * v(t) = v0 * exp(-FRICTION * t)，ln(8/0.4)/2 ≈ 1.49786
 */
export const CRAWL_SPEED = 0.4;
export const FRICTION = Math.log(SPEED_CAP / CRAWL_SPEED) / 2;

/** 低于此速率视为静止。M3.5 保底冲不再归零；定锚等 M5 状态可再用。 */
export const REST_SPEED = 0.05;

/** 保底速（格/秒）：摩擦后低于此值拉回，非完全静止 */
export const FLOOR_SPEED = 2.5;

/** 全程弱拧（度/秒） */
export const WEAK_STEER_DEG_PER_SEC = 45;

/** 撞后强拧（度/秒）；替换原约 90°/s 微调 */
export const STRONG_STEER_DEG_PER_SEC = 120;

export const WEAK_STEER_RAD_PER_SEC = (WEAK_STEER_DEG_PER_SEC * Math.PI) / 180;
export const STRONG_STEER_RAD_PER_SEC = (STRONG_STEER_DEG_PER_SEC * Math.PI) / 180;

/** 墙/柱弹性系数；1 = 完全弹性反弹 */
export const WALL_RESTITUTION = 1;

/** 基础血量（共用 / 英雄；开局与回场满血基线） */
export const MAX_HP = 300;

/**
 * 擦伤刃等技能仍用的相对速度门槛（格/秒）。
 * 枪尖普攻不再用门槛挡掉血。
 */
export const COLLISION_SPEED_THRESHOLD = 4;

/** 主动撞窗口内，技能门槛降到此值（格/秒） */
export const ACTIVE_RAM_SPEED_THRESHOLD = 2.5;

/**
 * 枪尖普攻伤害：按各自有效前冲速度结算（1.6×己方净前冲 + 0.4×敌迎头分量），
 * 降低保底平蹭伤害（2.5对2.5仅12伤），主动撞窗内 ×1.35 且破限至 34；
 * 双方同帧对戳时动量占优方触发拼枪压制，败方反戳伤害 ×0.5。
 */
export const COLLISION_DAMAGE_SCALE = 2.4;
export const COLLISION_DAMAGE_CAP = 22;
export const ACTIVE_RAM_DAMAGE_MUL = 1.35;
export const ACTIVE_RAM_DAMAGE_CAP = 34;
export const JOUST_SELF_SPEED_WEIGHT = 1.6;
export const JOUST_FOE_SPEED_WEIGHT = 0.4;
export const JOUST_WIN_MARGIN = 2;
export const JOUST_RAM_POWER_BONUS = 3.5;
export const JOUST_LOSER_DAMAGE_MUL = 0.5;

/** 枪尖普攻 CD（秒）；仅成功掉血后进入。1.5，不是 2。 */
export const SPEAR_TIP_CD = 1.5;

/**
 * 枪尖距圆心（格），对齐 `ballView.drawTargetSpear` 的 tip（2.24）。
 * 有瞄准跟 aim，否则跟 facing。相对初版 1.12 放大 2 倍。
 */
export const SPEAR_TIP_DIST = 2.24;
/** 枪尖相交检测小圆半径（格）；相对初版 0.1 放大 2 倍，贴视觉矛尖 */
export const SPEAR_TIP_RADIUS = 0.2;

/**
 * 掉血弹开初速 ≈ KNOCKBACK_SCALE × min(1, 相对速度/SPAN)
 * 单次感上限约 2.5 格当量；满额速度档实际顶在 SCALE=2
 */
export const KNOCKBACK_SCALE = 2;
export const KNOCKBACK_SPEED_SPAN = 8;
export const KNOCKBACK_FEEL_CAP = 2.5;

/** 刚放位移 / 调试冲刺后的主动撞窗口（秒） */
export const ACTIVE_RAM_WINDOW = 0.25;

/** 技能释放 stub 冲量（格/秒）；受 SPEED_CAP 盖帽 */
export const SKILL_IMPULSE = 3;

/** 技能短 CD，防连点（秒）；M5 钩刺已按槽位 CD，此值仅留给 stub 工具 */
export const SKILL_STUB_CD = 0.4;

/** 同一目标 1.5s 内再吃硬控，时长与附加伤害减半 */
export const HARD_CC_DIMINISH_WINDOW = 1.5;

/** 任意碰撞（含轻蹭）后的强拧窗口（秒） */
export const FINE_TUNE_WINDOW = 0.3;

/** 本机固定 2v2：蓝方简 bot 数量 */
export const BLUE_BOT_COUNT = 2;

/** 一局：Stall 倒计时 / 正赛 / 加时（秒） */
export const MATCH_COUNTDOWN_SEC = 5;
export const MATCH_PLAY_SEC = 240;
export const MATCH_OVERTIME_SEC = 30;

/** 开局冲锋（秒）：并入开局无敌，不另叠一段 */
export const OPENING_CHARGE_SEC = 1;
/** 冲锋峰值速（格/秒）；全局上限仍 8 */
export const OPENING_CHARGE_SPEED = 7.5;
/** 栏开后前段 lerp 拉升（秒）；随冲锋窗同比缩短 */
export const OPENING_CHARGE_RAMP_SEC = 0.2;
/** 冲锋起步速，随后拉到峰值 */
export const OPENING_CHARGE_START_SPEED = 2.5;
/** 冲锋几乎锁拧（度/秒） */
export const OPENING_CHARGE_STEER_DEG_PER_SEC = 6;
export const OPENING_CHARGE_STEER_RAD_PER_SEC = (OPENING_CHARGE_STEER_DEG_PER_SEC * Math.PI) / 180;

/** 开局 stall：贴各队半场底线，从底线向内的深度（格） */
export const STALL_DEPTH = 2.4;
/** stall 上下留白，对齐圆角半径，避开死角 */
export const STALL_Y_PAD = ARENA_CORNER_RADIUS;

/** 先到此推进百分比（100%）立即绝杀结束 */
export const MATCH_SCORE_LIMIT = 100;

/** 占点拔河模式下击破不直接加比分，而是制造 8s 多打少清圈推坛窗口 */
export const KNOCKOUT_SCORE = 0;
export const ASSIST_SCORE = 0;
export const ASSIST_WINDOW_SEC = 3;

/** 击破离场后回场等待（秒）：8 秒回场 */
export const RESPAWN_SEC = 8;
/** 回场无敌（秒）；开局无敌并入冲锋段，不另叠 */
export const SPAWN_INVINCIBLE_SEC = 2;

/** 领地每秒结算：占领权重严格更多一方 */
export const MIDPOINT_SCORE_PER_SEC = 3;
export const MIDPOINT_TICK_SEC = 1;

/** 调试：仅加速一局时钟（倒计时/回场/领地），物理仍按真实 dt。默认 1 */
export const DEBUG_CLOCK_SCALE = 1;

/** 出生距底线（格）；落在 Stall 内 */
export const SPAWN_X_INSET = 1.2;
/** 上出生：四分位，避开圆角与中线 */
export const SPAWN_Y_TOP = MAP_HEIGHT * 0.25;
/** 下出生：四分位 */
export const SPAWN_Y_BOT = MAP_HEIGHT * 0.75;

/** 朝领地圆心的单位朝向 */
export function facingTowardControl(x: number, y: number): { facingX: number; facingY: number } {
  const dx = CONTROL_POINT.x - x;
  const dy = CONTROL_POINT.y - y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-8) {
    return { facingX: x < CONTROL_POINT.x ? 1 : -1, facingY: 0 };
  }
  return { facingX: dx / len, facingY: dy / len };
}

function makeSpawn(x: number, y: number): { x: number; y: number; facingX: number; facingY: number } {
  return { x, y, ...facingTowardControl(x, y) };
}

/** 红左半场上下两出生、蓝右半场上下两出生；facing 朝领地；本机固定 2v2 */
export const RED_SPAWNS = [
  makeSpawn(SPAWN_X_INSET, SPAWN_Y_TOP),
  makeSpawn(SPAWN_X_INSET, SPAWN_Y_BOT),
];

export const BLUE_SPAWNS = [
  makeSpawn(MAP_WIDTH - SPAWN_X_INSET, SPAWN_Y_TOP),
  makeSpawn(MAP_WIDTH - SPAWN_X_INSET, SPAWN_Y_BOT),
];

/** 简 bot：决策间隔（急停 / 靠近 / 偶勾） */
export const BOT_INTERVAL_SEC = 1.5;
export const BOT_INTERVAL_JITTER_SEC = 0.7;
export const BOT_AIM_JITTER_RAD = 0.5;

/** 八杀：先到此击杀数立即获胜；7 杀进入赛点警示 */
export const EIGHT_KILL_LIMIT = 8;
export const EIGHT_KILL_MATCH_POINT = 7;

/** 八杀连杀金冠悬赏：连续击破 ≥2 顶金冠；终结金冠敌骑奖励 +40 必杀能量与 2.5s 加速 */
export const BOUNTY_STREAK_MIN = 2;
export const BOUNTY_SHUTDOWN_ULT = 40;
export const BOUNTY_SHUTDOWN_SPEED_SEC = 2.5;

/** 中轴圣杯神符：正式开战第 10s 首刷，之后每 24s 刷新，刷前 4s 地面法阵预告；场上同时 1 枚 */
export const POTION_FIRST_SEC = 10;
export const POTION_INTERVAL_SEC = 24;
export const POTION_WARN_SEC = 4;
/** 旧四角距墙内缩常量保留兼容 */
export const POTION_INSET = 3;
export const POTION_RADIUS = 0.45;
export const POTION_DAMAGE_SEC = 8;
export const POTION_DAMAGE_MUL = 1.5;
export const POTION_SPEED_SEC = 8;
export const POTION_SPEED_CAP = 10;
export const POTION_HEAL = 80;
export const POTION_SHIELD = 80;
export const POTION_SHIELD_SEC = 10;

/** 八杀局内不生成随机环境伤害圈；模块保留但不启用 */
export const EIGHT_KILL_RIFT_ENABLED = false;

/** 地裂矛阵：模块仍按 12s / 18s，但八杀会话不启用 */
export const RIFT_FIRST_SEC = 12;
export const RIFT_INTERVAL_SEC = 18;
export const RIFT_RADIUS = 3.2;
export const RIFT_WARN_SEC = 2;
export const RIFT_DAMAGE = 36;
export const RIFT_STUN_SEC = 0.6;
export const RIFT_BURST_VISUAL_SEC = 0.28;

/** 皇家马球：先攻入 3 球获胜（2 球赛点），正赛 180 秒，平局进黄金入球加时 */
export const POLO_GOAL_LIMIT = 3;
export const POLO_MATCH_POINT = 2;
export const POLO_PLAY_SEC = 180;
export const POLO_BALL_RADIUS = 0.86;
export const POLO_BALL_FRICTION = 0.62;
export const POLO_BALL_SPEED_CAP = 14.5;
export const POLO_SPEAR_SHOT_BASE = 11.4;
export const POLO_SPEAR_SHOT_MAX = 13.8;
export const POLO_SPEAR_SHOT_CD = 0.36;
export const POLO_GOAL_HALF_HEIGHT = 3.2;
export const POLO_GOAL_Y_MIN = MAP_HEIGHT / 2 - POLO_GOAL_HALF_HEIGHT;
export const POLO_GOAL_Y_MAX = MAP_HEIGHT / 2 + POLO_GOAL_HALF_HEIGHT;
export const POLO_POST_RADIUS = 0.46;
export const POLO_POST_X_INSET = 0.32;
export const POLO_GOAL_RESET_SEC = 1.3;

export const POLO_GOAL_POSTS = [
  { x: POLO_POST_X_INSET, y: POLO_GOAL_Y_MIN },
  { x: POLO_POST_X_INSET, y: POLO_GOAL_Y_MAX },
  { x: MAP_WIDTH - POLO_POST_X_INSET, y: POLO_GOAL_Y_MIN },
  { x: MAP_WIDTH - POLO_POST_X_INSET, y: POLO_GOAL_Y_MAX },
] as const;

export type PoloFieldObstacle = {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly kind: 'shield' | 'wing';
  readonly side?: 'red' | 'blue';
};

/** 皇家马球场内障碍（方案 A）：左右禁区外沿居中护门盾柱（封堵中场一脚直进） + 中场对角双翼折返圆桩。 */
export const POLO_SHIELD_POST_RADIUS = 1.05;
export const POLO_WING_POST_RADIUS = 0.75;
export const POLO_SHIELD_POST_X_INSET = 9.2;

export const POLO_FIELD_OBSTACLES: readonly PoloFieldObstacle[] = [
  { x: POLO_SHIELD_POST_X_INSET, y: MAP_HEIGHT / 2, radius: POLO_SHIELD_POST_RADIUS, kind: 'shield', side: 'red' },
  { x: MAP_WIDTH - POLO_SHIELD_POST_X_INSET, y: MAP_HEIGHT / 2, radius: POLO_SHIELD_POST_RADIUS, kind: 'shield', side: 'blue' },
  { x: MAP_WIDTH * 0.39, y: 4.8, radius: POLO_WING_POST_RADIUS, kind: 'wing' },
  { x: MAP_WIDTH * 0.61, y: MAP_HEIGHT - 4.8, radius: POLO_WING_POST_RADIUS, kind: 'wing' },
] as const;
