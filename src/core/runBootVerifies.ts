import { verifyM2 } from './verifyM2';
import { verifyM3 } from './verifyM3';
import { verifyM35 } from './verifyM35';
import { verifyM4 } from './verifyM4';
import { verifyEightKill } from './verifyEightKill';
import { verifyRoyalPolo } from './verifyRoyalPolo';
import { verifyM5 } from './verifyM5';
import { verifyChain } from './verifyChain';
import { verifyArc } from './verifyArc';
import { verifyNail } from './verifyNail';
import { verifyRing } from './verifyRing';
import { verifyWell } from './verifyWell';
import { verifyMatchFieldReset } from './verifyMatchFieldReset';
import { verifyMirror } from './verifyMirror';
import { verifyHeroPick } from './verifyHeroPick';
import { verifyHudLayout } from './verifyHudLayout';
import { verifySkillCd } from './verifySkillCd';
import { verifySkillIcons } from './verifySkillIcons';
import { verifySkillTip } from './verifySkillTip';
import { verifyTouchAim } from './verifyTouchAim';
import { verifyUiTheme } from './verifyUiTheme';
import { verifyCombatFloat } from './verifyCombatFloat';
import { verifyCombatStats } from './verifyCombatStats';
import { verifySelfMark } from './verifySelfMark';
import { verifyFineTuneRing } from './verifyFineTuneRing';
import { verifyWorldViewLock } from './verifyWorldViewLock';
import { verifyRespawnHud } from './verifyRespawnHud';
import { verifyUlt } from './verifyUlt';
import { verifyRingUlt } from './verifyRingUlt';
import { verifyChainUlt } from './verifyChainUlt';
import { verifyAimStick } from './verifyAimStick';
import { verifyHookRider } from './verifyHookRider';
import { verifyHookRiderRun } from './verifyHookRiderRun';
import { verifyHoofDust } from './verifyHoofDust';
import { verifyTechTree } from './verifyTechTree';
import { verifyGm } from './verifyGm';
import { verifyHelpCard } from './verifyHelpCard';
import { verifyUpdatePrompt } from './verifyUpdatePrompt';
import { verifyHookBrakeConvoy } from './verifyHookBrakeConvoy';
import { verifyHeroSilhouette } from './verifyHeroSilhouette';
import { verifyHookSkillFx } from './verifyHookSkillFx';
import { verifyRingSkillFx } from './verifyRingSkillFx';
import { verifyChainSkillFx } from './verifyChainSkillFx';
import { verifyNailSkillFx } from './verifyNailSkillFx';
import { verifyArcSkillFx } from './verifyArcSkillFx';
import { verifyWellSkillFx } from './verifyWellSkillFx';
import { verifyMirrorSkillFx } from './verifyMirrorSkillFx';
import { verifyHeroAppearances } from './verifyHeroAppearances';
import { verifyCombatVfx } from './verifyCombatVfx';
import { verifyCombatOverhaul } from './verifyCombatOverhaul';
import { verifyMetaRank } from './verifyMetaRank';
import { verifyArenaGround } from './verifyArenaGround';
import { verifyWarhorseGait } from './verifyWarhorseGait';
import { verifyLargeMapModes } from './verifyLargeMapModes';
import { verifyPveChapter1 } from './verifyPveChapter1';
import { verifyPveChapter2 } from './verifyPveChapter2';
import { verifyPveChapter3 } from './verifyPveChapter3';
import { verifyPveChapter4 } from './verifyPveChapter4';
import { verifyPveChapter5 } from './verifyPveChapter5';
import { verifyPveChapter6 } from './verifyPveChapter6';
import { verifyPveChapter10 } from './verifyPveChapter10';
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
import { verifyPveTutorial } from './verifyPveTutorial';
import { verifyQuake } from './verifyQuake';
import { verifyGale } from './verifyGale';
import { verifyPrism } from './verifyPrism';
import { verifyArenaBrawl } from './verifyArenaBrawl';
import { verifyPvpFirstWin } from './verifyPvpFirstWin';
import { verifyHeroArchetypes } from './verifyHeroArchetypes';
import { verifySkillDemos } from './verifySkillDemos';
import { verifyUpdatesACB } from './verifyUpdatesACB';
import { verifyCombatAudio } from './verifyCombatAudio';
import { verifyHeroPlaystyles } from './verifyHeroPlaystyles';
import { verifyKnightGear } from './verifyKnightGear';
import { verifyIronRoyale } from './verifyIronRoyale';
import { verifyIronRally } from './verifyIronRally';
import { verifyBombTag } from './verifyBombTag';
import { verifyRoyalPinball } from './verifyRoyalPinball';
import { verifyRingTilt } from './verifyRingTilt';
import { verifyMountStable } from './verifyMountStable';
import { verifyHeroIdentity } from './verifyHeroIdentity';
import { verifyCombatFeel } from './verifyCombatFeel';
import { verifySpectacleAndTouch } from './verifySpectacleAndTouch';
import { verifyDepth25d } from './verifyDepth25d';
import { verifyBattle25d } from './verifyBattle25d';
import { verifyEngineeringUpgrades } from './verifyEngineeringUpgrades';
import { verifyBootLoader } from '../ui/bootLoader';
import { registerLobbyTabsSync } from '../ui/lobbyTabLoader';
import { renderAstrolabeTab } from '../ui/lobbyAstrolabeTab';
import { buildBountyModalOverlay } from '../ui/lobbyBountyModal';
import { renderCampaignTabView } from '../ui/lobbyCampaignTab';
import { renderForgeTab } from '../ui/lobbyForgeTab';
import { renderKnightsTabView } from '../ui/lobbyKnightsTab';
import { renderRoadTabView } from '../ui/lobbyRoadTab';
import { renderStableTab } from '../ui/lobbyStableTab';

/**
 * 独立按需加载的引擎自检套件（仅在 DEV 模式或 URL 带 ?verify=1 时动态导入）。
 * 生产首屏不下载本 chunk，大幅缩减主包体积并消除 verifySkillIcons 带来的 45 张技能图多余请求。
 */
export function runCoreBootVerifies(): void {
  registerLobbyTabsSync({
    astrolabe: renderAstrolabeTab,
    bounty: buildBountyModalOverlay,
    campaign: renderCampaignTabView,
    forge: renderForgeTab,
    knights: renderKnightsTabView,
    road: renderRoadTabView,
    stable: renderStableTab,
  });
  verifyBootLoader();
  verifyM2();
  verifyM3();
  verifyM35();
  verifyM4();
  verifyEightKill();
  verifyRoyalPolo();
  verifyM5();
  verifyRing();
  verifyRingUlt();
  verifyChain();
  verifyChainUlt();
  verifyNail();
  verifyArc();
  verifyWell();
  verifyMirror();
  verifyHeroPick();
  verifyHudLayout();
  verifySkillTip();
  verifySkillCd();
  verifySkillIcons();
  verifyTouchAim();
  verifyUiTheme();
  verifyCombatFloat();
  verifyCombatStats();
  verifySelfMark();
  verifyFineTuneRing();
  verifyWorldViewLock();
  verifyRespawnHud();
  verifyUlt();
  verifyAimStick();
  verifyHookRider();
  verifyHeroSilhouette();
  verifyHookSkillFx();
  verifyRingSkillFx();
  verifyChainSkillFx();
  verifyNailSkillFx();
  verifyArcSkillFx();
  verifyWellSkillFx();
  verifyMirrorSkillFx();
  verifyTechTree();
  verifyGm();
  verifyHelpCard();
  verifyUpdatePrompt();
  verifyHookBrakeConvoy();
  verifyMatchFieldReset();
  verifyHoofDust();
  verifyCombatVfx();
  verifyCombatOverhaul();
  verifyMetaRank();
  verifyArenaGround();
  verifyWarhorseGait();
  verifyLargeMapModes();
  verifyPveChapter1();
  verifyPveChapter2();
  verifyPveChapter3();
  verifyPveChapter4();
  verifyPveChapter5();
  verifyPveChapter6();
  verifyPveChapter10();
  verifyPveTutorial();
  verifyQuake();
  verifyGale();
  verifyPrism();
  verifyArenaBrawl();
  verifyPvpFirstWin();
  verifyHeroArchetypes();
  verifySkillDemos();
  verifyUpdatesACB();
  verifyCombatAudio();
  verifyCombatFeel();
  verifySpectacleAndTouch();
  verifyHeroPlaystyles();
  verifyKnightGear();
  verifyIronRoyale();
  verifyIronRally();
  verifyBombTag();
  verifyRoyalPinball();
  verifyRingTilt();
  verifyMountStable();
  verifyHeroIdentity();
  verifyDepth25d();
  verifyBattle25d();
  verifyEngineeringUpgrades();
}

export function runHookRiderRunVerify(): void {
  verifyHookRiderRun();
}

export function runHeroAppearancesVerify(): void {
  verifyHeroAppearances();
}
