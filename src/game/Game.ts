import * as THREE from 'three';
import { viewport } from './Viewport.ts';
import { allPanicFaces } from '../models/PanicFace.ts';
import { animatePickup, createPickup } from '../models/PickupModels.ts';
import { COSTUMES, dressed } from './Costumes.ts';
import type { Goal } from './Costumes.ts';
import { CostumeFx } from './CostumeFx.ts';
import { createFanBus, warmUpRivals } from '../models/FanModels.ts';
import { FOODS } from '../models/SkinModels.ts';
import { isClear } from './RoadPath.ts';
import type { RoadBlock } from './RoadPath.ts';
import { World, type MapId } from './World.ts';
import { NEAR_MISS_GAP, Traffic, TRAFFIC_KINDS, TRAFFIC_SPAWN_Z } from './Traffic.ts';
import { Obstacles, OBSTACLE_KINDS, OBSTACLE_SPAWN_Z } from './Obstacles.ts';
import { Effects } from './Effects.ts';
import { Cinematics } from './Cinematics.ts';
import { COMPACT_MAX_SIDE, getLineDuration, SpeechBubbles } from './SpeechBubbles.ts';
import { PICKUP_HALF_LENGTH, PICKUP_SPAWN_Z, PICKUP_SPEED, RoadPlan } from './RoadPlan.ts';
import { KMH_PER_SPEED, METERS_PER_UNIT, momentumAt, speedAt, START_SPEED } from './Speed.ts';
import { POWER_METER, POWER_SECONDS, SCORING, TRICKS } from './Scoring.ts';
import { createRoomCode, RaceRoom, readRoomCode } from './RaceRoom.ts';
import { createGhost, RaceGhosts } from './RaceGhosts.ts';
import { RaceScreen } from './RaceScreen.ts';
import { ShareCard } from './ShareCard.ts';
import { ReleaseNotes } from './ReleaseNotes.ts';
import { MoodStickers, rollMood } from './Moods.ts';
import { NearMissWind } from './NearMissWind.ts';
import { CharacterPreviews } from './CharacterPreviews.ts';
import { AudioManager } from '../audio/AudioManager.ts';
import { LeaderboardService } from './LeaderboardService.ts';
import type { EnterStatus, RankedEntry, ScoreEntry } from './LeaderboardService.ts';
import { LeaderboardScreen } from './LeaderboardScreen.ts';
import { milestones, resultNote } from './Goals.ts';
import { Progress } from './Progress.ts';
import type { Counter } from './Progress.ts';
import { amount, CURRENCY } from './Catalog.ts';
import { MissionHud } from './MissionHud.ts';
import { GarageScreen } from './GarageScreen.ts';
import { Coins } from './Coins.ts';
import { huntBest, saveHuntBest, TimeHunt } from './TimeHunt.ts';
import type { Milestone, Rival } from './Goals.ts';
import { FpsMeter } from './FpsMeter.ts';
import { createCharacterVehicle, createTank, createPoliceCar, createTrafficVehicle } from '../models/ProceduralVehicles.ts';
import { createDriver, animateDriver, createPoliceOfficer, createSoldier } from '../models/DriverModels.ts';
import { CHARACTERS, getCharacter } from './Characters.ts';
import type { Character, CharacterId } from './Characters.ts';

const LANE_X = [-4.15, 0, 4.15];
const PLAYER_Z = 2.0; // Moved further forward so the ENTIRE vehicle & driver are clearly visible!
const CHAR_STORAGE_KEY = 'arcdrivers.character.v1';
const PLAYER_NAME_STORAGE_KEY = 'arcdrivers.playerName.v1';
const MAP_STORAGE_KEY = 'arcdrivers.map.v1';
const MODE_STORAGE_KEY = 'arcdrivers.mode.v1';
const PLAYED_STORAGE_KEY = 'arcdrivers.played.v1';
const SHAKE_STORAGE_KEY = 'arcdrivers.shake.v1';
// A first-ever drive: near misses come easier and the first item arrives early
const FIRST_RUN = { nearMissGap: 18, pickupWait: 4, hintAt: 6, seconds: 60 };
const NIGHT_WORDS = /gece|akşam|ışıkları/i; // Lines that make no sense in daylight
const AUDIO_SETTINGS_KEY = 'arcdrivers.audio.v1';
const DEFAULT_AUDIO_VOLUMES = { music: 1, vehicle: 1, voice: 1 };
type AudioCategory = keyof typeof DEFAULT_AUDIO_VOLUMES;
type MenuScreen = 'welcome' | 'select' | 'map' | 'over' | 'board' | 'room' | 'garage';
type GameState = 'ready' | 'playing' | 'ending' | 'over';
type PowerUpId = CharacterId;
type GameMode = 'normal' | 'timed';
// Seconds of clear road before the next item; the wait starts only once the last item and its power are gone
const PICKUP_WAIT = { min: 6, max: 20 };
const MAX_COMBO = 8;
// Time to land the next trick; it tightens with the multiplier so that big pools do get banked
const COMBO_SECONDS = 5;
const MAX_COMBO_SECONDS = 2.5;
// Above this speed the time shrinks in step with it. Cars are spaced by distance, so banking takes the same stretch of
// clear road at any speed; with a fixed time a fast run would never find a gap long enough
const COMBO_FULL_TIME_SPEED = 300 / KMH_PER_SPEED;
const LEADERBOARD_ROWS = 5;
const SCORE_WRITE_SECONDS = 0.03;
const RIVAL_ROWS = 100; // The most the table gives at once
const MILESTONE_TOAST_MS = 1800;
const ENDING_TAP_DELAY_MS = 600;
// The speed gauge is a row of blocks; it is full well past the speed a long run reaches
const GAUGE_STEPS = 14;
const GAUGE_FULL_KMH = 500;
const TIME_UP_MS = 1300;
const ENTER_ERRORS: Record<Exclude<EnterStatus, 'ok'>, string> = {
  wrong_pin: 'Bu isim alınmış ve PIN tutmuyor. Seninse tekrar dene, değilse başka isim seç.',
  locked: 'Çok fazla yanlış PIN denendi. 15 dakika sonra tekrar dene.',
  bad_name: 'Bu isim kullanılamıyor. Başka bir isim yaz.',
  bad_pin: 'PIN 4 rakam olmalı.',
};
const GRADES: [string, number][] = [['S', 100000], ['A', 35000], ['B', 10000], ['C', 0]];
// A crash brings the police; another one before they give up ends the run
const POLICE_CHASE_DURATION = 12;
const CRASH_GRACE_SECONDS = 1.65;
// The road jumps from slow motion back to full speed here, so nothing can hit the player for a moment
const POWERUP_GRACE_SECONDS = 1;
const COUNTDOWN_SECONDS = 3;
const RACE_RESULT_TITLE = 'YARIŞ SONUCU';
const formatScore = (score: number): string => String(Math.floor(score)).padStart(6, '0');

const GRACE_RING_GEOM = new THREE.RingGeometry(2.45, 2.7, 40);
GRACE_RING_GEOM.rotateX(-Math.PI / 2);

const TRAIL_GEOM = new THREE.PlaneGeometry(0.16, 1.15);
TRAIL_GEOM.rotateX(-Math.PI / 2);
const TRAIL_MAT = new THREE.MeshBasicMaterial({ color: 0x0b0e12, transparent: true, opacity: 0.62, depthWrite: false });
const trailMaterials = new Map<number, THREE.MeshBasicMaterial>();
function trailMaterial(color: number): THREE.MeshBasicMaterial {
  let material = trailMaterials.get(color);
  if (!material) trailMaterials.set(color, material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false }));
  return material;
}

const SPEECH_INTERVAL = 7; // Seconds between remarks while driving
const BRAND_COLOR = '#f6f4ee'; // Matches --brand in style.css
const CREW_COLORS = CHARACTERS.map((char) => char.stageColor); // Matches --crew in style.css
const POLICE_COLOR = '#d90429';
const POWERUP_WARNING = 1.5; // Seconds left when the screen frame starts to flicker
const TANK_SCALE = 0.92;

const POWERUP_LABELS: Record<CharacterId, string> = {
  alper: 'YAKIN GEÇ, FAZLA KAZAN!',
  borta: 'TRAFİK PANİKTE!',
  burak: 'YANDAN VUR, UÇUR!',
  umut: 'TANK MODU — EZ GEÇ!',
};

function getElement<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required UI element not found: ${selector}`);
  return element;
}

export class Game {
  canvas: HTMLCanvasElement;
  world: World;
  effects: Effects;
  costumeFx: CostumeFx;
  audio: AudioManager;
  audioVolumes: Record<AudioCategory, number>;
  leaderboard: LeaderboardService;
  boardScreen: LeaderboardScreen;
  boardReturn: MenuScreen; // Where the full table goes back to
  entering: boolean;
  offlineOffered: boolean; // The next submit plays without signing in
  leaderboardRequest: number; // Only the latest request may draw
  bubbles: SpeechBubbles;
  selectedCharacterId: CharacterId;
  playerName: string;
  player: THREE.Group | null;
  isTankForm: boolean;
  showroomPad: THREE.Group;
  showroomGroup: THREE.Group;
  showroomVehicle: THREE.Group | null;
  showroomDriver: THREE.Group | null;
  lane: number;
  targetLane: number;
  score: number;
  shownScore: number; // The HUD counts up to the real score
  distance: number; // Metres
  combo: number; // Multiplier of the latest trick, 0 when no combo is running
  comboPool: number; // Points not banked yet; a hit burns them
  momentumPool!: number; // The pool without a power's extra pay: what it will add to the speed
  momentumPoints!: number; // Banked so far this run
  momentum!: number; // Extra speed right now; eases towards what the banked points are worth
  comboTimer: number;
  comboWindow: number;
  bestCombo: number;
  nearMisses: number;
  elapsed: number;
  totalTime: number;
  speed: number;
  state: GameState;
  lastFrame: number;
  fpsMeter = FpsMeter.create(getElement('#game-root')); // Only with ?fps in the address
  frameDt: number;
  paused: boolean;
  starting: boolean;
  lateralSpeed: number;
  powerUpsThisRun: number;
  speechTimer: number;
  complainNext: boolean; // The driver reacts to a hit once the other driver has shouted
  lastLine: string;
  playerSpeakingUntil: number;
  menu: MenuScreen | null;
  menuTalkTimer: number;
  menuLineIndex: number;
  crew: THREE.Group; // All four drivers, lined up on the title screen
  crewDressed: boolean[] = [];
  cutInDriver: CharacterId | null;
  cutInTime: number;
  invulnTimer: number;
  powerGrace: number; // Protection left after a power-up cinematic
  graceRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  shakeAmount: number;
  rivals: Rival[] = []; // Everyone else's best on the shared table, as last seen
  milestones: Milestone[] = []; // Still ahead in this run
  bestBeforeRun = 0;
  endedAt = 0;
  progress: Progress;
  lookTrailTimer = 0;
  missionHud = new MissionHud();
  garage!: GarageScreen;
  coins!: Coins;
  garageReturn: MenuScreen = 'welcome';
  policeCar: THREE.Group | null;
  policeOfficer: THREE.Group | null;
  cinematicDriver: THREE.Group | null;
  endSmokeTimer: number;
  policeFlashTimer: number;
  policeFlashState: boolean;
  policeShoutTimer: number;
  policeTimer: number;
  powerUp: PowerUpId | null;
  pendingPowerUp: Character | null;
  powerUpRemaining: number;
  powerSeconds = POWER_SECONDS.alper; // Length of the running power
  powerUpFxTimer: number;
  trailTimer: number;
  trails: { mesh: THREE.Mesh; life: number }[];
  pickups: { mesh: THREE.Group; char: Character; lane: number }[];
  pickupTimer: number;
  room: RaceRoom | null; // Set from entering a room until leaving it
  invitedTo: string | null; // Room code of the link the game was opened with
  race: { seed: number; plan: RoadPlan } | null; // Set from the start of a race until its results are closed
  mode: GameMode = 'normal';
  firstRun = false;
  hinted = false; // The near-miss hint, once on the first run
  cameraShake = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  hunt: TimeHunt | null = null; // Set only for a timed run
  countdownTimer: number; // 0 when no race is about to start
  roomDrawTimer: number;
  raceGhosts: RaceGhosts;
  raceScreen: RaceScreen;
  shareCard: ShareCard;
  releaseNotes: ReleaseNotes;
  moodStickers: MoodStickers;
  nearMissWind: NearMissWind;
  compact = false; // Small screens keep only the edges of the picture for the HUD
  traffic: Traffic;
  obstacles: Obstacles;
  cinematics: Cinematics;
  scoreEl: HTMLElement;
  comboEl: HTMLElement;
  comboTrickEl: HTMLElement;
  comboMultEl: HTMLElement;
  comboPoolEl: HTMLElement;
  comboFillEl: HTMLElement;
  speedEl: HTMLElement;
  speedGaugeEl: HTMLElement;
  lastGaugeStep = -1;
  powerHudEl: HTMLElement;
  powerFrameEl: HTMLElement;
  powerNameEl: HTMLElement;
  powerFillEl: HTMLElement;
  recorderEl: HTMLElement;
  recorderFrameEl: HTMLElement;
  recorderTimeEl: HTMLElement;
  recorderLiveEl: HTMLElement;
  recorderBatteryEl: HTMLElement;
  recorderChargeEl: HTMLElement;
  viewersEl: HTMLElement;
  viewers: number; // Audience of Alper's live stream; grows with every near miss
  policeHudEl: HTMLElement;
  policeFillEl: HTMLElement;
  pauseButtonEl: HTMLElement;
  pauseScreenEl: HTMLElement;
  skipButtonEl: HTMLElement;
  menuScreens: Record<MenuScreen, HTMLElement>;
  cutInEl: HTMLElement;
  cutInFaceEl: HTMLCanvasElement;
  nicknameInputEl: HTMLInputElement;
  nicknameErrorEl: HTMLElement;
  pinInputEl: HTMLInputElement;
  controlsToastEl: HTMLElement;
  controlsToastTimeout: ReturnType<typeof setTimeout> | null;
  toastTimeout: ReturnType<typeof setTimeout> | null;
  lastScoreText: string;
  scoreWrittenAt = 0;
  lastSpeedText: string;
  previews: CharacterPreviews;

  constructor() {
    this.canvas = getElement<HTMLCanvasElement>('#game-canvas');
    this.world = new World(this.canvas);
    this.effects = new Effects(this.world.scene);
    this.costumeFx = new CostumeFx(this.effects, getElement('#game-root'));
    this.graceRing = new THREE.Mesh(GRACE_RING_GEOM, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    this.graceRing.visible = false;
    this.world.scene.add(this.graceRing);
    this.audio = new AudioManager();
    this.audioVolumes = this.loadAudioVolumes();
    for (const category of Object.keys(DEFAULT_AUDIO_VOLUMES) as AudioCategory[]) {
      const volume = this.audioVolumes[category];
      this.audio.setCategoryVolume(category, volume);
    }
    this.leaderboard = new LeaderboardService();
    this.boardScreen = new LeaderboardScreen(this.leaderboard);
    this.boardReturn = 'welcome';
    this.entering = false;
    this.offlineOffered = false;
    this.leaderboardRequest = 0;
    this.bubbles = new SpeechBubbles(getElement('#speech-layer'), this.world.camera, {
      speakAnimalese: (text, voice) => this.audio.speakAnimalese(text, voice),
      portrait: (name) => {
        const char = CHARACTERS.find((candidate) => candidate.name === name);
        return char ? this.previews.face(char.id) : null;
      },
      onRadioOpen: () => this.audio.radioOpen(),
    });

    this.selectedCharacterId = this.loadSavedCharacter();
    this.progress = new Progress(this.leaderboard.session?.name ?? null);
    this.coins = new Coins(this.world.scene, LANE_X);
    this.garage = new GarageScreen(this.progress, {
      onDriver: (id) => void this.selectCharacter(id),
      onChange: () => void this.selectCharacter(this.selectedCharacterId),
      onSaved: () => void this.syncProgress(),
    });
    this.playerName = this.leaderboard.session?.name ?? this.loadSavedPlayerName();
    this.player = null;
    this.isTankForm = false;
    this.showroomPad = this.createShowroomPad();
    this.showroomGroup = new THREE.Group();
    this.showroomGroup.position.set(2.55, 0.05, 3.4);
    this.showroomVehicle = null;
    this.showroomDriver = null;
    this.world.scene.add(this.showroomPad);
    this.world.scene.add(this.showroomGroup);

    this.lane = 1;
    this.targetLane = 1;
    this.score = 0;
    this.shownScore = 0;
    this.distance = 0;
    this.combo = 0;
    this.comboPool = 0;
    this.momentumPool = 0;
    this.momentumPoints = 0;
    this.momentum = 0;
    this.comboTimer = 0;
    this.comboWindow = COMBO_SECONDS;
    this.bestCombo = 0;
    this.nearMisses = 0;
    this.elapsed = 0;
    this.totalTime = 0;
    this.speed = START_SPEED;
    this.state = 'ready';
    this.lastFrame = 0;
    this.frameDt = 0;
    this.paused = false;
    this.starting = false;
    this.lateralSpeed = 0;
    this.powerUpsThisRun = 0;
    this.speechTimer = 0;
    this.complainNext = false;
    this.lastLine = '';
    this.playerSpeakingUntil = 0;
    this.menu = null;
    this.menuTalkTimer = 0;
    this.menuLineIndex = 0;
    this.cutInDriver = null;
    this.cutInTime = 0;
    this.crew = new THREE.Group();
    CHARACTERS.forEach((char, i) => {
      const driver = createDriver(char.id, { pose: 'standing' });
      driver.position.set((i - 1.5) * 0.98, 0, i % 2 ? 0.55 : 0.1);
      driver.rotation.y = (1.5 - i) * 0.14;
      this.crew.add(driver);
      this.crewDressed.push(false);
    });
    this.crew.position.set(3.0, 0.05, 4.4);
    this.world.scene.add(this.crew);

    // Crash grace window + police chase car
    this.invulnTimer = 0;
    this.powerGrace = 0;
    this.shakeAmount = 0;
    this.policeCar = null;
    this.policeOfficer = null;
    this.cinematicDriver = null;
    this.endSmokeTimer = 0;
    this.policeFlashTimer = 0;
    this.policeFlashState = false;
    this.policeShoutTimer = 0;
    this.policeTimer = 0;

    // Active character-specific power-up state
    this.powerUp = null; // 'alper' | 'borta' | 'burak' | 'umut' | null
    this.pendingPowerUp = null;
    this.powerUpRemaining = 0;
    this.powerUpFxTimer = 0;
    this.trailTimer = 0;
    this.trails = [];

    this.pickups = [];
    this.pickupTimer = this.rollPickupWait();

    this.room = null;
    this.invitedTo = this.leaderboard.isShared ? readRoomCode(location.search) : null;
    this.race = null;
    this.countdownTimer = 0;
    this.roomDrawTimer = 0;
    this.raceGhosts = new RaceGhosts(this.world.scene, PLAYER_Z);
    this.raceScreen = new RaceScreen((id) => void this.selectCharacter(id, { playVoice: true }));

    const getRoadBlocks = () => this.getRoadBlocks();
    this.traffic = new Traffic(this.world.scene, {
      getRoadBlocks,
      onCollision: (hitVehicle) => this.handleCrash(hitVehicle),
      onNearMiss: (vehicle) => this.nearMiss(vehicle),
      onSmash: (pos) => {
        this.audio.drift();
        this.landTrick('smash');
        if (this.powerUp === 'burak') this.costumeFx.smash(this.screenPoint(pos));
        this.effects.burst({ position: pos.clone().add(new THREE.Vector3(0, 0.9, 0)), count: 14, color: 0xffb347, speed: 6, size: 0.14, life: 0.55, gravity: 3 });
      },
      onCrush: (pos) => {
        this.audio.tankBlast();
        this.landTrick('crush');
        this.effects.burst({ position: pos.clone().add(new THREE.Vector3(0, 0.6, 0)), count: 18, color: 0xff8c3d, speed: 7, size: 0.16, life: 0.65, gravity: 3.5 });
      },
      onScare: (pos) => {
        this.costumeFx.passed(this.screenPoint(pos));
        if (this.invulnTimer <= 0 && this.powerGrace <= 0) this.landTrick('scare');
      },
    });

    this.obstacles = new Obstacles(this.world.scene, {
      getRoadBlocks,
      onHit: (pos, label) => this.handleObstacleHit(pos, label),
      onShout: (soldier, line) => this.bubbles.show(soldier, this.obstacles.rivals ? 'TARAFTAR' : 'ASKER', line, 3200, {
        role: 'traffic',
        variant: 'reaction',
        voice: 'male',
      }),
      onCrush: (pos) => {
        this.audio.tankBlast();
        this.landTrick('crushObstacle');
        this.effects.burst({ position: pos.clone().add(new THREE.Vector3(0, 0.4, 0)), count: 12, color: 0xff8c3d, speed: 6, size: 0.13, life: 0.5, gravity: 3 });
      },
    });

    this.cinematics = new Cinematics(this.world, this.audio, {
      onSpeech: (actor, name, line, duration, options) => this.bubbles.show(actor, name, line, duration, options),
      onShotStart: (profile) => this.beginShot(profile),
      onShotEnd: () => this.endShot(),
    });

    this.scoreEl = getElement('#score');
    this.comboEl = getElement('#combo');
    this.comboTrickEl = getElement('#combo-trick');
    this.comboMultEl = getElement('#combo-mult');
    this.comboPoolEl = getElement('#combo-pool');
    this.comboFillEl = getElement('#combo-fill');
    this.comboEl.addEventListener('animationend', (event) => {
      if (event.target === this.comboEl) this.comboEl.className = 'combo';
    });
    this.speedEl = getElement('#speed');
    this.speedGaugeEl = getElement('#speed-gauge-fill');
    this.powerHudEl = getElement('#powerup-hud');
    this.powerFrameEl = getElement('#power-frame');
    this.powerNameEl = getElement('#powerup-name');
    this.powerFillEl = getElement('#powerup-fill');
    this.recorderEl = getElement('#recorder');
    this.recorderFrameEl = getElement('#recorder-frame');
    this.recorderTimeEl = getElement('#recorder-time');
    this.recorderLiveEl = getElement('#recorder-live');
    this.recorderBatteryEl = getElement('#recorder-battery');
    this.recorderChargeEl = getElement('#recorder-charge');
    this.viewersEl = getElement('#recorder-viewers');
    this.viewers = 0;
    this.policeHudEl = getElement('#police-hud');
    this.policeFillEl = getElement('#police-fill');
    this.pauseButtonEl = getElement('#pause-button');
    this.pauseScreenEl = getElement('#pause-screen');
    this.skipButtonEl = getElement('#skip-button');
    this.menuScreens = {
      welcome: getElement('#welcome-screen'),
      select: getElement('#start-screen'),
      map: getElement('#map-screen'),
      over: getElement('#game-over-screen'),
      board: getElement('#board-screen'),
      garage: getElement('#garage-screen'),
      room: getElement('#room-screen'),
    };
    this.cutInEl = getElement('#cut-in');
    this.cutInFaceEl = getElement<HTMLCanvasElement>('#cut-in-face');
    this.nicknameInputEl = getElement<HTMLInputElement>('#nickname-input');
    this.nicknameErrorEl = getElement('#nickname-error');
    this.pinInputEl = getElement<HTMLInputElement>('#pin-input');
    this.controlsToastEl = getElement('#controls-toast');
    this.controlsToastTimeout = null;
    this.toastTimeout = null;
    this.updatePlayerCard();
    this.updateRoomButtons();
    this.lastScoreText = '';
    this.lastSpeedText = '';

    this.buildCharacterSelector();
    this.previews = new CharacterPreviews();
    this.shareCard = new ShareCard();
    this.releaseNotes = new ReleaseNotes();
    this.moodStickers = new MoodStickers();
    this.nearMissWind = new NearMissWind();
    this.bindUI();
    this.fitScreen();
    window.addEventListener('resize', () => this.fitScreen());
    this.updateBest();
    this.renderLeaderboard();
    this.selectCharacter(this.selectedCharacterId, { playVoice: false });
    this.selectMap(this.loadMap());
    this.setMenu('welcome');
    void this.syncProgress();
    this.warmUp();

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);

    const loading = getElement('#loading-screen');
    requestAnimationFrame(() => loading.classList.add('done'));
  }

  /** Builds and draws once whatever first appears mid-run, so models, shaders and textures do not stall the road. */
  warmUp(): void {
    const { world } = this;
    const models = new THREE.Group();
    for (const kind of new Set(TRAFFIC_KINDS)) models.add(createTrafficVehicle(kind, 'male'), createTrafficVehicle(kind, 'female'));
    for (const kind of OBSTACLE_KINDS) models.add(this.obstacles.buildMesh(kind));
    for (const char of CHARACTERS) {
      models.add(createPickup(char));
      for (const food of char.id === 'alper' ? FOODS : [FOODS[0]]) models.add(createPickup(char, { outfit: true, food }));
      world.renderer.initTexture(world.getBackdrop([char.stageColor], true));
    }
    models.add(...allPanicFaces(), ...this.effects.warmUpModels(), createPoliceOfficer());
    models.add(createFanBus(), ...warmUpRivals());
    models.add(this.coins.model(), createTank(), createPoliceCar(), createSoldier(), createGhost(CHARACTERS[0], CHARACTERS[0].name).group);
    world.renderer.initTexture(world.getBackdrop([POLICE_COLOR], true));
    models.traverse((part) => { part.frustumCulled = false; });
    this.effects.smoke(new THREE.Vector3(0, 0, -20), { count: 1, life: 0.01 });
    world.scene.add(models);
    const hidden = !world.environment.visible;
    world.environment.visible = true; // The road's own shaders too, not on the first frame of the first drive
    world.render();
    world.environment.visible = !hidden;
    world.scene.remove(models);
    this.previews.warmUp(this.cutInFaceEl);
  }

  loadSavedCharacter(): CharacterId {
    try {
      const id = localStorage.getItem(CHAR_STORAGE_KEY);
      const character = CHARACTERS.find((entry) => entry.id === id);
      if (character) return character.id;
    } catch { /* ignore */ }
    return 'alper';
  }

  loadSavedPlayerName(): string {
    try {
      return (localStorage.getItem(PLAYER_NAME_STORAGE_KEY) || '').trim().slice(0, 18);
    } catch { /* ignore */ }
    return '';
  }

  loadAudioVolumes(): Record<AudioCategory, number> {
    try {
        const saved = JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY) || '{}') as Partial<Record<AudioCategory, unknown>>;
        const volumes: Record<AudioCategory, number> = { ...DEFAULT_AUDIO_VOLUMES };
        for (const category of Object.keys(DEFAULT_AUDIO_VOLUMES) as AudioCategory[]) {
          const fallback = DEFAULT_AUDIO_VOLUMES[category];
          const volume = saved[category];
          volumes[category] = typeof volume === 'number' && Number.isFinite(volume)
            ? Math.min(1, Math.max(0, volume))
            : fallback;
        }
        return volumes;
    } catch {
      return { ...DEFAULT_AUDIO_VOLUMES };
    }
  }

  saveAudioVolumes(): void {
    try {
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(this.audioVolumes));
    } catch { /* ignore unavailable storage */ }
  }

  bindAudioSettings(): void {
    const shake = getElement<HTMLInputElement>('#camera-shake');
    try {
      const saved = localStorage.getItem(SHAKE_STORAGE_KEY);
      if (saved) this.cameraShake = saved === 'on';
    } catch { /* ignore */ }
    shake.checked = this.cameraShake;
    shake.addEventListener('change', () => {
      this.cameraShake = shake.checked;
      try { localStorage.setItem(SHAKE_STORAGE_KEY, shake.checked ? 'on' : 'off'); } catch { /* ignore */ }
    });
    const panel = getElement('#audio-settings');
    const toggle = getElement('#audio-settings-toggle');
    const setOpen = (open: boolean): void => {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', () => setOpen(panel.hidden));
    getElement('#audio-settings-close').addEventListener('click', () => setOpen(false));
    document.addEventListener('pointerdown', (event) => {
      if (event.target instanceof Node && !panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) {
        event.preventDefault(); // Do not also toggle pause
        setOpen(false);
        toggle.focus();
      }
    });

    for (const category of Object.keys(DEFAULT_AUDIO_VOLUMES) as AudioCategory[]) {
      const slider = getElement<HTMLInputElement>(`#${category}-volume`);
      const output = getElement<HTMLOutputElement>(`#${category}-volume-value`);
      slider.value = String(this.audioVolumes[category]);
      output.value = `${Math.round(this.audioVolumes[category] * 100)}%`;
      slider.addEventListener('input', () => {
        const volume = this.audio.setCategoryVolume(category, Number(slider.value));
        this.audioVolumes[category] = volume;
        output.value = `${Math.round(volume * 100)}%`;
      });
      slider.addEventListener('change', () => this.saveAudioVolumes());
    }
  }

  createShowroomPad(): THREE.Group {
    const group = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.05, 3.25, 0.14, 24),
      new THREE.MeshLambertMaterial({ color: 0x151e28 }),
    );
    base.position.y = -0.02;
    group.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.08, 0.045, 6, 32),
      new THREE.MeshBasicMaterial({ color: 0xf6f4ee }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.055;
    group.add(ring);

    group.userData.ring = ring;
    group.position.set(2.55, 0, 3.4);
    return group;
  }

  buildCharacterSelector(): void {
    const container = getElement('#character-grid');
    container.innerHTML = '';
    for (const char of CHARACTERS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'char-card';
      card.dataset.char = char.id;
      card.style.setProperty('--char-stage', char.stageColor);
      card.innerHTML = `
        <canvas data-preview="${char.id}" aria-hidden="true"></canvas>
        <span class="char-number" aria-hidden="true">${CHARACTERS.indexOf(char) + 1}</span>
        <strong>${char.name}</strong>
      `;
      card.addEventListener('click', () => this.selectCharacter(char.id, { playVoice: true }));
      container.appendChild(card);
    }
  }

  /** A driver's own vehicle in what they are wearing, or what is being tried on in the showroom. */
  createVehicle(id: CharacterId, withDriver = true): THREE.Group {
    const tried = this.menu === 'garage' && this.garage.selected?.kind === 'skin' ? this.garage.selected : undefined;
    return createCharacterVehicle(id, { withDriver, skin: tried ?? this.progress.equipped(id, 'skin'), outfit: this.wears(id) });
  }

  /** Whether a driver is shown in their skin: worn, or being tried on in the showroom. */
  wears(id: CharacterId): boolean {
    const trying = this.menu === 'garage' && this.garage.trying && id === this.garage.driver;
    return trying || this.progress.wearsCostume(id);
  }

  /** The driver as they look and talk right now. */
  persona(id: CharacterId): Character {
    const char = getCharacter(id);
    return this.wears(id) ? dressed(char) : char;
  }

  /** The line-up and the close-ups follow what each driver wears. */
  dressCrew(): void {
    CHARACTERS.forEach((char, i) => {
      const outfit = this.wears(char.id);
      this.previews.wear(char.id, outfit);
      if (outfit === this.crewDressed[i]) return;
      this.crewDressed[i] = outfit;
      const old = this.crew.children[i];
      const driver = createDriver(char.id, { pose: 'standing', outfit });
      driver.position.copy(old.position);
      driver.rotation.copy(old.rotation);
      this.crew.remove(old);
      this.crew.add(driver);
      // Back into its own place: the line-up is read by index
      this.crew.children.splice(i, 0, this.crew.children.pop()!);
    });
  }

  /** Counts towards the driver's skin and says so the moment it opens. */
  earnCostume(counter: Goal['counter'], amount = 1): boolean {
    const opened = this.progress.earn(this.selectedCharacterId, counter, amount);
    if (opened) {
      this.progress.save();
      this.showToast(`SKİN AÇILDI: ${COSTUMES[this.selectedCharacterId].name}!`, MILESTONE_TOAST_MS);
    }
    return opened;
  }

  openGarage(): void {
    this.garageReturn = this.menu === 'welcome' ? 'welcome' : 'select';
    this.garage.selected = null;
    this.garage.trying = false;
    this.setMenu('garage');
    void this.selectCharacter(this.selectedCharacterId);
  }

  closeGarage(): void {
    this.garage.selected = null;
    this.garage.trying = false;
    const home = this.garageReturn === 'welcome';
    this.returnToMenu(home ? 'welcome' : 'select');
    if (home) void this.selectCharacter(this.selectedCharacterId); // Takes off what was only tried on
  }

  drawMissionHud(): void {
    // A race shows its standings there, so it keeps only the wallet
    this.missionHud.draw(this.progress.data.coins, this.race ? [] : this.progress.missions(this.selectedCharacterId));
  }

  drawWallet(): void {
    for (const element of document.querySelectorAll('.wallet')) element.textContent = `${amount(this.progress.data.coins)} ${CURRENCY}`;
  }

  /** Shares the signed-in player's progress with their other browsers and takes over what they did there. */
  async syncProgress(): Promise<void> {
    const { progress, leaderboard } = this;
    if (!leaderboard.isShared || leaderboard.session?.name !== progress.player) return;
    try {
      const shares = await leaderboard.syncProgress(progress.device, progress.share());
      // Nothing changes under a drive; the next sync brings it
      if (!shares || !this.menu || this.starting) return;
      const worn = () => JSON.stringify(CHARACTERS.map(({ id }) =>
        [progress.equipped(id, 'skin')?.id, progress.equipped(id, 'trail')?.id, progress.wearsCostume(id)]));
      const before = worn();
      progress.receive(shares);
      if (worn() !== before || this.menu === 'garage') void this.selectCharacter(this.selectedCharacterId);
      else this.drawWallet();
    } catch (error) {
      console.warn('Progress not synced yet:', error); // Kept on this device and sent with the next one
    }
  }

  /** What the run that just ended put in the wallet. */
  drawEarnings(): void {
    const { picked, finished } = this.progress.run;
    const reward = finished.reduce((sum, mission) => sum + mission.reward, 0);
    // Opening the shop would leave the room, so a race result has no shortcut to it
    getElement('.earned-row button').hidden = Boolean(this.race);
    getElement('#earned').textContent = `+${amount(picked + reward)} ${CURRENCY}${finished.length ? ` • ${finished.length} GÖREV TAMAM` : ''}`;
    this.drawWallet();
  }

  countProgress(counter: Counter, amount = 1): void {
    const finished = this.progress.count(this.selectedCharacterId, counter, amount);
    if (!finished.length) return;
    const reward = finished.reduce((sum, mission) => sum + mission.reward, 0);
    this.showToast(`GÖREV TAMAM! +${reward} ${CURRENCY}`, MILESTONE_TOAST_MS);
  }

  updateCoins(dt: number, speed: number): void {
    if (!this.player) return;
    for (const position of this.coins.update(dt, speed, this.totalTime, this.player.position, () => this.getRoadBlocks())) {
      this.progress.pickUpCoin();
      this.countProgress('coin');
      this.audio.coin();
      this.effects.burst({ position, count: 5, color: 0xffd75e, speed: 2.5, size: 0.08, life: 0.3, gravity: 1 });
    }
  }

  async selectCharacter(id: CharacterId, { playVoice = false }: { playVoice?: boolean } = {}): Promise<void> {
    this.selectedCharacterId = getCharacter(id).id;
    this.dressCrew();
    const char = this.persona(this.selectedCharacterId);
    this.room?.setCharacter(char.id);
    if (this.menu === 'room') {
      this.setStageColor(char.stageColor);
      this.world.setStage(char.stageColor);
      this.drawRoom();
    }
    try { localStorage.setItem(CHAR_STORAGE_KEY, char.id); } catch { /* ignore */ }
    if (this.menu === 'garage') {
      this.setStageColor(char.stageColor);
      this.world.setStage(char.stageColor);
      this.garage.draw(char.id);
    }

    // Rebuild showroom showcase: vehicle + driver STANDING beside it holding their signature item!
    if (this.showroomVehicle) this.showroomGroup.remove(this.showroomVehicle);
    if (this.showroomDriver) this.showroomGroup.remove(this.showroomDriver);
    this.showroomVehicle = this.createVehicle(char.id, false);
    const beam = this.showroomVehicle.getObjectByName('headlight-beam');
    if (beam) beam.visible = false; // Reads as a grey smear on the flat backdrop
    this.showroomVehicle.position.set(char.id === 'alper' ? -0.4 : -0.5, 0, -0.5);
    this.showroomGroup.add(this.showroomVehicle);

    this.showroomDriver = createDriver(char.id, { pose: 'standing', outfit: this.wears(char.id) });
    this.showroomDriver.position.set(1.05, 0, 1.5);
    this.showroomDriver.rotation.y = -0.25;
    this.showroomGroup.add(this.showroomDriver);

    // Build actual gameplay player vehicle (with driver seated inside/on it)
    if (this.player) this.world.scene.remove(this.player);
    this.isTankForm = false;
    this.player = this.createVehicle(char.id, true);
    this.player.rotation.order = 'YXZ';
    this.player.position.set(LANE_X[this.targetLane], 0, PLAYER_Z);
    this.player.rotation.set(0, Math.PI, 0);
    this.player.visible = this.state === 'playing';
    this.world.scene.add(this.player);

    document.querySelectorAll<HTMLElement>('.char-card').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.char === char.id);
      btn.setAttribute('aria-pressed', String(btn.dataset.char === char.id));
    });
    if (this.menu === 'select') this.showProfile(char);
    this.drawWallet();
    if (playVoice) {
      this.bubbles.clear();
      await this.audio.start();
      if ((this.menu === 'select' || this.menu === 'room') && this.selectedCharacterId === char.id) this.talkInMenu();
    }
  }

  /** The same picture on every screen: the interface scales with the window, and narrow windows step the camera back. */
  fitScreen(): void {
    const { innerWidth: width, innerHeight: height } = window;
    const root = getElement('#game-root');
    this.compact = Math.min(width, height) <= COMPACT_MAX_SIDE;
    // The whole interface is sized in rem, so it grows and shrinks as one with the window. Phones keep the browser's size.
    const fit = width >= height ? Math.min(width / 1280, height / 720) : Math.min(width / 700, height / 940); // Upright: tablets
    const scale = this.compact ? 1 : THREE.MathUtils.clamp(fit, 0.9, 2);
    document.documentElement.style.fontSize = `${scale * 100}%`;
    root.classList.toggle('touch', matchMedia('(pointer: coarse)').matches || width <= 820);
    root.classList.toggle('compact', this.compact);
    this.world.fitRoad(!this.menu);
  }

  /** Every menu shares one poster stage; `null` clears it away for the drive. */
  setMenu(menu: MenuScreen | null): void {
    this.menu = menu;
    getElement('#game-root').classList.toggle('in-menu', menu !== null);
    getElement('#game-root').classList.toggle('on-welcome', menu === 'welcome');
    for (const [name, screen] of Object.entries(this.menuScreens)) screen.classList.toggle('hidden', name !== menu);
    this.previews.setActive(menu === 'select');
    this.crew.visible = menu === 'welcome';
    this.showroomPad.visible = menu !== null;
    this.showroomGroup.visible = menu !== null && menu !== 'welcome';
    this.world.camera.fov = menu ? 40 : 57;
    this.world.camera.clearViewOffset();
    this.world.fitRoad(!menu);
    this.bubbles.clear();
    this.menuTalkTimer = 0.9;

    const char = getCharacter(this.selectedCharacterId);
    if (menu === 'select') {
      this.showProfile(char);
      return;
    }
    const color = menu === 'welcome' ? BRAND_COLOR : char.stageColor;
    this.setStageColor(color);
    this.world.setStage(...this.getStageColors());
    if (menu !== 'welcome') this.playWipe();
  }

  /** The title screen belongs to all four drivers, the other menus to the chosen one. */
  getStageColors(): string[] {
    if (!this.menu) return [];
    return this.menu === 'welcome' ? CREW_COLORS : [getCharacter(this.selectedCharacterId).stageColor];
  }

  setStageColor(color: string): void {
    const { style } = getElement('#game-root');
    style.setProperty('--stage', color);
    style.setProperty('--on-stage', color === BRAND_COLOR ? 'var(--ink)' : 'var(--paper)');
  }

  /** A slanted slash covers the screen and sweeps off, hiding whatever changed underneath. */
  playWipe(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    getElement('#slash-wipe').animate(
      [{ transform: 'translateX(-6%) skewX(-22deg)' }, { transform: 'translateX(130%) skewX(-22deg)' }],
      { duration: 480, easing: 'cubic-bezier(.6, 0, .3, 1)' },
    );
  }

  /** Spells a word in mismatched letters, as if cut out of magazines. */
  setCutout(element: HTMLElement, text: string): void {
    element.setAttribute('aria-label', text);
    element.replaceChildren(...Array.from(text, (letter, i) => {
      const span = document.createElement('span');
      span.textContent = letter;
      if (letter === ' ') span.className = 'gap';
      span.style.setProperty('--i', String(i));
      return span;
    }));
  }

  showProfile(char: Character): void {
    this.world.setStage(char.stageColor);
    this.setStageColor(char.stageColor);
    this.setCutout(getElement('#select-name'), char.name);
    getElement('#select-vehicle').textContent = char.vehicleName;
    getElement('#select-item').textContent = char.item;
    getElement('#select-power').textContent = char.power;
    this.playWipe();
  }

  /** Cinematic dressing: flat colour sky, slash wipe and a cut-in with the driver's eyes. */
  beginShot(profile: Character | 'police'): void {
    const police = profile === 'police';
    const color = police ? POLICE_COLOR : profile.stageColor;
    getElement('#game-root').classList.add('in-shot');
    this.bubbles.inShot = true;
    this.bubbles.clear(); // Leftover chatter would stack on the cinematic line
    this.moodStickers.land();
    // Slide the picture up so the cut-in strip does not cover the wheels
    const { camera } = this.world;
    camera.setViewOffset(camera.aspect, 1, 0, 0.08, camera.aspect, 1);
    this.setStageColor(color);
    this.world.setShot(color);
    this.setCutout(getElement('#cut-in-title'), police ? 'YAKALANDIN!' : profile.shotTitle);
    getElement('#shot-hint').textContent = police ? '' : profile.shotHint;
    this.cutInDriver = police ? this.selectedCharacterId : profile.id;
    this.cutInTime = 0;
    this.cutInEl.classList.add('active');
    this.playWipe();
  }

  endShot(): void {
    getElement('#game-root').classList.remove('in-shot');
    this.world.camera.clearViewOffset();
    this.bubbles.inShot = false;
    this.setStageColor(getCharacter(this.selectedCharacterId).stageColor);
    this.world.setShot(null);
    this.cutInDriver = null;
    this.cutInEl.classList.remove('active');
    this.playWipe();
  }

  updateCutIn(dt: number): void {
    if (!this.cutInDriver) return;
    this.cutInTime += dt;
    this.previews.renderCutIn(this.cutInDriver, this.cutInTime, this.cutInFaceEl);
  }

  /** Menu chatter: the crew takes turns on the title screen, elsewhere the chosen driver talks. */
  talkInMenu(): void {
    const turn = this.menuLineIndex++;
    let char = this.persona(this.selectedCharacterId);
    if (this.menu === 'board') return; // A bubble would cover the table
    let speaker: THREE.Object3D | null = this.showroomDriver;
    let line = [char.powerLines[0], ...char.selectLines][turn % (char.selectLines.length + 1)];
    if (this.menu === 'welcome') {
      const index = (turn * 3) % CHARACTERS.length; // Hops around the line-up
      char = this.persona(CHARACTERS[index].id);
      speaker = this.crew.children[index];
      line = char.selectLines[Math.floor(turn / CHARACTERS.length) % char.selectLines.length];
    } else if (this.menu === 'map') {
      line = turn % 2 ? line : char.mapLines[this.world.map];
    } else if (this.menu === 'over') {
      line = this.pickLine(char.loseLines);
    }
    if (!speaker) return;
    const typing = getLineDuration(line);
    this.bubbles.clear();
    this.bubbles.show(speaker, char.name, line, (typing + 2.4) * 1000, {
      role: 'character',
      accent: char.stageColor,
      voice: char.voice,
      nearby: true,
    });
    this.playerSpeakingUntil = this.totalTime + typing;
    this.menuTalkTimer = this.menu === 'over' ? Infinity : typing + (this.menu === 'welcome' ? 3 : 5);
  }

  selectMap(map: MapId): void {
    this.world.setMap(map);
    this.world.setStage(...this.getStageColors());
    getElement('#game-root').classList.toggle('day', map === 'day');
    document.querySelectorAll<HTMLElement>('#map-picker button').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.map === map));
    });
    try { localStorage.setItem(MAP_STORAGE_KEY, map); } catch { /* ignore */ }
  }

  showMapSelection(): void {
    document.querySelectorAll<HTMLElement>('#map-picker button').forEach((button) => {
      this.world.drawPreview(button.dataset.map as MapId, button.querySelector('canvas')!);
    });
    this.setMenu('map');
    this.menuLineIndex = 0; // Opens with the line about the map
  }

  /** Picks a map on the map screen and lets the driver comment on it. */
  chooseMap(map: MapId): void {
    if (map === this.world.map) return;
    this.selectMap(map);
    this.menuLineIndex = 0;
    this.talkInMenu();
  }

  loadMap(): MapId {
    try { return localStorage.getItem(MAP_STORAGE_KEY) === 'day' ? 'day' : 'night'; } catch { return 'night'; }
  }

  stepSelection(direction: number): void {
    const index = CHARACTERS.findIndex((char) => char.id === this.selectedCharacterId);
    const next = CHARACTERS[(index + direction + CHARACTERS.length) % CHARACTERS.length];
    void this.selectCharacter(next.id, { playVoice: true });
  }

  bindUI(): void {
    window.addEventListener('online', () => {
      void this.renderLeaderboard(); // Also sends runs that are waiting
      void this.syncProgress();
    });
    getElement('#nickname-form').addEventListener('submit', (event) => {
      event.preventDefault();
      void this.enterGame();
    });
    for (const input of [this.nicknameInputEl, this.pinInputEl]) {
      input.addEventListener('input', () => this.showEnterError(null));
    }
    getElement('#switch-player-button').addEventListener('click', () => this.switchPlayer());
    document.querySelectorAll('[data-open-board]').forEach((button) => {
      button.addEventListener('click', () => this.openBoard());
    });
    getElement('#friends-button').addEventListener('click', () => void this.playWithFriends());
    getElement('#score-share-button').addEventListener('click', () => void this.shareScore());
    document.querySelectorAll<HTMLElement>('#room-maps button').forEach((button) => {
      button.addEventListener('click', () => {
        this.selectMap(button.dataset.map as MapId);
        this.drawRoom();
      });
    });
    getElement('#board-back-button').addEventListener('click', () => this.setMenu(this.boardReturn));
    document.querySelectorAll('[data-go-home]').forEach((button) => {
      button.addEventListener('click', () => this.returnToMenu('welcome'));
    });
    document.querySelectorAll<HTMLElement>('#map-picker button').forEach((button) => {
      button.addEventListener('click', () => this.chooseMap(button.dataset.map as MapId));
    });
    getElement('#map-button').addEventListener('click', () => this.confirmDriver());
    getElement('#room-start-button').addEventListener('click', () => this.startRoomRace());
    getElement('#room-share-button').addEventListener('click', () => void this.shareRoom());
    getElement('#room-leave-button').addEventListener('click', () => this.returnToMenu('welcome'));
    window.addEventListener('pagehide', () => this.room?.leave());
    window.addEventListener('pagehide', () => this.progress.save());
    window.addEventListener('pageshow', (event) => { if (event.persisted && this.room) this.returnToMenu(); });
    getElement('#map-back-button').addEventListener('click', () => this.setMenu('select'));
    getElement('#start-button').addEventListener('click', () => this.start());
    document.querySelectorAll<HTMLElement>('#mode-picker button').forEach((button) => {
      button.addEventListener('click', () => this.chooseMode(button.dataset.mode as GameMode));
    });
    let saved: string | null = null;
    try { saved = localStorage.getItem(MODE_STORAGE_KEY); } catch { /* ignore */ }
    this.chooseMode(saved === 'timed' ? 'timed' : 'normal');
    getElement('#restart-button').addEventListener('click', () => this.playAgain());
    document.querySelectorAll('[data-open-garage]').forEach((button) => {
      button.addEventListener('click', () => this.openGarage());
    });
    getElement('#garage-back-button').addEventListener('click', () => this.closeGarage());
    // A tap anywhere skips the ending, but not the tap that was still steering when the run ended
    this.canvas.addEventListener('pointerdown', () => {
      if (performance.now() - this.endedAt > ENDING_TAP_DELAY_MS) this.skipEnding();
    });
    document.querySelector('#change-char-button')?.addEventListener('click', () => this.returnToMenu());
    getElement('#sound-toggle').addEventListener('click', () => {
      this.audio.setEnabled(!this.audio.enabled);
      getElement('#sound-icon').textContent = this.audio.enabled ? '♫' : '×';
      getElement('#sound-toggle').setAttribute('aria-pressed', String(this.audio.enabled));
    });
    this.bindAudioSettings();
    this.pauseButtonEl.addEventListener('click', () => this.setPaused(true));
    getElement('#resume-button').addEventListener('click', () => this.setPaused(false));
    getElement('#pause-menu-button').addEventListener('click', () => this.returnToMenu());
    this.skipButtonEl.addEventListener('click', () => this.skipEnding());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.setPaused(true);
        this.audio.suspend();
      } else {
        if (!this.paused) this.audio.resume();
        if (this.menu) void this.syncProgress(); // They may have played on another device meanwhile
      }
    });
    getElement('#left-control').addEventListener('click', () => this.changeLane(-1));
    getElement('#right-control').addEventListener('click', () => this.changeLane(1));
    window.addEventListener('keydown', (event) => {
      if (this.shareCard.isOpen || this.releaseNotes.isOpen) return; // The dialog handles its own keys
      if (['ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') this.changeLane(-1);
      if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') this.changeLane(1);
      if (event.repeat) return;
      if (this.menu === 'select') {
        const key = event.key.toLowerCase();
        if (key === 'arrowup' || key === 'w') this.stepSelection(-1);
        else if (key === 'arrowdown' || key === 's') this.stepSelection(1);
        // Enter confirms the highlighted driver even while a roster strip has focus
        const focused = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('.char-card') : null;
        if (event.key === 'Enter' && focused?.dataset.char === this.selectedCharacterId) {
          event.preventDefault();
          this.confirmDriver();
          return;
        }
      } else if (this.menu === 'map') {
        const key = event.key.toLowerCase();
        if (['arrowup', 'w', 'arrowleft', 'a'].includes(key)) this.chooseMap('night');
        else if (['arrowdown', 's', 'arrowright', 'd'].includes(key)) this.chooseMap('day');
        else if (key === 'escape') this.setMenu('select');
        else if (key === 'enter' && event.target instanceof HTMLElement && event.target.closest('.map-card')) {
          event.preventDefault();
          void this.start();
          return;
        }
      }
      if (this.menu === 'board' && event.key === 'Escape') this.setMenu(this.boardReturn);
      if (this.menu === 'garage' && event.key === 'Escape') {
        this.closeGarage();
        return;
      }
      if ((event.key === 'Escape' || event.key.toLowerCase() === 'p') && !event.defaultPrevented) this.setPaused(!this.paused);
      // A focused button already turns Enter into its own click
      if (event.target instanceof HTMLButtonElement) return;
      if (this.state === 'ending' && (event.key === 'Enter' || event.key === ' ')) {
        this.skipEnding();
        return;
      }
      if (event.key !== 'Enter') return;
      if (this.menu === 'welcome' && !(event.target instanceof HTMLInputElement)) void this.enterGame();
      else if (this.menu === 'select') this.confirmDriver();
      else if (this.menu === 'map') void this.start();
      else if (this.menu === 'over') this.playAgain();
      else if (this.menu === 'room') this.startRoomRace();
    });
    let touchStart: number | null = null;
    this.canvas.addEventListener('touchstart', (event) => { touchStart = event.changedTouches[0].clientX; }, { passive: true });
    this.canvas.addEventListener('touchend', (event) => {
      if (touchStart === null) return;
      const delta = event.changedTouches[0].clientX - touchStart;
      if (Math.abs(delta) > 24) this.changeLane(delta > 0 ? 1 : -1);
      touchStart = null;
    }, { passive: true });
  }

  /** Signed in: the name is a card. Otherwise: the name and PIN fields. */
  updatePlayerCard(): void {
    const { session, isShared } = this.leaderboard;
    getElement('#player-card').hidden = !session;
    getElement('#player-card-name').textContent = session?.name ?? '';
    getElement('#player-fields').hidden = Boolean(session);
    getElement('#pin-field').hidden = !isShared;
    getElement('#pin-hint').hidden = !isShared;
    this.nicknameInputEl.value = this.playerName;
    this.pinInputEl.value = '';
    this.showEnterError(null);
  }

  showEnterError(message: string | null, input?: HTMLInputElement): void {
    this.offlineOffered = false;
    getElement('#enter-label').textContent = 'KARAKTER SEÇ';
    this.nicknameErrorEl.hidden = !message;
    this.nicknameErrorEl.textContent = message ?? '';
    for (const field of [this.nicknameInputEl, this.pinInputEl]) field.toggleAttribute('aria-invalid', field === input);
    input?.focus();
  }

  switchPlayer(): void {
    this.progress.save();
    this.leaderboard.setSession(null);
    this.progress.open(null);
    this.drawWallet();
    this.dressCrew();
    this.playerName = '';
    this.updatePlayerCard();
    this.nicknameInputEl.focus();
    void this.renderLeaderboard();
  }

  /** Signs in when needed, then moves on to the drivers. */
  async enterGame(): Promise<void> {
    if (!await this.ensurePlayer()) return;
    this.setMenu('select');
    void this.selectCharacter(this.selectedCharacterId, { playVoice: true });
  }

  /** Straight from the title screen into a new room. */
  async playWithFriends(): Promise<void> {
    if (!await this.ensurePlayer() || this.menu !== 'welcome') return;
    this.enterRoom(createRoomCode(), true);
    void this.selectCharacter(this.selectedCharacterId, { playVoice: true });
  }

  /** False while the name or PIN still needs attention. */
  async ensurePlayer(): Promise<boolean> {
    if (this.entering) return false;
    if (!this.leaderboard.session) {
      let name = this.nicknameInputEl.value.trim();
      if (!name) { this.showEnterError('Devam etmek için takma adını yaz.', this.nicknameInputEl); return false; }
      if (this.leaderboard.isShared && !this.offlineOffered) {
        const pin = this.pinInputEl.value;
        if (!/^\d{4}$/.test(pin)) { this.showEnterError(ENTER_ERRORS.bad_pin, this.pinInputEl); return false; }
        const owned = await this.signIn(name, pin);
        if (!owned) return false;
        name = owned; // Spelled the way its owner first wrote it
      }
      this.playerName = name;
      try { localStorage.setItem(PLAYER_NAME_STORAGE_KEY, this.playerName); } catch { /* ignore */ }
      this.updatePlayerCard();
      void this.renderLeaderboard();
    }
    return true;
  }

  async signIn(name: string, pin: string): Promise<string | null> {
    const button = getElement<HTMLButtonElement>('#nickname-form [type="submit"]');
    this.entering = true;
    button.disabled = true;
    try {
      const { status, created } = await this.leaderboard.enter(name, pin);
      if (status === 'ok') {
        if (created) this.showToast('İSİM SENİN! PIN\'İNİ UNUTMA');
        this.progress.save();
        this.progress.open(this.leaderboard.session!.name);
        void this.syncProgress();
        return this.leaderboard.session!.name;
      }
      this.showEnterError(ENTER_ERRORS[status], status === 'bad_name' ? this.nicknameInputEl : this.pinInputEl);
    } catch (error) {
      console.warn('Sign-in unavailable:', error);
      this.showEnterError('Skor sunucusuna ulaşılamıyor. Şimdi oynarsan skorun yalnız bu cihazda kalır.');
      this.offlineOffered = true;
      getElement('#enter-label').textContent = 'YİNE DE OYNA';
    } finally {
      this.entering = false;
      button.disabled = false;
    }
    return null;
  }

  openBoard(): void {
    if (!this.menu || this.menu === 'board') return;
    this.boardReturn = this.menu;
    this.setMenu('board');
    this.boardScreen.open(this.playerName);
  }

  setPaused(paused: boolean): void {
    if (paused && this.state === 'playing') this.progress.save();
    if (this.paused === paused || (paused && this.state !== 'playing')) return;
    this.paused = paused;
    this.pauseScreenEl.classList.toggle('hidden', !paused);
    getElement('#game-root').classList.toggle('is-paused', paused);
    this.pauseButtonEl.hidden = paused || this.state !== 'playing';
    this.reportRace(); // The race goes on without a paused player
    if (paused) {
      this.audio.suspend();
      getElement('#resume-button').focus();
    } else {
      this.audio.resume();
    }
  }

  /** On to the map, or straight into the room this player was invited to. */
  confirmDriver(): void {
    if (this.invitedTo) this.enterRoom(this.invitedTo, false);
    else this.showMapSelection();
  }

  updateRoomButtons(): void {
    getElement('#friends-button').hidden = !this.leaderboard.isShared || Boolean(this.invitedTo);
    getElement('#map-button span').textContent = this.invitedTo ? 'YARIŞ ODASINA GİR' : 'HARİTAYA GEÇ';
  }

  enterRoom(code: string, creator: boolean): void {
    this.room?.leave();
    this.room = new RaceRoom(code, this.playerName || 'Sürücü', this.selectedCharacterId, creator, {
      onChange: () => this.roomChanged(),
      onStart: (seed, map) => this.startCountdown(seed, map),
    });
    this.setMenu('room');
    this.drawRoom();
  }

  roomChanged(): void {
    if (this.menu === 'room') this.drawRoom();
    if (this.menu === 'over' && this.race) this.drawRaceResult();
    if (this.room?.status === 'lost' && this.state === 'playing') this.showToast('BAĞLANTI KOPTU!');
  }

  drawRoom(): void {
    this.roomDrawTimer = 0.5;
    if (!this.room) return;
    this.raceScreen.drawRoom(this.room, this.countdownTimer > 0);
    getElement('#room-maps').hidden = !this.room.isHost; // The host's map goes out with the start
  }

  /** Forgets the room and the invitation, so the next run is a solo one. */
  leaveRoom(): void {
    clearTimeout(this.countdownTimer);
    this.countdownTimer = 0;
    this.raceScreen.showCountdown(null);
    this.race = null;
    this.raceGhosts.clear();
    if (this.invitedTo) {
      this.invitedTo = null;
      history.replaceState(null, '', location.pathname);
      this.updateRoomButtons();
    }
    const { room } = this;
    this.room = null;
    room?.leave();
  }

  shareRoom(): Promise<void> | undefined {
    if (!this.room) return;
    return this.shareLink(`${location.origin}${location.pathname}?room=${this.room.code}`, 'ArcDrivers\'ta yarışalım! Odaya gir:');
  }

  startRoomRace(): void {
    const { room } = this;
    if (!room?.isHost || room.isBusy || room.members.length < 2 || this.countdownTimer) return;
    room.start(this.world.map);
  }

  /** Runs on every player's screen at about the same moment. */
  startCountdown(seed: number, map: MapId): void {
    if (!this.room || this.countdownTimer || !this.menu) return;
    if (map !== this.world.map) this.selectMap(map);
    this.raceGhosts.build(this.room.racers.values());
    const startsAt = performance.now() + COUNTDOWN_SECONDS * 1000;
    const tick = (): void => {
      const left = Math.ceil((startsAt - performance.now()) / 1000);
      if (left > 0) {
        this.raceScreen.showCountdown(String(left));
        this.countdownTimer = window.setTimeout(tick, startsAt - performance.now() - (left - 1) * 1000);
        return;
      }
      this.countdownTimer = 0;
      this.raceScreen.showCountdown(null);
      void this.start(seed);
    };
    tick();
    if (this.menu === 'room') this.drawRoom();
  }

  /** Puts the shared road down as the player reaches it. Runs after the frame's movement, so `at` gives the exact place. */
  spawnPlanned(): void {
    if (!this.race) return;
    const travel = this.distance / METERS_PER_UNIT;
    for (const item of this.race.plan.take(travel)) {
      const { lane } = item;
      const since = travel - item.at;
      if (item.type === 'car') {
        this.traffic.spawn({ lane, kind: item.kind, speed: item.speed, z: TRAFFIC_SPAWN_Z + since * item.speed });
      } else if (item.type === 'pickup') {
        // Waits for nobody: with a power still running this one is missed
        if (!this.pickups.length && !this.powerUp && !this.pendingPowerUp) this.addPickup(lane, PICKUP_SPAWN_Z + since * PICKUP_SPEED);
      } else if (item.type === 'soldier') {
        if (this.obstacles.soldiersEnabled) this.obstacles.spawnSoldier(lane, OBSTACLE_SPAWN_Z + since);
      } else if (item.detour !== undefined) {
        this.obstacles.spawnRoadwork(lane, item.detour, OBSTACLE_SPAWN_Z + since);
      } else if (!this.obstacles.giveUpTurn()) {
        this.obstacles.spawn(lane, OBSTACLE_SPAWN_Z + since, item.kind);
      }
    }
  }

  /** Tells the room where this player is. */
  reportRace(): void {
    if (!this.race || !this.room) return;
    this.room.update({
      race: this.race.seed,
      elapsed: this.elapsed,
      lane: this.targetLane,
      score: Math.floor(this.score),
      held: this.paused || Boolean(this.cinematics.active),
      over: this.state !== 'playing',
    });
  }

  updateRace(dt: number): void {
    if (!this.race || !this.room || !this.player) return;
    this.reportRace();
    this.raceGhosts.update(dt, this.player.position.x, this.race.seed, this.room);
    this.raceScreen.drawHud(this.room, this.race.seed);
  }

  drawRaceResult(): void {
    if (!this.race || !this.room) return;
    const results = this.raceScreen.getResults(this.room, this.race.seed);
    this.drawLeaderboard(results, RACE_RESULT_TITLE);
    const place = results.findIndex((entry) => entry.is_me) + 1;
    const waiting = this.room.isBusy;
    getElement('#record-note').textContent = waiting ? `ŞİMDİLİK ${place}. SIRADASIN` : place === 1 ? 'YARIŞI KAZANDIN!' : `${place}. OLDUN`;
  }

  /** From the results: back to the room after a race, straight into the next run otherwise. */
  playAgain(): void {
    if (this.countdownTimer) return;
    if (!this.room) return void this.start();
    this.race = null;
    this.setMenu('room');
    this.drawRoom();
  }

  skipEnding(): void {
    if (this.state === 'ending') this.cinematics.finish();
  }

  returnToMenu(menu: 'select' | 'welcome' = 'select'): void {
    if (this.state === 'playing') this.earnCostume('score', Math.floor(this.score));
    this.costumeFx.start(null);
    this.progress.save(); // A run left from the pause menu keeps what it counted
    void this.syncProgress();
    this.drawWallet();
    this.coins.clear();
    this.audio.stopGameplayAudio();
    this.endPowerUp();
    this.clearPolice();
    this.clearPoliceOfficer();
    this.clearCinematicDriver();
    this.leaveRoom();
    this.state = 'ready';
    this.setPaused(false);
    this.pauseButtonEl.hidden = true;
    this.traffic.clear();
    this.obstacles.clear();
    this.clearPickups();
    this.clearTrails();
    this.bubbles.clear();
    this.cinematics.finish();
    getElement('#hud').classList.add('hidden');
    if (menu === 'welcome') {
      this.updatePlayerCard();
      this.setMenu('welcome');
      void this.renderLeaderboard();
      return;
    }
    this.setMenu('select');
    void this.selectCharacter(this.selectedCharacterId, { playVoice: true });
  }

  /** A solo run, or with a seed the race everyone in the room drives. */
  async start(seed?: number): Promise<void> {
    if (!this.player || this.starting || this.state === 'playing' || this.state === 'ending') return;
    this.starting = true;
    try {
      await this.audio.start();
    } finally {
      this.starting = false;
    }
    if (seed !== undefined && !this.room) return; // Left while the sound was starting
    this.race = seed === undefined ? null : { seed, plan: new RoadPlan(seed, PLAYER_Z) };
    if (!this.race) this.leaveRoom();
    getElement('#time-hunt').hidden = true;
    this.hunt = !this.race && this.mode === 'timed' ? new TimeHunt(getElement('#time-hunt')) : null;
    this.traffic.planned = Boolean(this.race);
    this.obstacles.planned = Boolean(this.race);
    this.raceScreen.hudEl.hidden = !this.race;
    getElement('#restart-button span').textContent = this.race ? 'ODAYA DÖN' : 'TEKRAR DENE';
    this.audio.startGameplayAudio();
    const char = this.persona(this.selectedCharacterId);
    this.costumeFx.start(this.wears(char.id) ? char.id : null);
    this.endPowerUp();
    this.clearPolice();
    this.clearPoliceOfficer();
    this.clearCinematicDriver();
    this.invulnTimer = 0;
    this.shakeAmount = 0;
    this.state = 'playing';
    this.resetScore();
    this.progress.startRun(this.selectedCharacterId);
    // A race has its own road and its own standings
    // The timed mode only has its own record to beat
    this.milestones = this.race ? [] : this.hunt ? milestones(huntBest(), []) : milestones(this.leaderboard.getBest(), this.rivals);
    this.fpsMeter?.reset();
    this.elapsed = 0;
    this.speed = START_SPEED;
    this.lateralSpeed = 0;
    this.powerUpsThisRun = 0;
    this.lane = 1;
    this.targetLane = 1;
    this.complainNext = false;
    this.firstRun = !this.race && this.isFirstDrive();
    this.hinted = false;
    this.traffic.nearMissGap = this.firstRun ? FIRST_RUN.nearMissGap : NEAR_MISS_GAP;
    this.pickupTimer = this.firstRun ? FIRST_RUN.pickupWait : this.rollPickupWait();
    this.traffic.clear();
    this.obstacles.clear();
    this.obstacles.soldiersEnabled = char.id === 'umut';
    this.obstacles.rivals = this.wears('umut');
    this.clearPickups();
    this.coins.clear();
    this.clearTrails();
    this.bubbles.clear();
    this.cinematics.finish();
    this.setMenu(null);

    // Ensure clean hero vehicle (not leftover tank) & matching engine voice
    if (this.isTankForm) this.swapPlayerVehicle(this.createVehicle(char.id), false);
    this.audio.setVehicleType(char.id === 'alper' ? 'bike' : 'car');
    const player = this.player;
    player.visible = true;
    player.position.set(0, 0, PLAYER_Z);
    player.rotation.set(0, Math.PI, 0);
    this.world.camera.position.set(0, 4.9 * this.world.pullback, PLAYER_Z + 10.2 * this.world.pullback);
    this.world.camera.lookAt(0, 0.9, -9);

    getElement('#hud').classList.remove('hidden');
    const driverHud = document.querySelector('#hud-driver');
    if (driverHud) driverHud.textContent = `${char.name} • ${char.vehicleName}`;
    this.updateBest();
    this.showToast(`${char.item.toLocaleUpperCase('tr-TR')} TOPLA!`);
    this.showControlsHint();
    this.sayWhileDriving(char.startLines);
    this.speechTimer = 3.0;
    this.pauseButtonEl.hidden = false;
    if (this.race && this.room) {
      this.room.beginRace({ race: this.race.seed, elapsed: 0, lane: 1, score: 0, held: false, over: false });
      this.updateRace(0);
    }
    if (document.hidden) this.setPaused(true);
  }

  swapPlayerVehicle(newVehicle: THREE.Group, isTank: boolean): void {
    const player = this.player;
    if (!player) return;
    const pos = player.position.clone();
    const rot = player.rotation.clone();
    this.world.scene.remove(player);
    this.player = newVehicle;
    this.player.rotation.order = 'YXZ';
    this.player.position.copy(pos);
    this.player.rotation.copy(rot);
    this.isTankForm = isTank;
    this.world.scene.add(this.player);
    this.bubbles.retarget(player, this.player);
    this.cinematics.setTarget(this.player);
  }

  /** Umut's car buckles, bursts, and pops back out as a tank while the camera is on it. */
  morphIntoTank(progress: number): void {
    const swapAt = 0.42;
    if (!this.isTankForm && this.player) {
      const strain = Math.min(1, progress / swapAt);
      this.player.scale.set(1 + strain * 0.16, 1 - strain * 0.3, 1 + strain * 0.05);
      this.player.rotation.z = Math.sin(progress * 95) * 0.07 * strain;
      if (progress < swapAt) return;

      const flashPos = this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      this.effects.burst({ position: flashPos, count: 24, color: 0xffc64b, speed: 7, size: 0.16, life: 0.55, gravity: 1.5 });
      this.effects.smoke(flashPos, { count: 5, color: 0xd9d2bd, size: 1.7, life: 0.8, velocity: 1.6 });
      this.effects.confetti(flashPos, 22);
      this.audio.tankBlast();
      const bus = this.wears('umut');
      if (!bus) this.audio.setVehicleType('tank'); // The coach keeps an engine's voice
      this.swapPlayerVehicle(bus ? createFanBus() : createTank({ withUmut: true }), true);
    }
    if (!this.player) return;
    // Ease-out-back: overshoots a little, then settles at full size
    const grow = Math.min(1, (progress - swapAt) / (1 - swapAt)) - 1;
    const size = 1 + 2.7 * grow ** 3 + 1.7 * grow ** 2;
    this.player.scale.setScalar(TANK_SCALE * (0.45 + 0.55 * size));
    this.player.userData.turret.rotation.y = grow * 2.4;
  }

  activatePowerUp(char: Character): void {
    const player = this.player;
    if (!player) return;
    this.pendingPowerUp = char;
    this.playerSpeakingUntil = this.totalTime + 2.2;

    // The full hero shot plays once per run; later pickups only wait for the line to finish
    const brief = this.powerUpsThisRun++ > 0;
    this.countProgress('power');
    if (!this.cinematics.start(char, player, {
      brief,
      onTransform: char.id === 'umut' ? (progress) => this.morphIntoTank(progress) : undefined,
    })) {
      this.pendingPowerUp = null;
      this.beginPowerUp(char);
    }
  }

  beginPowerUp(char: Character): void {
    if (!this.player) return;
    this.powerUp = char.id;
    this.powerSeconds = POWER_SECONDS[char.id];
    this.powerUpRemaining = this.powerSeconds;
    this.powerUpFxTimer = 0;

    this.recorderEl.hidden = char.id !== 'alper';
    getElement('#game-root').classList.toggle('recording', char.id === 'alper');
    if (char.id === 'alper') {
      this.audio.wheelie();
      this.setViewers(800 + Math.random() * 700);
      this.updateRecorder();
    } else if (char.id === 'borta') {
      this.audio.smokePuff();
    } else if (char.id === 'burak') {
      this.audio.drift();
    } else if (char.id === 'umut') {
      this.morphIntoTank(1); // Normally already done by the cinematic
    }

    if (this.powerHudEl) {
      this.powerHudEl.style.setProperty('--power-accent', char.stageColor);
      const label = char.id === 'umut' && this.wears('umut') ? 'OTOBÜS MODU — EZ GEÇ!' : POWERUP_LABELS[char.id];
      this.powerNameEl.textContent = `${char.name} • ${label}`;
      this.powerHudEl.classList.remove('hidden');
    }
    this.powerFrameEl.style.setProperty('--power-accent', char.stageColor);
    this.powerFrameEl.classList.remove('expiring');
    this.powerFrameEl.classList.add('active');
    this.costumeFx.power();
    this.powerGrace = POWERUP_GRACE_SECONDS;
    this.graceRing.material.color.set(char.stageColor);
  }

  /** Counts the protection down, but never lets it run out inside a car or an obstacle. */
  updatePowerGrace(dt: number): void {
    const player = this.player;
    if (!player || this.powerGrace <= 0) return;
    this.powerGrace -= dt;
    const { x, z } = player.position;
    if (this.powerGrace <= 0 && (this.traffic.isTouching(x, z) || this.obstacles.isTouching(x, z))) this.powerGrace = 0.05;
    this.graceRing.visible = this.powerGrace > 0;
    this.graceRing.position.set(x, 0.04, z);
    this.graceRing.material.opacity = 0.85 * Math.min(1, this.powerGrace / 0.35);
  }

  setViewers(count: number): void {
    this.viewers = Math.round(count);
    this.viewersEl.textContent = this.viewers.toLocaleString('tr-TR');
  }

  updateRecorder(): void {
    const time = `00:${(this.powerSeconds - this.powerUpRemaining).toFixed(1).padStart(4, '0')}`;
    if (this.recorderTimeEl.textContent !== time) this.recorderTimeEl.textContent = time;
    this.recorderChargeEl.style.transform = `scaleX(${Math.max(0, this.powerUpRemaining / this.powerSeconds)})`;
    this.recorderBatteryEl.classList.toggle('low', this.powerUpRemaining < POWERUP_WARNING);
  }

  /** New viewers pour in: the counter jumps, the frame snaps to focus and hearts float up. */
  cheerLiveStream(): void {
    this.setViewers(this.viewers * (1.5 + Math.random() * 0.4));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.viewersEl.animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
    this.recorderFrameEl.animate([{ transform: 'scale(.95)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    for (let i = 0; i < 4; i++) {
      const heart = document.createElement('span');
      heart.className = 'recorder-heart';
      heart.textContent = '♥';
      heart.style.left = `${i * 38 + Math.random() * 24}px`;
      this.recorderLiveEl.append(heart);
      heart.animate(
        [{ opacity: 1, transform: 'scale(.5)' }, { opacity: 0, transform: `translate(${(Math.random() - 0.5) * 50}px, ${-130 - Math.random() * 110}px) scale(1.2)` }],
        { duration: 800 + Math.random() * 400, easing: 'ease-out', fill: 'forwards' },
      ).onfinish = () => heart.remove();
    }
  }

  endPowerUp(): void {
    this.pendingPowerUp = null;
    this.powerGrace = 0;
    this.graceRing.visible = false;
    this.recorderEl.hidden = true;
    getElement('#game-root').classList.remove('recording');
    this.powerFrameEl.classList.remove('active', 'expiring');
    if (!this.powerUp) {
      this.powerHudEl?.classList.add('hidden');
      return;
    }
    const prev = this.powerUp;
    this.powerUp = null;
    this.powerUpRemaining = 0;
    this.powerHudEl?.classList.add('hidden');

    if (this.player) {
      // Restore upright rotation & rolled-up windows cleanly
      this.player.rotation.x = 0;
      this.player.position.y = 0;
      if (prev === 'borta') {
        const baseY = this.player.userData.sideWinBaseY;
        const wins = this.player.userData.windows;
        if (wins && baseY !== undefined) {
          if (wins[0]) wins[0].position.y = baseY;
          if (wins[2]) wins[2].position.y = baseY;
        }
      } else if (prev === 'umut' && this.isTankForm) {
        const flashPos = this.player.position.clone().add(new THREE.Vector3(0, 1.1, 0));
        this.effects.burst({ position: flashPos, count: 14, color: 0xffe484, speed: 5, size: 0.14, life: 0.45, gravity: 1 });
        this.swapPlayerVehicle(this.createVehicle('umut'), false);
        this.audio.setVehicleType('car');
      }
    }
  }

  changeLane(direction: number): void {
    if (this.state !== 'playing' || this.paused) return;
    const next = THREE.MathUtils.clamp(this.targetLane + direction, 0, 2);
    if (next === this.targetLane) return;
    this.targetLane = next;
    this.audio.laneChange(direction);
  }

  getRoadBlocks(): RoadBlock[] {
    return [
      ...this.traffic.getBlocks(),
      ...this.obstacles.getBlocks(),
      ...this.pickups.map((p) => this.pickupBlock(p.lane, p.mesh.position.z)),
    ];
  }

  pickupBlock(lane: number, z: number): RoadBlock {
    return { lane, z, speed: PICKUP_SPEED, half: PICKUP_HALF_LENGTH, passable: true };
  }

  /** True once per device, for someone with no record yet. */
  isFirstDrive(): boolean {
    if (this.leaderboard.getBest()) return false;
    try {
      // Older tables are left behind by players of earlier seasons
      if (localStorage.getItem(PLAYED_STORAGE_KEY) || localStorage.getItem('arcdrivers.leaderboard.v5')
        || localStorage.getItem('arcdrivers.leaderboard.v4')) return false;
      localStorage.setItem(PLAYED_STORAGE_KEY, '1');
    } catch { /* ignore */ }
    return true;
  }

  /** Ends the first drive's help after a minute, and says once what a near miss is. */
  coachFirstRun(): void {
    if (!this.firstRun) return;
    if (this.elapsed > FIRST_RUN.seconds) {
      this.firstRun = false;
      this.traffic.nearMissGap = NEAR_MISS_GAP;
    } else if (!this.hinted && !this.nearMisses && this.elapsed > FIRST_RUN.hintAt) {
      this.hinted = true;
      this.showToast('SON ANDA KAÇ, PUAN KAP!', 2600);
    }
  }

  rollPickupWait(): number {
    return THREE.MathUtils.randFloat(PICKUP_WAIT.min, PICKUP_WAIT.max);
  }

  /** Returns false when every lane has something in the way of the item. */
  spawnPickup(): boolean {
    const blocks = this.getRoadBlocks();
    const lanes = [0, 1, 2].filter((lane) => isClear(this.pickupBlock(lane, PICKUP_SPAWN_Z), blocks));
    if (!lanes.length) return false;
    this.addPickup(lanes[Math.floor(Math.random() * lanes.length)]);
    return true;
  }

  addPickup(lane: number, z = PICKUP_SPAWN_Z): void {
    // STRICTLY ONLY spawn the currently selected character's signature item!
    const char = this.persona(this.selectedCharacterId);
    const mesh = createPickup(char, { outfit: this.wears(char.id), food: FOODS[Math.floor(Math.random() * FOODS.length)] });
    mesh.position.set(LANE_X[lane], 0, z);
    this.world.scene.add(mesh);
    this.pickups.push({ mesh, char, lane });
  }

  clearPickups(): void {
    for (const p of this.pickups) this.world.scene.remove(p.mesh);
    this.pickups.length = 0;
  }

  clearTrails(): void {
    for (const tr of this.trails) this.world.scene.remove(tr.mesh);
    this.trails.length = 0;
  }

  updatePickups(simDt: number, speed: number): void {
    const player = this.player;
    if (!player) return;
    if (!this.race && !this.pickups.length && !this.powerUp && !this.pendingPowerUp) {
      this.pickupTimer -= simDt;
      if (this.pickupTimer <= 0) this.pickupTimer = this.spawnPickup() ? this.rollPickupWait() : 0.15;
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.mesh.position.z += speed * PICKUP_SPEED * simDt;
      animatePickup(p.mesh, this.totalTime);
      const dz = Math.abs(p.mesh.position.z - player.position.z);
      const dx = Math.abs(p.mesh.position.x - player.position.x);
      if (dz < 2.25 && dx < 1.9) {
        this.audio.pickup();
        this.score += SCORING.pickup;
        this.hunt?.pickup(this.elapsed);
        this.effects.burst({
          position: p.mesh.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
          count: 14,
          color: new THREE.Color(p.char.accent).getHex(),
          speed: 4.5,
          size: 0.11,
          life: 0.5,
          gravity: 1.5,
        });
        this.world.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        this.activatePowerUp(p.char);
        continue;
      }
      if (p.mesh.position.z > 16) {
        this.world.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  pickLine(lines: string[]): string {
    const fresh = lines.filter((line) => line !== this.lastLine && !(this.world.map === 'day' && NIGHT_WORDS.test(line)));
    this.lastLine = fresh[Math.floor(Math.random() * fresh.length)];
    return this.lastLine;
  }

  sayWhileDriving(lines: string[]): void {
    if (!this.player) return;
    const char = this.persona(this.selectedCharacterId);
    const line = this.pickLine(lines);
    this.speechTimer = 0;
    this.bubbles.dismiss(this.player);
    this.bubbles.show(this.player, char.name, line, 3200, {
      role: 'character',
      accent: char.stageColor,
      voice: char.voice,
    });
    this.playerSpeakingUntil = this.totalTime + getLineDuration(line);
  }

  complainSoon(): void {
    this.complainNext = true;
    this.speechTimer = SPEECH_INTERVAL - 1.3;
  }

  resetScore(): void {
    this.score = 0;
    this.shownScore = 0;
    this.distance = 0;
    this.combo = 0;
    this.comboPool = 0;
    this.momentumPool = 0;
    this.momentumPoints = 0;
    this.momentum = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.nearMisses = 0;
    this.comboEl.className = 'combo';
    this.moodStickers.clear();
  }

  /** Picks the mode on the map screen; it is remembered for the next run. */
  chooseMode(mode: GameMode): void {
    this.mode = mode;
    document.querySelectorAll<HTMLElement>('#mode-picker button').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    });
    getElement('#mode-note').textContent = mode === 'timed' ? 'KIL PAYI GEÇ, SÜRE KAZAN • SKOR TABLOSUNA YAZILMAZ' : '';
    try { localStorage.setItem(MODE_STORAGE_KEY, mode); } catch { /* ignore */ }
  }

  /** Each trick raises the multiplier by its steps and adds its points to the pool, which is banked only once the combo ends clean. */
  landTrick(kind: keyof typeof TRICKS): void {
    const { label, points, steps } = TRICKS[kind];
    if (!this.combo) this.moodStickers.clear(); // The last combo's stickers left with it
    this.combo = THREE.MathUtils.clamp(this.combo + steps, 1, MAX_COMBO);
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const heat = (this.combo - 1) / (MAX_COMBO - 1);
    this.comboWindow = THREE.MathUtils.lerp(COMBO_SECONDS, MAX_COMBO_SECONDS, heat) * Math.min(1, COMBO_FULL_TIME_SPEED / this.speed);
    this.comboTimer = this.comboWindow;
    if (kind === 'nearMiss' || kind === 'nearMissLive') this.countProgress('nearMiss');
    if (kind === 'nearMissLive') this.countProgress('live');
    else if (kind === 'scare' || kind === 'smash') this.countProgress(kind);
    else if (kind === 'crush' || kind === 'crushObstacle') this.countProgress('crush');
    this.countProgress('combo', this.combo);
    if (kind === 'scare' || kind === 'smash') this.earnCostume(kind);
    else if (kind === 'crush' || kind === 'crushObstacle') this.earnCostume('crush');
    const gained = points * this.combo;
    this.comboPool += gained;
    // Speed follows the driving, not the pay: Alper's richer near misses must not make Alper faster
    this.momentumPool += (kind === 'nearMissLive' ? TRICKS.nearMiss.points : points) * this.combo;
    this.hunt?.trick(kind, this.combo, this.elapsed);
    this.audio.comboStep(this.combo);
    this.shakeAmount = Math.max(this.shakeAmount, heat * 0.13);
    this.comboTrickEl.classList.toggle('near', kind === 'nearMiss' || kind === 'nearMissLive');
    this.comboTrickEl.textContent = `${label}  +${gained}`;

    this.comboMultEl.textContent = `x${this.combo}`;
    this.comboPoolEl.textContent = `+${this.comboPool.toLocaleString('tr-TR')}`;
    this.comboEl.style.setProperty('--heat', String(heat));
    // The pop restarts with every trick: `again` swaps in twin animations. Forcing a layout to restart it cost a frame.
    const again = this.comboEl.classList.contains('active') && !this.comboEl.classList.contains('again');
    this.comboEl.className = `combo active${again ? ' again' : ''}${this.combo === MAX_COMBO ? ' maxed' : ''}`;
  }

  updateCombo(dt: number): void {
    if (!this.combo) return;
    this.comboTimer -= dt;
    const left = Math.max(0, this.comboTimer / this.comboWindow);
    this.comboFillEl.style.transform = `scaleX(${left})`;
    this.comboEl.classList.toggle('low', left < 0.3);
    if (this.comboTimer > 0) return;
    const bonus = this.moodStickers.cashIn();
    this.score += this.comboPool + bonus;
    this.momentumPoints += this.momentumPool + bonus;
    this.countProgress('bank', this.comboPool + bonus);
    this.audio.comboBank(this.combo);
    this.comboPoolEl.textContent = `+${(this.comboPool + bonus).toLocaleString('tr-TR')}`;
    this.closeCombo('banked');
    if (this.player) this.costumeFx.banked(this.player.position);
    if (bonus) this.comboEl.classList.add('bonus'); // Lingers, so the sticker points can be read
    // Lands together with the flying combo
    this.scoreEl.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 320, delay: bonus ? 1300 : 620, easing: 'ease-out' });
  }

  burnCombo(): void {
    if (!this.combo) return;
    this.comboMultEl.textContent = 'YANDI!';
    this.comboPoolEl.textContent = `−${this.comboPool.toLocaleString('tr-TR')}`;
    this.audio.comboBurn();
    this.closeCombo('burned');
  }

  closeCombo(outcome: 'banked' | 'burned'): void {
    this.combo = 0;
    this.comboPool = 0;
    this.momentumPool = 0;
    this.comboTimer = 0;
    this.comboEl.className = `combo ${outcome}`;
  }

  /** Where a car shows on screen, held inside the window: one just passed may be off its edge. */
  screenPoint(position: THREE.Vector3): { x: number; y: number } {
    const point = new THREE.Vector3(position.x, 0.9, position.z).project(this.world.camera);
    return {
      x: (THREE.MathUtils.clamp(point.x, -0.85, 0.85) * 0.5 + 0.5) * viewport.width,
      y: (-THREE.MathUtils.clamp(point.y, -0.7, 0.85) * 0.5 + 0.5) * viewport.height,
    };
  }

  nearMiss({ position, userData }: THREE.Group): void {
    if (this.invulnTimer > 0 || this.powerGrace > 0 || this.powerUp === 'umut') return; // No risk, no reward
    this.nearMisses++;
    // 1 for a brush, 0 for a full lane's width between them
    const beside = this.player ? Math.abs(position.x - this.player.position.x) : LANE_X[2];
    const closeness = THREE.MathUtils.clamp((LANE_X[2] - beside) / (LANE_X[2] - 1.6), 0, 1);
    if (this.powerUp === 'alper') {
      this.landTrick('nearMissLive');
      this.cheerLiveStream();
    } else {
      this.landTrick('nearMiss');
    }
    const side = Math.sign(position.x - (this.player?.position.x ?? 0)) || 1;
    this.audio.whoosh(closeness, side);
    this.nearMissWind.blow(position, userData.halfLength ?? 2.35, side, (this.combo - 1) / (MAX_COMBO - 1));
    this.costumeFx.passed(this.screenPoint(position));
    const mood = rollMood();
    if (mood) this.moodStickers.add(mood, this.screenPoint(position), side, this.comboPoolEl);
    // Only now and then, so the praise stays special
    if (!this.complainNext && this.speechTimer > 4 && Math.random() < 0.5) this.sayWhileDriving(this.persona(this.selectedCharacterId).nearMissLines);
  }

  showToast(message: string, duration = 1100): void {
    const toast = getElement('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    if (this.toastTimeout !== null) clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => toast.classList.remove('show'), duration);
  }

  /** The finished run as a picture and a link to send to friends. */
  shareScore(): Promise<void> {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 230;
    this.previews.renderCutIn(this.selectedCharacterId, 0, canvas, true);
    return this.shareCard.open({
      face: canvas,
      player: this.playerName || 'Sürücü',
      score: Math.floor(this.score),
      color: getCharacter(this.selectedCharacterId).stageColor,
      url: getElement<HTMLMetaElement>('meta[property="og:url"]').content, // The live game, also from a local copy
      message: this.hunt ? `ArcDrivers Süre Avı'nda ${Math.floor(this.score).toLocaleString('tr-TR')} puan yaptım. Sen de dene!` : undefined,
    });
  }

  /** Phones and tablets open their share sheet, other devices copy the link. */
  async shareLink(url: string, text: string): Promise<void> {
    if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'ArcDrivers', text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return; // The player closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this.showToast('LİNK KOPYALANDI!');
    } catch {
      window.prompt('Linki buradan kopyala:', url);
    }
  }

  showControlsHint(): void {
    this.controlsToastEl.classList.add('visible');
    if (this.controlsToastTimeout !== null) clearTimeout(this.controlsToastTimeout);
    this.controlsToastTimeout = setTimeout(() => {
      this.controlsToastEl.classList.remove('visible');
      this.controlsToastTimeout = null;
    }, 3200);
  }

  startPoliceChase(): void {
    if (!this.player) return;
    this.policeTimer = POLICE_CHASE_DURATION;
    this.policeHudEl.classList.add('active');
    if (!this.policeCar) { // Otherwise the last patrol is still dropping back and turns around
      this.policeCar = createPoliceCar();
      this.policeCar.rotation.order = 'YXZ';
      this.policeCar.rotation.y = Math.PI;
      this.policeCar.position.set(this.player.position.x, 0, 14.2);
      this.world.scene.add(this.policeCar);
    }
    this.audio.setPoliceSiren(true);
    this.policeShoutTimer = 1.6;
    this.bubbles.show(this.policeCar, 'POLİS', 'Sağa çek! Dur!', 3200, {
      role: 'traffic',
      variant: 'reaction',
      voice: 'male',
    });
  }

  /** The police give up: the siren stops and the car drops back out of view. */
  endPoliceChase(): void {
    this.policeTimer = 0;
    this.policeHudEl.classList.remove('active');
    this.audio.setPoliceSiren(false);
    this.showToast('POLİSİ ATLATTIN!');
    this.countProgress('escape');
  }

  clearPolice(): void {
    if (this.policeCar) {
      this.world.scene.remove(this.policeCar);
      this.policeCar = null;
    }
    this.policeTimer = 0;
    this.policeHudEl.classList.remove('active');
    this.audio.setPoliceSiren(false);
  }

  /** The first crash brings the police. Crashing again while they are behind ends the run. */
  takeHit(message: string, at: THREE.Vector3): void {
    if (this.policeTimer > 0) {
      this.end();
      return;
    }
    this.invulnTimer = CRASH_GRACE_SECONDS;
    this.costumeFx.hit(this.screenPoint(at));
    if (this.hunt) { // Time is what a crash costs here
      this.hunt.crash();
      if (this.hunt.remaining <= 0) void this.end();
      else this.showToast('ÇARPTIN!');
      return;
    }
    this.startPoliceChase();
    this.showToast(message);
  }

  clearPoliceOfficer(): void {
    if (!this.policeOfficer) return;
    this.world.scene.remove(this.policeOfficer);
    this.policeOfficer = null;
  }

  clearCinematicDriver(): void {
    if (this.cinematicDriver) {
      this.world.scene.remove(this.cinematicDriver);
      this.cinematicDriver = null;
    }
    if (this.player?.userData.driver) this.player.userData.driver.visible = true;
  }

  isProtected(): boolean {
    return Boolean(this.cinematics.active) || this.invulnTimer > 0 || this.powerGrace > 0;
  }

  handleObstacleHit(pos: THREE.Vector3, label = 'ENGEL!'): void {
    if (this.state !== 'playing' || this.isProtected()) return;

    this.burnCombo();
    this.audio.crash();
    this.shakeAmount = 0.36;
    this.complainSoon();
    this.effects.burst({
      position: pos.clone().add(new THREE.Vector3(0, 0.7, 0)),
      count: 14, color: 0xff8d3a, speed: 5.5, size: 0.13, life: 0.5, gravity: 2.8,
    });

    this.takeHit(`${label} POLİS PEŞİNDE!`, pos);
  }

  handleCrash(hitVehicle: THREE.Group | null): void {
    if (this.state !== 'playing' || this.isProtected()) return;

    this.burnCombo();
    this.audio.crash();
    this.shakeAmount = 0.42;
    this.complainSoon();

    if (hitVehicle) {
      this.effects.burst({
        position: hitVehicle.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
        count: 14, color: 0xff9d43, speed: 5.5, size: 0.13, life: 0.5, gravity: 2.5,
      });
    }

    this.takeHit('ÇARPTIN! POLİS PEŞİNDE!', hitVehicle?.position ?? this.player!.position);
  }

  /** A timed run ends on the clock: no patrol car and no fine. */
  async finishOnTime(): Promise<void> {
    this.clearPolice();
    this.bubbles.clear();
    getElement('#hud').classList.add('hidden');
    getElement('#time-hunt').hidden = true;
    this.pauseButtonEl.hidden = true;
    this.showToast('SÜRE DOLDU!', TIME_UP_MS);
    await new Promise((resolve) => setTimeout(resolve, TIME_UP_MS));
  }

  /** The patrol car pulls in and the officer writes the ticket. */
  async finishWithFine(player: THREE.Group): Promise<void> {
    if (!this.policeCar && this.player) {
      this.policeCar = createPoliceCar();
      this.policeCar.rotation.order = 'YXZ';
      this.policeCar.rotation.y = Math.PI;
      this.policeCar.position.set(this.player.position.x, 0, this.player.position.z + 5.2);
      this.world.scene.add(this.policeCar);
    }
    const officerSide = player.position.x > 1.8 ? -1 : 1;
    this.policeOfficer = createPoliceOfficer();
    this.policeOfficer.position.set(player.position.x + officerSide * 2.7, 0, player.position.z);
    this.policeOfficer.rotation.y = -officerSide * Math.PI / 2;
    this.world.scene.add(this.policeOfficer);
    if (player.userData.driver) player.userData.driver.visible = false;
    this.cinematicDriver = createDriver(this.selectedCharacterId, { pose: 'standing', outfit: this.wears(this.selectedCharacterId) });
    this.cinematicDriver.position.set(
      player.position.x + officerSide * 1.65,
      0,
      player.position.z + 0.8,
    );
    this.cinematicDriver.rotation.y = officerSide * Math.PI / 2;
    this.world.scene.add(this.cinematicDriver);
    this.endSmokeTimer = 0;
    this.bubbles.clear();
    this.policeTimer = 0;
    this.audio.setPoliceSiren(false);
    getElement('#hud').classList.add('hidden');
    this.pauseButtonEl.hidden = true;
    this.skipButtonEl.hidden = false;
    await this.cinematics.startPoliceFine(player, this.policeCar!, this.policeOfficer!, this.cinematicDriver!, this.persona(this.selectedCharacterId));
    this.skipButtonEl.hidden = true;
    this.clearPolice();
    this.clearPoliceOfficer();
    this.clearCinematicDriver();
    player.visible = false;
  }

  async end(): Promise<void> {
    if (this.state !== 'playing' || !this.player) return;
    this.state = 'ending';
    this.endedAt = performance.now();
    this.reportRace();
    this.raceGhosts.clear();
    this.audio.stopGameplayAudio();
    this.endPowerUp(); // May swap the tank back to the car
    const player = this.player;
    this.cinematics.finish();
    this.traffic.clear();
    this.obstacles.clear();
    this.clearPickups();
    this.coins.clear();
    this.clearTrails();
    if (this.player) this.player.visible = true;
    if (this.hunt) await this.finishOnTime();
    else await this.finishWithFine(player);
    this.state = 'over';
    this.audio.gameOver();
    const char = getCharacter(this.selectedCharacterId);
    const result = Math.floor(this.score);
    const best = this.hunt ? huntBest() : this.leaderboard.getBest();
    const entry: ScoreEntry = {
      player: this.playerName || 'Sürücü',
      character: char.name,
      score: result,
      distance: Math.floor(this.distance),
      combo: this.bestCombo,
    };
    // A race has its own road and the timed mode its own rules, so both stay out of the tables
    if (this.hunt) saveHuntBest(result);
    else if (!this.race) this.leaderboard.saveLocal(entry);
    getElement('#final-mode').textContent = this.hunt ? 'SÜRE AVI SKORU' : 'SKOR';
    getElement('#game-over-screen .leaderboard-box').hidden = Boolean(this.hunt);
    getElement('#final-score').textContent = result.toLocaleString('tr-TR');
    getElement('#final-grade').textContent = GRADES.find(([, min]) => result >= min)![0];
    getElement('#final-distance').textContent = `${Math.floor(this.distance).toLocaleString('tr-TR')} M`;
    getElement('#final-combo').textContent = this.bestCombo ? `x${this.bestCombo}` : '—';
    getElement('#final-near').textContent = String(this.nearMisses);
    this.bestBeforeRun = best;
    const opened = this.earnCostume('score', result);
    this.progress.save();
    this.drawEarnings();
    if (opened) getElement('#earned').textContent += ` • SKİN AÇILDI: ${COSTUMES[this.selectedCharacterId].name}`;
    this.drawResultNote(result);
    this.setMenu('over');
    this.updateBest();
    void this.syncProgress();
    if (this.race) this.drawRaceResult();
    else this.renderLeaderboard(this.hunt ? undefined : entry);
  }

  drawResultNote(score: number): void {
    getElement('#record-note').textContent = resultNote(score, this.bestBeforeRun, this.hunt ? [] : this.rivals);
  }

  /** Celebrates the record or a rival the moment the banked score goes past it. */
  checkMilestones(): void {
    let passed: Milestone | undefined;
    while (this.milestones.length && this.score > this.milestones[0].score) {
      const next = this.milestones.shift()!;
      // Passing several at once: the record says the most, otherwise the highest rival
      if (passed?.message !== 'YENİ REKOR!') passed = next;
    }
    if (passed) this.showToast(passed.message, MILESTONE_TOAST_MS);
  }

  updateBest(): void {
    getElement('#best-score').textContent = formatScore(this.hunt ? huntBest() : this.leaderboard.getBest());
  }

  /** Shares the finished run and any that are still waiting first, so the table that comes back includes them. */
  async renderLeaderboard(finished?: ScoreEntry): Promise<void> {
    const query = { limit: LEADERBOARD_ROWS };
    const drawLocal = (title: string) => this.drawLeaderboard(this.leaderboard.getLocalTable(query, this.playerName), title);
    const request = ++this.leaderboardRequest;
    if (!this.leaderboard.isShared) return drawLocal('SKOR TABLOSU');

    this.drawLeaderboard([], 'SKOR TABLOSU', 'Yükleniyor…');
    try {
      let saved = true;
      if (finished) saved = await this.leaderboard.submitShared(finished);
      else {
        const signedIn = Boolean(this.leaderboard.session);
        await this.leaderboard.sendPending().catch((error) => console.warn('Waiting runs not sent yet:', error));
        if (signedIn && !this.leaderboard.session && this.menu === 'welcome') this.updatePlayerCard();
      }
      // More rows than are shown, to know who is ahead of the player
      const table = await this.leaderboard.getShared({ limit: RIVAL_ROWS });
      if (request !== this.leaderboardRequest) return;
      const own = this.leaderboard.session?.name;
      this.rivals = table.filter((row) => !row.is_me && row.player !== own).map((row) => ({ name: row.player, score: row.score }));
      if (finished && this.state === 'over') this.drawResultNote(finished.score);
      const shared = table.filter((row) => row.rank <= query.limit || row.is_me);
      this.drawLeaderboard(shared, saved ? 'SKOR TABLOSU' : 'GİRİŞ YAPMADIN • SKORUN BU CİHAZDA KALDI');
    } catch (error) {
      console.warn('Shared leaderboard unavailable, showing this device:', error);
      if (request === this.leaderboardRequest) drawLocal(this.leaderboard.nextPending()
        ? 'BAĞLANTI YOK • SONRA GÖNDERİLECEK'
        : 'BAĞLANTI YOK • BU CİHAZIN SKORLARI');
    }
  }

  drawLeaderboard(scores: RankedEntry[], title: string, emptyText = 'Henüz kayıt yok — ilk rekoru sen kır!'): void {
    if (this.race && title !== RACE_RESULT_TITLE) return; // A late answer must not replace the race result
    document.querySelectorAll('.leaderboard-box .eyebrow').forEach((el) => { el.textContent = title; });
    this.renderLeaderboardList(document.querySelector('#leaderboard-list'), scores, emptyText);
    this.renderLeaderboardList(document.querySelector('#welcome-leaderboard-list'), scores, emptyText);
  }

  renderLeaderboardList(list: HTMLElement | null, scores: RankedEntry[], emptyText: string): void {
    if (!list) return;
    list.replaceChildren();
    if (!scores.length) {
      const empty = document.createElement('li');
      empty.className = 'lb-empty';
      empty.textContent = emptyText;
      list.append(empty);
      return;
    }
    for (const entry of scores) {
      const row = document.createElement('li');
      if (entry.is_me) row.className = 'lb-me';
      const rank = document.createElement('span');
      rank.className = 'lb-rank';
      rank.textContent = String(entry.rank).padStart(2, '0');
      const player = document.createElement('span');
      player.className = 'lb-name';
      player.textContent = entry.player;
      const score = document.createElement('strong');
      score.textContent = Number(entry.score).toLocaleString('tr-TR');
      row.append(rank, player, score);
      list.append(row);
    }
  }

  animate(timestamp: number): void {
    requestAnimationFrame(this.animate);
    if (this.paused) {
      this.fpsMeter?.pause();
      this.world.render();
      return;
    }
    const gap = this.lastFrame ? timestamp - this.lastFrame : 0;
    const rawDt = Math.min(gap / 1000, 0.05);
    // Speech runs on wall-clock time, so carry it across pauses and hidden tabs
    if (gap > 250) this.bubbles.delay(gap);
    this.lastFrame = timestamp;
    // Cinematics draw a second picture on top, which says nothing about how the drive itself runs
    if (this.state === 'playing' && !this.cinematics.active && gap <= 250) this.world.adaptResolution(gap);
    if (this.state === 'playing') this.fpsMeter?.addFrame(gap, this.world.getPixelRatio());
    this.frameDt = rawDt;
    this.totalTime += rawDt;
    this.effects.update(rawDt);
    this.nearMissWind.update(rawDt, this.world.camera);

    if (this.state === 'playing' && this.player) {
      // Near-freeze bullet-time slow-motion during cinematics so player never crashes or loses track!
      const simDt = rawDt * (this.cinematics.active ? 0.04 : 1);
      this.elapsed += simDt;
      if (this.hunt?.tick(simDt)) {
        void this.end();
        return this.renderFrame(timestamp);
      }

      // Post-hit invulnerability blink & camera shake decay
      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - rawDt);
        this.player.visible = Math.floor(this.invulnTimer * 16) % 2 === 0 || this.invulnTimer <= 0;
      } else if (!this.player.visible) {
        this.player.visible = true;
      }
      if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - rawDt * 1.4);

      // Power-up countdown pauses during the freeze-frame cinematic and the grace after it so players get the FULL playable duration!
      if (this.powerUp && !this.cinematics.active && this.powerGrace <= 0) {
        this.powerUpRemaining -= rawDt;
        this.powerFrameEl.classList.toggle('expiring', this.powerUpRemaining < POWERUP_WARNING);
        if (this.powerFillEl) {
          this.powerFillEl.style.transform = `scaleX(${Math.max(0, this.powerUpRemaining / this.powerSeconds)})`;
        }
        if (this.powerUp === 'alper') this.updateRecorder();
        if (this.powerUpRemaining <= 0) this.endPowerUp();
      } else if (this.powerUp && this.powerFillEl) {
        this.powerFillEl.style.transform = 'scaleX(1)';
      }

      const momentum = this.race || this.hunt ? 0 : momentumAt(this.momentumPoints);
      this.momentum += (momentum - this.momentum) * -Math.expm1(-simDt / 2.5); // A bank is felt as a push, not a jolt
      const speed = speedAt(this.elapsed) + this.momentum;
      this.speed = speed;
      const meters = simDt * speed * METERS_PER_UNIT;
      this.distance += meters;
      this.score += meters * SCORING.perMeter * (this.powerUp ? POWER_METER[this.powerUp] : 1);
      this.countProgress('distance', meters);
      this.updateCombo(simDt);
      this.checkMilestones();
      this.coachFirstRun();
      this.updateCoins(simDt, speed);
      this.drawMissionHud();
      this.lane = this.targetLane;

      const targetX = LANE_X[this.targetLane];
      const previousX = this.player.position.x;
      this.player.position.x += (targetX - this.player.position.x) * (1 - Math.exp(-simDt * 10.8));
      // Smoothed units per second, so the lean looks the same at any frame rate
      if (simDt > 0) {
        const lateral = (this.player.position.x - previousX) / simDt;
        this.lateralSpeed += (lateral - this.lateralSpeed) * (1 - Math.exp(-simDt * 14));
      }
      const steer = THREE.MathUtils.clamp(this.lateralSpeed * 0.06, -1, 1);
      const settle = Math.exp(-rawDt * 6.3);

      let driverMode = 'drive';
      let yawExtra = 0;
      let rollExtra = 0;

      // Per-character live power-up animations & FX on the PLAYER's own vehicle!
      if (this.powerUp === 'alper') {
        driverMode = 'wheelie';
        // Pop a true wheelie (local +Z is bike front; negative rotation.x lifts front wheel UP!)
        this.player.rotation.x += (-0.46 - this.player.rotation.x) * Math.min(1, rawDt * 8);
        this.player.position.y = 0.24 + Math.max(0, Math.sin(this.totalTime * 7)) * 0.06;
        this.powerUpFxTimer -= rawDt;
        if (this.powerUpFxTimer <= 0) {
          this.powerUpFxTimer = 0.08;
          this.effects.burst({
            position: new THREE.Vector3(this.player.position.x, 0.28, this.player.position.z + 1.15),
            count: 3, color: 0xff9d3d, speed: 3.4, size: 0.09, life: 0.35, gravity: 2.2,
          });
        }
      } else if (this.powerUp === 'borta') {
        driverMode = 'smoke';
        this.player.rotation.x *= settle;
        this.player.position.y = 0;
        // Roll down front side windows smoothly
        const baseY = this.player.userData.sideWinBaseY;
        const wins = this.player.userData.windows;
        if (wins && baseY !== undefined) {
          const drop = Math.min(0.42, (this.powerSeconds - this.powerUpRemaining) * 0.9);
          if (wins[0]) wins[0].position.y = baseY - drop;
          if (wins[2]) wins[2].position.y = baseY - drop;
        }
        this.powerUpFxTimer -= rawDt;
        if (this.powerUpFxTimer <= 0) {
          this.powerUpFxTimer = 0.11;
          for (const side of [-1, 1]) {
            this.effects.smoke(
              new THREE.Vector3(this.player.position.x + side * 0.92, 1.25, this.player.position.z),
              { count: 2, color: 0xf4f7fa, size: 1.35, life: 1.3, velocity: 1.25 },
            );
          }
        }
      } else if (this.powerUp === 'burak') {
        driverMode = 'drift';
        this.player.rotation.x *= settle;
        this.player.position.y = 0;
        const driftWave = Math.sin(this.totalTime * 5.2);
        yawExtra = driftWave * 0.34;
        rollExtra = driftWave * 0.06;
        this.powerUpFxTimer -= rawDt;
        if (this.powerUpFxTimer <= 0) {
          this.powerUpFxTimer = 0.11;
          for (const side of [-1, 1]) {
            this.effects.smoke(
              new THREE.Vector3(this.player.position.x + side * 0.78, 0.25, this.player.position.z + 1.2),
              { count: 1, color: 0xd0d8de, size: 1.25, life: 1.2, velocity: 0.85 },
            );
          }
        }
        this.trailTimer -= rawDt;
        if (this.trailTimer <= 0) {
          this.trailTimer = 0.075;
          for (const side of [-1, 1]) {
            const mark = new THREE.Mesh(TRAIL_GEOM, TRAIL_MAT);
            mark.position.set(this.player.position.x + side * 0.74, 0.025, this.player.position.z + 1.25);
            this.world.scene.add(mark);
            this.trails.push({ mesh: mark, life: 1.8 });
          }
        }
      } else if (this.powerUp === 'umut') {
        driverMode = 'tank';
        this.player.rotation.x *= settle;
        this.player.position.y = 0;
        if (this.player.userData.turret) {
          this.player.userData.turret.rotation.y = Math.sin(this.totalTime * 3.0) * 0.18;
        }
      } else {
        if (this.isTankForm) driverMode = 'tank';
        this.player.rotation.x *= settle;
        this.player.position.y *= settle;
      }

      this.player.rotation.z = THREE.MathUtils.clamp(-this.lateralSpeed * 0.016, -0.28, 0.28) + rollExtra;
      this.player.rotation.y = Math.PI - THREE.MathUtils.clamp(this.lateralSpeed * 0.006, -0.2, 0.2) + yawExtra;

      // A bought trail: streaks behind the rear wheels
      const worn = this.progress.equipped(this.selectedCharacterId, 'trail');
      if (worn && !this.isTankForm) {
        this.lookTrailTimer -= rawDt;
        if (this.lookTrailTimer <= 0) {
          this.lookTrailTimer = 0.03;
          const material = trailMaterial(worn.body);
          const spread = this.selectedCharacterId === 'alper' ? [0] : [-0.74, 0.74];
          for (const side of spread) {
            const mark = new THREE.Mesh(TRAIL_GEOM, material);
            mark.position.set(this.player.position.x + side, 0.04, this.player.position.z + 1.4);
            mark.scale.set(1.6, 1, 2.4); // Long enough to read as one streak at speed
            this.world.scene.add(mark);
            this.trails.push({ mesh: mark, life: 0.45 });
          }
        }
      }

      // Scroll drift tire marks backward & expire them
      for (let i = this.trails.length - 1; i >= 0; i--) {
        const tr = this.trails[i];
        tr.mesh.position.z += speed * simDt;
        tr.life -= rawDt;
        if (tr.life <= 0 || tr.mesh.position.z > 20) {
          this.world.scene.remove(tr.mesh);
          this.trails.splice(i, 1);
        }
      }

      // Spin wheels
      this.player.userData.frontWheel && (this.player.userData.frontWheel.rotation.x += simDt * 12);
      this.player.userData.rearWheel && (this.player.userData.rearWheel.rotation.x += simDt * 12);
      this.player.userData.wheels?.forEach((w: THREE.Group) => { w.rotation.x += simDt * 12; });
      if (this.player.userData.steeringWheel) this.player.userData.steeringWheel.rotation.z = steer * -0.55;

      animateDriver(this.player.userData.driver, this.totalTime, {
        mode: driverMode,
        steer: -steer,
        speaking: this.totalTime < this.playerSpeakingUntil,
        wind: this.powerUp === 'borta' ? 1.15 : 0.65,
      });

      // Runs on game time, so a power-up cinematic does not shake the police off
      if (this.policeTimer > 0) {
        this.policeTimer -= simDt;
        this.policeFillEl.style.transform = `scaleX(${Math.max(0, this.policeTimer / POLICE_CHASE_DURATION)})`;
        if (this.policeTimer <= 0) this.endPoliceChase();
      }
      if (this.policeCar) {
        if (this.policeTimer <= 0) {
          this.policeCar.position.z += simDt * 6;
          if (this.policeCar.position.z > 15) this.clearPolice();
        } else {
          this.policeCar.position.x += (this.player.position.x + Math.sin(this.totalTime * 3.1) * 0.65 - this.policeCar.position.x) * Math.min(1, rawDt * 4.5);
          this.policeCar.position.z += (7.15 - this.policeCar.position.z) * Math.min(1, rawDt * 2.5);
          this.policeCar.rotation.z = THREE.MathUtils.clamp((this.policeCar.position.x - this.player.position.x) * -0.1, -0.16, 0.16);
          this.policeCar.userData.wheels?.forEach((w: THREE.Group) => { w.rotation.x += simDt * 13; });

          this.policeFlashTimer += rawDt;
          if (this.policeFlashTimer > 0.16) {
            this.policeFlashTimer = 0;
            this.policeFlashState = !this.policeFlashState;
            this.policeCar.userData.redMat.color.setHex(this.policeFlashState ? 0xff1e38 : 0x451218);
            this.policeCar.userData.blueMat.color.setHex(this.policeFlashState ? 0x102848 : 0x2490ff);
          }

          this.policeShoutTimer -= rawDt;
          if (this.policeShoutTimer <= 0 && !this.cinematics.active) {
            this.policeShoutTimer = 6.5;
            const policeLines = ['Sağa çek! Dur!', 'Kaçamazsın!', 'Plakan alındı!'];
            const pl = policeLines[Math.floor(Math.random() * policeLines.length)];
            this.bubbles.show(this.policeCar, 'POLİS', pl, 3200, {
              role: 'traffic',
              variant: 'reaction',
              voice: 'male',
            });
          }
        }
      }

      if (this.cinematics.active) {
        this.cinematics.update(rawDt);
        if (!this.cinematics.active && this.pendingPowerUp) {
          const char = this.pendingPowerUp;
          this.pendingPowerUp = null;
          this.beginPowerUp(char);
        }
      } else {
        const sx = this.cameraShake && this.shakeAmount ? (Math.random() - 0.5) * this.shakeAmount : 0;
        const sy = this.cameraShake && this.shakeAmount ? (Math.random() - 0.5) * this.shakeAmount : 0;
        this.world.camera.position.x += (this.player.position.x * 0.16 - this.world.camera.position.x) * Math.min(1, rawDt * 2.6);
        this.world.camera.position.y += (4.9 * this.world.pullback - this.world.camera.position.y) * Math.min(1, rawDt * 2.4);
        this.world.camera.position.z += (PLAYER_Z + 10.2 * this.world.pullback - this.world.camera.position.z) * Math.min(1, rawDt * 2.4);
        this.world.camera.position.x += sx;
        this.world.camera.position.y += sy;
        this.world.camera.lookAt(this.player.position.x * 0.08, 0.9, -9);
        this.world.camera.rotation.z += (this.player.rotation.z * 0.12 - this.world.camera.rotation.z) * Math.min(1, rawDt * 3.2);
        // Clamp visual FOV ratio smoothly even as speed increases endlessly
        const speedRatio = THREE.MathUtils.clamp((speed - START_SPEED) / 30, 0, 1);
        const targetFov = 57 + speedRatio * 7;
        if (Math.abs(this.world.camera.fov - targetFov) > 0.1) {
          this.world.camera.fov += (targetFov - this.world.camera.fov) * Math.min(1, rawDt * 4);
          this.world.camera.updateProjectionMatrix();
        }
      }

      this.world.update(simDt, speed);
      this.updatePowerGrace(rawDt);
      const isInvuln = this.isProtected();
      this.traffic.update(
        simDt,
        speed,
        this.player.position.x,
        this.player.position.z,
        this.distance,
        this.powerUp,
        isInvuln,
      );
      // The last hit ends the run mid-frame; leave the cleared road alone
      if (this.runEnded()) return this.renderFrame(timestamp);
      this.obstacles.update(
        simDt,
        speed,
        this.player.position.x,
        this.player.position.z,
        this.distance,
        this.powerUp,
        isInvuln,
      );
      if (this.runEnded()) return this.renderFrame(timestamp);
      this.updatePickups(simDt, speed);
      this.costumeFx.update(simDt, this.player.position, speed);
      this.spawnPlanned();
      this.updateRace(rawDt);
      this.audio.update(speed * KMH_PER_SPEED, rawDt);

      this.speechTimer += rawDt;
      if (this.speechTimer > SPEECH_INTERVAL && !this.cinematics.active && (!this.powerUp || this.complainNext)) {
        this.speechTimer = 0;
        const char = this.persona(this.selectedCharacterId);
        this.sayWhileDriving(this.complainNext ? char.hitLines : char.ambientLines);
        this.complainNext = false;
      }

      this.shownScore += (this.score - this.shownScore) * (1 - Math.exp(-rawDt * 7));
      if (this.score - this.shownScore < 1) this.shownScore = this.score;
      const scoreText = this.compact ? String(Math.floor(this.shownScore)) : formatScore(this.shownScore);
      // The count runs up fast enough to read as moving at 30 writes a second, at half the layout work of every frame
      if (scoreText !== this.lastScoreText && this.totalTime - this.scoreWrittenAt >= SCORE_WRITE_SECONDS) {
        this.scoreWrittenAt = this.totalTime;
        this.lastScoreText = scoreText;
        this.scoreEl.textContent = scoreText;
      }
      const speedText = String(Math.round(speed * KMH_PER_SPEED));
      if (speedText !== this.lastSpeedText) {
        this.lastSpeedText = speedText;
        this.speedEl.textContent = speedText;
      }
      const gaugeStep = Math.min(GAUGE_STEPS, Math.round(speed * KMH_PER_SPEED / GAUGE_FULL_KMH * GAUGE_STEPS));
      if (gaugeStep !== this.lastGaugeStep) {
        this.lastGaugeStep = gaugeStep;
        this.speedGaugeEl.style.clipPath = `inset(0 ${(100 - gaugeStep / GAUGE_STEPS * 100).toFixed(2)}% 0 0)`;
      }
    } else if (this.menu) {
      this.updateMenu(rawDt);
    }

    if (this.state === 'ending' && this.cinematics.active && this.player) {
      this.cinematics.update(rawDt);
      this.endSmokeTimer -= rawDt;
      if (this.endSmokeTimer <= 0) {
        this.endSmokeTimer = 0.3;
        const smokePosition = this.player.position.clone().add(new THREE.Vector3(0, 1.1, -0.4));
        this.effects.smoke(smokePosition, { count: 2, color: 0x727b84, size: 1.15, life: 1.4, velocity: 0.45 });
      }
    }
    this.renderFrame(timestamp);
  }

  updateMenu(dt: number): void {
    const speaking = this.totalTime < this.playerSpeakingUntil;
    if (this.player) this.player.visible = false;
    this.roomDrawTimer -= dt;
    if (this.roomDrawTimer <= 0 && this.room) { // Racers who go quiet send no message about it
      this.roomDrawTimer = 0.5;
      this.roomChanged();
    }
    this.menuTalkTimer -= dt;
    if (this.menuTalkTimer <= 0 && this.menu !== 'garage') this.talkInMenu();

    if (this.menu === 'welcome') {
      const speaker = ((this.menuLineIndex - 1) * 3) % CHARACTERS.length;
      this.crew.children.forEach((driver, i) => animateDriver(driver as THREE.Group, this.totalTime + i * 0.7, {
        mode: 'showcase',
        speaking: speaking && i === speaker,
        wind: CHARACTERS[i].id === 'borta' ? 0.65 : 0.25,
      }));
    } else {
      this.showroomGroup.rotation.y = -0.12 + Math.sin(this.totalTime * 0.6) * 0.1;
      animateDriver(this.showroomDriver, this.totalTime, {
        mode: this.menu === 'over' ? 'sad' : 'showcase',
        speaking,
        wind: this.selectedCharacterId === 'borta' ? 0.65 : 0.25,
      });
      this.previews.render(this.totalTime, speaking ? this.selectedCharacterId : null);
    }
    this.frameMenu();
  }

  /** Low, slightly tilted hero shot that keeps the character in the free right-hand part of the screen. */
  frameMenu(): void {
    const camera = this.world.camera;
    let distance = 5.9;
    // Phone layouts leave a gap for the drivers: step back until they fit it and slide the picture onto it
    const space = this.compact ? this.menuScreens[this.menu!].querySelector('.stage-space')?.getBoundingClientRect() : undefined;
    const lens = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    if (space?.height) {
      const { innerWidth: width, innerHeight: height } = window;
      distance = Math.max(distance, (2.3 * height / space.height) / (2 * lens));
      const seen = 2 * lens * distance; // World units from the top of the window to the bottom
      const x = (space.left + space.width / 2) / width - 0.5;
      const y = (space.top + space.height / 2) / height - 0.5 + 0.35 / seen; // The drivers' middle sits above the look-at point
      camera.setViewOffset(camera.aspect, 1, -x * camera.aspect, -y, camera.aspect, 1);
    } else {
      camera.clearViewOffset();
    }
    const halfWidth = lens * camera.aspect * distance;
    const shift = !space?.height && window.innerWidth > 820 ? halfWidth * (this.menu === 'garage' ? 0.52 : 0.3) : 0; // The shop's panel is wider than the roster
    const x = this.showroomGroup.position.x + 0.45 - shift + Math.sin(this.totalTime * 0.5) * 0.06;
    camera.position.set(x, 1.2, this.showroomGroup.position.z + 1 + distance);
    camera.lookAt(x, 0.55, this.showroomGroup.position.z + 1);
    camera.rotateZ(0.05);
  }

  /** A crash can end the run in the middle of an update. */
  runEnded(): boolean {
    return this.state !== 'playing';
  }

  renderFrame(timestamp: number): void {
    this.updateCutIn(this.frameDt);
    this.bubbles.update(timestamp);
    this.world.render();
  }
}
