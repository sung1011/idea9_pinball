import { verifyArc } from './verifyArc';
import { verifyChain } from './verifyChain';
import { verifyCombatFloat } from './verifyCombatFloat';
import { verifyGale } from './verifyGale';
import { verifyHeroIdentity } from './verifyHeroIdentity';
import { verifyHookBrakeConvoy } from './verifyHookBrakeConvoy';
import { verifyKnightGear } from './verifyKnightGear';
import { verifyM2 } from './verifyM2';
import { verifyM3 } from './verifyM3';
import { verifyM5 } from './verifyM5';
import { verifyMatchFieldReset } from './verifyMatchFieldReset';
import { verifyMirror } from './verifyMirror';
import { verifyMountStable } from './verifyMountStable';
import { verifyNail } from './verifyNail';
import { verifyPrism } from './verifyPrism';
import { verifyPveChapter1 } from './verifyPveChapter1';
import { verifyPveChapter10 } from './verifyPveChapter10';
import { verifyPveChapter2 } from './verifyPveChapter2';
import { verifyPveChapter3 } from './verifyPveChapter3';
import { verifyPveChapter4 } from './verifyPveChapter4';
import { verifyPveChapter5 } from './verifyPveChapter5';
import { verifyPveChapter6 } from './verifyPveChapter6';
import { verifyPveTutorial } from './verifyPveTutorial';
import { verifyPvpFirstWin } from './verifyPvpFirstWin';
import { verifyQuake } from './verifyQuake';
import { verifyRing } from './verifyRing';
import { verifySkillDemos } from './verifySkillDemos';
import { verifyWarhorseGait } from './verifyWarhorseGait';
import { verifyWave4Regressions } from './verifyWave4Regressions';
import { verifyWell } from './verifyWell';
import {
  verifyEngineeringUpgrades,
  verifyEngineeringUpgradesAsync,
} from './verifyEngineeringUpgrades';
import './pveChapter1';
import './pveChapter2';
import './pveChapter3';
import './pveChapter4';
import './pveChapter5';
import './pveChapter6';
import './pveChapter7';
import './pveChapter8';
import './pveChapter9';
import './pveChapter10';
import './pveTutorial';
import './ironRoyale';
import './ironRally';
import './royalPinball';
import './ringTilt';

export type NodeVerifyCase = {
  name: string;
  run: () => void | Promise<void>;
};

/** 脱离浏览器 DOM/Pixi 即可在 Node 中秒级执行的纯逻辑自检清单。 */
export const NODE_VERIFY_CASES: readonly NodeVerifyCase[] = [
  { name: 'verifyM2', run: verifyM2 },
  { name: 'verifyM3', run: verifyM3 },
  { name: 'verifyM5', run: verifyM5 },
  { name: 'verifyRing', run: verifyRing },
  { name: 'verifyChain', run: verifyChain },
  { name: 'verifyNail', run: verifyNail },
  { name: 'verifyArc', run: verifyArc },
  { name: 'verifyWell', run: verifyWell },
  { name: 'verifyMirror', run: verifyMirror },
  { name: 'verifyQuake', run: verifyQuake },
  { name: 'verifyGale', run: verifyGale },
  { name: 'verifyPrism', run: verifyPrism },
  { name: 'verifyHeroIdentity', run: verifyHeroIdentity },
  { name: 'verifyWave4Regressions', run: verifyWave4Regressions },
  { name: 'verifyHookBrakeConvoy', run: verifyHookBrakeConvoy },
  { name: 'verifyMatchFieldReset', run: verifyMatchFieldReset },
  { name: 'verifyCombatFloat', run: verifyCombatFloat },
  { name: 'verifyWarhorseGait', run: verifyWarhorseGait },
  { name: 'verifyKnightGear', run: verifyKnightGear },
  { name: 'verifyMountStable', run: verifyMountStable },
  { name: 'verifyPvpFirstWin', run: verifyPvpFirstWin },
  { name: 'verifySkillDemos', run: verifySkillDemos },
  { name: 'verifyPveTutorial', run: verifyPveTutorial },
  { name: 'verifyPveChapter1', run: verifyPveChapter1 },
  { name: 'verifyPveChapter2', run: verifyPveChapter2 },
  { name: 'verifyPveChapter3', run: verifyPveChapter3 },
  { name: 'verifyPveChapter4', run: verifyPveChapter4 },
  { name: 'verifyPveChapter5', run: verifyPveChapter5 },
  { name: 'verifyPveChapter6', run: verifyPveChapter6 },
  { name: 'verifyPveChapter10', run: verifyPveChapter10 },
  { name: 'verifyEngineeringUpgrades', run: verifyEngineeringUpgrades },
  { name: 'verifyEngineeringUpgradesAsync', run: verifyEngineeringUpgradesAsync },
];
