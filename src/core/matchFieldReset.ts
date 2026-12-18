import { resetArcSkillFx } from './arcSkillFx';
import { resetBoomFlashes } from './boomFlashes';
import { resetChainEqualize } from './chainEqualize';
import { resetChainSkillFx } from './chainSkillFx';
import { resetCombatFloatAcc } from './combatFloat';
import { resetGaleFields } from './galeFields';
import { clearHookBleeds } from './hookBleed';
import { takeHookShieldGrants } from './hookShield';
import { resetHookSkillFx } from './hookSkillFx';
import { takeShieldAbsorbs } from './hpLoss';
import { resetMagnetWells } from './magnetWells';
import { resetMirrorSkillFx } from './mirrorSkillFx';
import { resetMirrorWalls } from './mirrorWalls';
import { resetNailSkillFx } from './nailSkillFx';
import { resetPrismFields } from './prismFields';
import { resetQuakeFields } from './quakeFields';
import { resetRingSkillFx } from './ringSkillFx';
import { resetStakes } from './ropeStakes';
import { resetTacticalMarkers } from './tacticalMarkers';
import { resetTrapZones } from './trapZones';
import { resetWellSkillFx } from './wellSkillFx';

/** 清测试/上一局临时场域。不含存档、roster、技能数值。 */
export function resetMatchFieldFx(): void {
  resetTrapZones();
  resetTacticalMarkers();
  resetMagnetWells();
  resetChainEqualize();
  resetChainSkillFx();
  resetStakes();
  resetMirrorWalls();
  resetQuakeFields();
  resetGaleFields();
  resetPrismFields();
  resetBoomFlashes();
  clearHookBleeds();
  resetHookSkillFx();
  resetRingSkillFx();
  resetNailSkillFx();
  resetArcSkillFx();
  resetWellSkillFx();
  resetMirrorSkillFx();
  takeShieldAbsorbs();
  takeHookShieldGrants();
  resetCombatFloatAcc();
}
