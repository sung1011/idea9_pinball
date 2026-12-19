export type SkillSlot = 1 | 2 | 3 | 4 | 5;

export type ActionSample = {
  aimX: number;
  aimY: number;
  hasAim: boolean;
  /** 鼠标/点地相对己球：全程弱拧，撞后强拧 */
  steerAim: boolean;
  skillPress: SkillSlot | 0;
  confirmRelease: boolean;
  cancelAim: boolean;
  /** 指针世界坐标；困圈点地用，可缺省（则落在自身） */
  pointerX?: number;
  pointerY?: number;
  hasPointer?: boolean;
  /** 瞄准输入源：仅触屏技能滑拖/触屏瞄准摇杆可触发软磁吸，鼠标保持 100% 原始精度 */
  aimSource?: 'mouse' | 'stick' | 'skillDrag';
  /** 触屏软磁吸当前锁定的敌骑世界坐标（供 aimPreview 绘制锁定菱框与轮盘高亮） */
  magnetTarget?: { x: number; y: number } | null;
};
