(function () {
  'use strict';

  window.startSpaceGame = function () {
    var THREE = window.THREE;
    var mount = document.getElementById('game');
    var missionTitle = document.querySelector('.mission h1');
    var missionNote = document.querySelector('.mission-note');
    var eyebrow = document.querySelector('.eyebrow');
    var objectiveText = document.getElementById('objectiveText');
    var distanceText = document.getElementById('distanceText');
    var progressText = document.getElementById('progressText');
    var chargeText = document.getElementById('chargeText');
    var chargeBar = document.getElementById('chargeBar');
    var batteryCount = document.querySelector('.battery-count');
    var touchLaunch = document.getElementById('touchLaunch');
    var toast = document.getElementById('toast');
    var winPanel = document.getElementById('win');
    var winText = document.getElementById('winText');
    var upgradePanel = document.getElementById('upgradePanel');
    var upgradeToggle = document.getElementById('upgradeToggle');
    var creditsText = document.getElementById('creditsText');
    var creditsPill = document.getElementById('creditsPill');
    var viewToggle = document.getElementById('viewToggle');
    var upgradeButtons = Array.prototype.slice.call(document.querySelectorAll('.upgrade-buy'));
    var keys = new Set();
    var toastTimer = 0;
    var viewMode = 'third';
    var firstPersonLook = 0;
    var firstPersonFacing = 1;
    // Управление ракетой в космосе
    var rocketHeading = Math.PI;
    var rocketSpeed = 0;
    var rocketMaxSpeed = 14;
    var rocketBoosting = false;
    var rocketAltitude = 0;
    var diveButtonHeld = false;
    var diveLockWarned = false;
    var visitedPlanets = [];
    var gameCompleted = false;
    var secretFound = false;
    var secretCityGroup = null;
    var secretPortalRing = null;
    var secretTimer = 0;
    var adminUnlocked = false;
    var adminInfFuel = false;
    var adminSuperSpeed = false;
    var landingCooldown = 0;
    var lowFuelWarned = false;
    var emptyFuelWarned = false;

    // --- Космические опасности и бонусы ---
    var spaceHazards = [];
    var spacePickups = [];
    var hazardHitCooldown = 0;
    var hazardHits = 0;
    var pickupCount = 0;
    var scoreBonus = 0;

    // --- Звуковой движок (Web Audio API, без внешних файлов) ---
    var audioCtx = null;
    var soundEnabled = true;
    var engineOsc = null;
    var engineGain = null;
    var engineFilter = null;
    var stepTimer = 0;

    function ensureAudio() {
      if (!soundEnabled) return null;
      if (!audioCtx) {
        var AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        try {
          audioCtx = new AudioCtor();
        } catch (err) {
          return null;
        }
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
      return audioCtx;
    }

    function playTone(freqStart, freqEnd, duration, type, volume, delay) {
      var ctx = ensureAudio();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(volume || 0.08, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    function playClick() { playTone(560, 740, 0.07, 'sine', 0.05); }
    function playViewToggle() { playTone(440, 620, 0.09, 'triangle', 0.045); }
    function playJump() { playTone(210, 440, 0.14, 'sine', 0.075); }
    function playStep() { playTone(120, 82, 0.05, 'triangle', 0.032); }
    function playTakeoff() {
      playTone(130, 380, 0.35, 'sawtooth', 0.03);
      playTone(260, 560, 0.35, 'sine', 0.04, 0.04);
    }
    function playDeliver() {
      playTone(523.25, 523.25, 0.14, 'triangle', 0.08, 0);
      playTone(659.25, 659.25, 0.14, 'triangle', 0.08, 0.1);
      playTone(783.99, 783.99, 0.28, 'sine', 0.09, 0.2);
    }
    function playWin() {
      playTone(523.25, 523.25, 0.16, 'triangle', 0.08, 0);
      playTone(659.25, 659.25, 0.16, 'triangle', 0.08, 0.11);
      playTone(783.99, 783.99, 0.16, 'triangle', 0.08, 0.22);
      playTone(1046.5, 1046.5, 0.45, 'sine', 0.095, 0.34);
    }

    function updateEngineSound(speedRatio, boosting, active) {
      if (!soundEnabled || !audioCtx || audioCtx.state !== 'running') {
        if (engineGain && audioCtx) {
          engineGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.06);
        }
        return;
      }
      if (!engineOsc) {
        try {
          engineOsc = audioCtx.createOscillator();
          engineFilter = audioCtx.createBiquadFilter();
          engineGain = audioCtx.createGain();
          engineOsc.type = 'sawtooth';
          engineOsc.frequency.value = 55;
          engineFilter.type = 'lowpass';
          engineFilter.frequency.value = 180;
          engineGain.gain.value = 0.0001;
          engineOsc.connect(engineFilter);
          engineFilter.connect(engineGain);
          engineGain.connect(audioCtx.destination);
          engineOsc.start();
        } catch (err) {
          return;
        }
      }
      var targetVol = active ? Math.min(0.06, 0.008 + speedRatio * (boosting ? 0.048 : 0.032)) : 0.0001;
      var targetFreq = 48 + speedRatio * (boosting ? 62 : 34);
      var targetCutoff = 140 + speedRatio * (boosting ? 420 : 210);
      engineGain.gain.setTargetAtTime(targetVol, audioCtx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.08);
      engineFilter.frequency.setTargetAtTime(targetCutoff, audioCtx.currentTime, 0.08);
    }
    window.addEventListener('pointerdown', ensureAudio, { once: true });

    var saveKey = 'courierMiniPlanetProgressV1';
    var upgradePrices = {
      engine: [35, 55, 80],
      boots: [30, 50, 75],
      tank: [30, 50, 75]
    };
    var upgradeNames = { engine: 'Космодвигатель', boots: 'Лунные ботинки', tank: 'Топливный бак' };
    var upgrades = { engine: 0, boots: 0, tank: 0 };
    var shipSkins = [
      { id: 'classic', name: 'Классика', price: 0, body: 0xe7f2f5, accent: 0xffa64d, flame: 0x65e3ff },
      { id: 'neon', name: 'Неон', price: 40, body: 0x162b44, accent: 0x5ef2d6, flame: 0x00ffd5 },
      { id: 'gold', name: 'Золото', price: 65, body: 0xffd166, accent: 0xd98a2b, flame: 0xffe066 },
      { id: 'amethyst', name: 'Аметист', price: 90, body: 0x4b2e73, accent: 0xd291ff, flame: 0xc06bff },
      { id: 'ruby', name: 'Рубин', price: 120, body: 0x1e222b, accent: 0xff5e57, flame: 0xff7043 }
    ];
    var ownedSkins = ['classic'];
    var activeSkinId = 'classic';
    var credits = 0;
    var runCredits = 0;
    var cityVariationSteps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    loadProgress();

    document.title = 'Курьер между планетами';
    missionTitle.textContent = 'Курьер между планетами';
    missionNote.textContent = '13 планет и 13 доставок: лети к дальним мирам по радару (Q/E — цель).';
    eyebrow.textContent = 'Орбитальная почта • маршрут 1';
    document.querySelector('.charge-head span:first-child').textContent = 'ЗАПАС ТОПЛИВА';
    batteryCount.innerHTML = '🪐 Планета: <span id="batteryText"></span>';
    var planetText = document.getElementById('batteryText');
    winText.textContent = 'Доставляй посылки, копи кредиты и прокачивай корабль.';

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    var cityCanvas = document.createElement('canvas');
    cityCanvas.style.position = 'absolute';
    cityCanvas.style.inset = '0';
    cityCanvas.style.width = '100%';
    cityCanvas.style.height = '100%';
    cityCanvas.style.display = 'none';
    cityCanvas.style.pointerEvents = 'none';
    mount.appendChild(cityCanvas);
    var cityContext = cityCanvas.getContext('2d');
    resizeCityCanvas();

    var scene = new THREE.Scene();
    var spaceColor = new THREE.Color(0x07101f);
    var cityColor = new THREE.Color(0x9acfe5);
    scene.background = spaceColor;
    var camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 1200);
    var spaceCameraPosition = new THREE.Vector3(0, 0.6, 13);
    var cityCameraPosition = new THREE.Vector3(0, 5.4, 12.7);
    var cityCameraLook = new THREE.Vector3(0, 0.9, -0.7);
    camera.position.copy(spaceCameraPosition);
    camera.lookAt(0, 0.2, 0);

    scene.add(new THREE.HemisphereLight(0xcce8ff, 0x32423a, 1.8));
    var sun = new THREE.DirectionalLight(0xfff0cf, 3);
    sun.position.set(-6, 10, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    scene.add(sun);
    scene.add(new THREE.AmbientLight(0x91b9ff, 0.55));

    // --- Город: палитры и кэш материалов ---
    var citySkyPalettes = {
      'Люма': [0x3f93cf, 0xf2d9b5],
      'Вердан': [0x4b9ec7, 0xd9e8bc],
      'Ноктис': [0x0c1530, 0x33406f],
      'Коралл': [0x45a9c9, 0xf6d7c3],
      'Фрост': [0x75bce4, 0xf3fbff],
      'Эмбер': [0x4b1e1e, 0xd97842],
      'Сапфир': [0x2c77b8, 0xd8f2ff],
      'Аурум': [0xc9934a, 0xf7e2a8],
      'Аметист': [0x2a1744, 0x8b6bb4],
      'Кронос': [0x3d2f22, 0xc9a870],
      'Вулкан': [0x261012, 0x9e3524],
      'Аврора': [0x0b3442, 0x61c9b4],
      'Омега': [0x100a26, 0x4d3c7a]
    };
    var cityPatternCache = {};

    var destinations = [
      { planet: 'Люма', city: 'Город Семи Мостов', resident: 'Мира', roof: 0xff916d, ground: 0x79a982, sea: 0x317ca1 },
      { planet: 'Вердан', city: 'Зелёная Долина', resident: 'Тимо', roof: 0x77d5a1, ground: 0x76a96f, sea: 0x4d9d91 },
      { planet: 'Ноктис', city: 'Звёздный Порт', resident: 'Зара', roof: 0x9a8cff, ground: 0x7889a6, sea: 0x5369a1 },
      { planet: 'Коралл', city: 'Бухта Ракушек', resident: 'Лея', roof: 0xff82aa, ground: 0x7bb2a1, sea: 0x398aa7 },
      { planet: 'Фрост', city: 'Северный Сад', resident: 'Оскар', roof: 0x80c8ff, ground: 0x91b2c5, sea: 0x537ea9 },
      { planet: 'Эмбер', city: 'Огненный Маяк', resident: 'Кай', roof: 0xff7a45, ground: 0xb56947, sea: 0x7c3424 },
      { planet: 'Сапфир', city: 'Ледяной Залив', resident: 'Ника', roof: 0x68d4ff, ground: 0x9bcbe0, sea: 0x225a94 },
      { planet: 'Аурум', city: 'Золотой Оазис', resident: 'Рен', roof: 0xffd166, ground: 0xd9b56c, sea: 0x9c7634 },
      { planet: 'Аметист', city: 'Кристальный Пик', resident: 'Софи', roof: 0xd291ff, ground: 0x9570a8, sea: 0x4b2e73 },
      { planet: 'Кронос', city: 'Кольцо Времени', resident: 'Влад', roof: 0xe0b36a, ground: 0xa88a5e, sea: 0x5e4930 },
      { planet: 'Вулкан', city: 'Лавовый Кратер', resident: 'Лия', roof: 0xff5e57, ground: 0x7a332a, sea: 0x401a16 },
      { planet: 'Аврора', city: 'Полярный Купол', resident: 'Эрик', roof: 0x5ef2d6, ground: 0x6ca89e, sea: 0x1f5c63 },
      { planet: 'Омега', city: 'Дальний Рубеж', resident: 'Нора', roof: 0xb388ff, ground: 0x65558f, sea: 0x2a1f4a }
    ];
    var spaceGroup = new THREE.Group();
    scene.add(spaceGroup);
    var starField = createStars();
    spaceGroup.add(starField);
    var planetViews = destinations.map(function (destination, index) {
      var view = createPlanet(destination, index);
      spaceGroup.add(view.group);
      return view;
    });
    var ship = createShip();
    spaceGroup.add(ship.group);
    function applyShipSkin(skinId) {
      var skin = shipSkins.find(function (s) { return s.id === skinId; }) || shipSkins[0];
      activeSkinId = skin.id;
      if (ship.bodyMaterial) {
        ship.bodyMaterial.color.setHex(skin.body);
        ship.bodyMaterial.emissive.setHex(skin.id === 'classic' ? 0x000000 : skin.body);
        ship.bodyMaterial.emissiveIntensity = skin.id === 'classic' ? 0 : 0.22;
      }
      if (ship.accentMaterial) {
        ship.accentMaterial.color.setHex(skin.accent);
        ship.accentMaterial.emissive.setHex(skin.id === 'classic' ? 0x000000 : skin.accent);
        ship.accentMaterial.emissiveIntensity = skin.id === 'classic' ? 0 : 0.35;
      }
      if (ship.tailMaterial) {
        ship.tailMaterial.color.setHex(skin.id === 'classic' ? 0x22384c : skin.accent);
        ship.tailMaterial.emissive.setHex(skin.id === 'classic' ? 0x000000 : skin.accent);
        ship.tailMaterial.emissiveIntensity = skin.id === 'classic' ? 0 : 0.2;
      }
      if (ship.cockpitMaterial) {
        ship.cockpitMaterial.color.setHex(skin.flame);
        ship.cockpitMaterial.emissive.setHex(skin.flame);
        ship.cockpitMaterial.emissiveIntensity = 0.55;
      }
      if (ship.flames) ship.flames.forEach(function (f) { f.material.color.setHex(skin.flame); });
    }
    applyShipSkin(activeSkinId);

    var cityLives = destinations.map(createCityLife);
    var city3dViews = new Array(destinations.length);
    function getCity3d(index) {
      if (!city3dViews[index]) {
        var view3d = createCity(destinations[index], index);
        view3d.group.visible = false;
        scene.add(view3d.group);
        city3dViews[index] = view3d;
      }
      return city3dViews[index];
    }
    var activeCity3d = null;
    var player3d = { x: 0, z: 4.5, y: 0.02, vy: 0, facing: Math.PI, walkPhase: 0 };
    var cityCamYaw = 0;
    var cityCamPitch = 0.32;
    var cityDragActive = false;
    var cityDragLastX = 0;
    var cityDragLastY = 0;
    window.addEventListener('pointerdown', function (e) {
      if (mode !== 'city' || !use3dCity) return;
      if (e.target && e.target.tagName === 'BUTTON') return;
      if (e.target && e.target.closest && e.target.closest('#mobilePad, #upgradePanel, .right-stack, .mission')) return;
      cityDragActive = true;
      cityDragLastX = e.clientX;
      cityDragLastY = e.clientY;
    });
    window.addEventListener('pointermove', function (e) {
      if (!cityDragActive || mode !== 'city' || !use3dCity) return;
      var dx = e.clientX - cityDragLastX;
      var dy = e.clientY - cityDragLastY;
      cityDragLastX = e.clientX;
      cityDragLastY = e.clientY;
      cityCamYaw -= dx * 0.0065;
      cityCamPitch = THREE.MathUtils.clamp(cityCamPitch + dy * 0.004, 0.14, 1.05);
    });
    window.addEventListener('pointerup', function () { cityDragActive = false; });
    window.addEventListener('pointercancel', function () { cityDragActive = false; });
    var use3dCity = true;

    var selectedIndex = 0;
    var currentIndex = 0;
    var deliveries = 0;
    var fuel = maxFuel();
    var mode = 'space';
    var travelTime = 0;
    var travelDuration = 2;
    var travelPlanetStart = new THREE.Vector3();
    var travelShipStart = new THREE.Vector3();
    var activeCity = null;
    buildSpaceField();
    var cityTime = 0;
    var nearRecipient = false;
    var cityHandoff = null;
    var deliveryComplete = false;
    var clock = new THREE.Clock();

    document.querySelectorAll('#touchControls button').forEach(function (button) {
      button.addEventListener('pointerdown', function () {
        button.classList.add('pressed');
      });
      button.addEventListener('pointerup', function () { button.classList.remove('pressed'); });
      button.addEventListener('pointercancel', function () { button.classList.remove('pressed'); });
    });
    bindWalkButton('touchLeft', 'ArrowLeft', -1);
    bindWalkButton('touchRight', 'ArrowRight', 1);
    document.getElementById('touchLaunch').addEventListener('click', function () {
      if (mode === 'city' && !deliveryComplete) deliverParcel();
      else startFlight();
    });
    document.getElementById('resetButton').addEventListener('click', resetGame);
    document.getElementById('playAgain').addEventListener('click', resetGame);
    viewToggle.addEventListener('click', toggleViewMode);
    upgradeToggle.addEventListener('click', function () { setUpgradePanel(!upgradePanel.classList.contains('show')); });
    document.getElementById('closeUpgrades').addEventListener('click', function () { setUpgradePanel(false); });
    var skinsWrap = document.createElement('div');
    skinsWrap.id = 'skinsSection';
    skinsWrap.style.cssText = 'margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.12);';
    skinsWrap.innerHTML = '<div style="font:800 11px system-ui;letter-spacing:.08em;text-transform:uppercase;color:#a8c8df;margin-bottom:8px;">Скины ракеты</div><div id="skinsList" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;"></div>';
    if (upgradePanel) upgradePanel.appendChild(skinsWrap);

    function renderSkinsUI() {
      var list = document.getElementById('skinsList');
      if (!list) return;
      list.innerHTML = '';
      shipSkins.forEach(function (skin) {
        var owned = ownedSkins.indexOf(skin.id) >= 0;
        var active = activeSkinId === skin.id;
        var btn = document.createElement('button');
        btn.type = 'button';
        var swatch = '#' + new THREE.Color(skin.accent).getHexString();
        var flameHex = '#' + new THREE.Color(skin.flame).getHexString();
        btn.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 9px;border-radius:10px;cursor:pointer;font:700 11px system-ui;color:#effbff;' +
          'border:1px solid ' + (active ? '#ffe09a' : 'rgba(139,220,255,.28)') + ';' +
          'background:' + (active ? 'rgba(255,224,154,.18)' : 'rgba(10,25,43,.72)') + ';';
        btn.innerHTML =
          '<span style="display:flex;align-items:center;gap:6px;">' +
            '<span style="width:11px;height:11px;border-radius:50%;background:' + swatch + ';box-shadow:0 0 6px ' + flameHex + ';"></span>' +
            skin.name +
          '</span>' +
          '<span style="color:' + (active ? '#ffe09a' : (owned ? '#89ece4' : '#ffd166')) + ';">' +
            (active ? '✓' : (owned ? 'Надеть' : skin.price + '✦')) +
          '</span>';
        btn.addEventListener('click', function () {
          ensureAudio();
          if (owned) {
            applyShipSkin(skin.id);
            playClick();
            saveProgress();
            renderSkinsUI();
            showToast('Скин «' + skin.name + '» установлен!');
          } else if (credits >= skin.price) {
            credits -= skin.price;
            ownedSkins.push(skin.id);
            applyShipSkin(skin.id);
            playDeliver();
            saveProgress();
            refreshUpgradeUI();
            renderSkinsUI();
            showToast('Куплен скин «' + skin.name + '»!');
          } else {
            showToast('Не хватает кредитов: нужно ' + skin.price + '✦');
          }
        });
        list.appendChild(btn);
      });
    }
    upgradeButtons.forEach(function (button) {
      button.addEventListener('click', function () { buyUpgrade(button.getAttribute('data-upgrade')); });
    });
    function normalizeKeyCode(event) {
      var code = event.code;
      if (code && code !== 'Unidentified') return code;
      var k = (event.key || '').toLowerCase();
      var map = {
        'w': 'KeyW', 'ц': 'KeyW',
        's': 'KeyS', 'ы': 'KeyS',
        'a': 'KeyA', 'ф': 'KeyA',
        'd': 'KeyD', 'в': 'KeyD',
        'e': 'KeyE', 'у': 'KeyE',
        'v': 'KeyV', 'м': 'KeyV',
        'q': 'KeyQ', 'й': 'KeyQ',
        'r': 'KeyR', 'к': 'KeyR',
        'n': 'KeyN', 'т': 'KeyN',
        ' ': 'Space'
      };
      return map[k] || code;
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', function (event) {
      keys.delete(normalizeKeyCode(event));
      keys.delete(event.code);
    });
    window.addEventListener('pointermove', onLookPointerMove);
    window.addEventListener('blur', function () { keys.clear(); });
    window.addEventListener('resize', onResize);

    updateViewToggle();
    var rocketSpeedLabel = document.createElement('div');
    rocketSpeedLabel.id = 'rocketSpeedLabel';
    rocketSpeedLabel.textContent = '🚀 Скорость: 0';
    rocketSpeedLabel.style.cssText = 'position:fixed;left:50%;bottom:66px;transform:translateX(-50%);z-index:8;padding:9px 15px;border:1px solid rgba(139,220,255,.45);border-radius:14px;background:rgba(5,18,35,.78);color:#eafaff;font:700 13px system-ui;pointer-events:none;';
    var oldRocketSpeedLabel = document.getElementById('rocketSpeedLabel');
    if (oldRocketSpeedLabel) oldRocketSpeedLabel.remove();
    document.body.appendChild(rocketSpeedLabel);
    var oldCockpit = document.getElementById('cockpitOverlay');
    if (oldCockpit) oldCockpit.remove();
    var cockpitOverlay = document.createElement('div');
    cockpitOverlay.id = 'cockpitOverlay';
    cockpitOverlay.style.cssText = 'display:none;position:fixed;inset:0;pointer-events:none;z-index:4;background:radial-gradient(ellipse 68% 58% at 50% 48%, rgba(0,0,0,0) 62%, rgba(5,14,28,.55) 100%);border:2px solid rgba(119,229,237,.16);box-shadow:inset 0 0 80px rgba(7,20,38,.75);';
    cockpitOverlay.innerHTML =
      '<div style="position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%);border:1.5px solid rgba(139,220,255,.55);border-radius:50%;box-shadow:0 0 12px rgba(119,229,237,.22);">' +
      '<div style="position:absolute;left:50%;top:50%;width:6px;height:6px;transform:translate(-50%,-50%);background:rgba(255,224,154,.9);border-radius:50%;"></div>' +
      '<div style="position:absolute;left:-14px;top:50%;width:12px;height:1.5px;transform:translateY(-50%);background:rgba(139,220,255,.55);"></div>' +
      '<div style="position:absolute;right:-14px;top:50%;width:12px;height:1.5px;transform:translateY(-50%);background:rgba(139,220,255,.55);"></div>' +
      '</div>' +
      '<div style="position:absolute;left:50%;bottom:0;width:54%;max-width:680px;height:62px;transform:translateX(-50%);border-top:2px solid rgba(119,229,237,.28);border-left:2px solid rgba(119,229,237,.18);border-right:2px solid rgba(119,229,237,.18);border-radius:26px 26px 0 0;background:linear-gradient(180deg, rgba(12,30,50,.48), rgba(6,16,30,.78));"></div>';
    document.body.appendChild(cockpitOverlay);
    var oldSoundToggle = document.getElementById('soundToggle');
    if (oldSoundToggle) oldSoundToggle.remove();
    var soundToggle = document.createElement('button');
    soundToggle.id = 'soundToggle';
    soundToggle.type = 'button';
    soundToggle.textContent = '🔊 Звук';
    soundToggle.setAttribute('aria-pressed', 'true');
    soundToggle.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:12;padding:8px 13px;border:1px solid rgba(139,220,255,.35);border-radius:12px;background:rgba(10,26,44,.82);color:#eafaff;font:700 12px system-ui;cursor:pointer;';
    soundToggle.addEventListener('click', function () {
      soundEnabled = !soundEnabled;
      soundToggle.textContent = soundEnabled ? '🔊 Звук' : '🔇 Без звука';
      soundToggle.setAttribute('aria-pressed', String(soundEnabled));
      if (soundEnabled) {
        ensureAudio();
        playClick();
      } else {
        updateEngineSound(0, false, false);
      }
    });
    document.body.appendChild(soundToggle);
    var oldFlash = document.getElementById('atmosphereFlash');
    if (oldFlash) oldFlash.remove();
    var atmosphereFlash = document.createElement('div');
    atmosphereFlash.id = 'atmosphereFlash';
    atmosphereFlash.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:25;opacity:0;background:radial-gradient(circle, rgba(255,255,255,.95) 0%, rgba(160,235,255,.85) 55%, rgba(25,60,100,.6) 100%);transition:opacity 0.55s ease-out;';
    document.body.appendChild(atmosphereFlash);
    var oldRadarWrap = document.getElementById('spaceRadarWrap');
    if (oldRadarWrap) oldRadarWrap.remove();
    var radarWrap = document.createElement('div');
    radarWrap.id = 'spaceRadarWrap';
    radarWrap.style.cssText = 'position:fixed;left:18px;bottom:18px;z-index:11;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;';
    var radarCanvas = document.createElement('canvas');
    radarCanvas.id = 'spaceRadar';
    radarCanvas.width = 164;
    radarCanvas.height = 164;
    radarCanvas.style.cssText = 'width:164px;height:164px;border-radius:50%;border:1.5px solid rgba(119,229,237,.5);background:radial-gradient(circle, rgba(10,32,52,.82) 0%, rgba(5,14,28,.9) 100%);box-shadow:0 8px 24px rgba(0,0,0,.45), inset 0 0 18px rgba(119,229,237,.16);';
    var radarInfo = document.createElement('div');
    radarInfo.id = 'spaceRadarInfo';
    radarInfo.style.cssText = 'padding:4px 10px;border-radius:10px;border:1px solid rgba(119,229,237,.35);background:rgba(5,18,35,.84);color:#eafaff;font:700 11px system-ui;text-align:center;white-space:nowrap;';
    radarInfo.textContent = 'РАДАР • Q/E — цель';
    radarWrap.appendChild(radarCanvas);
    radarWrap.appendChild(radarInfo);
    document.body.appendChild(radarWrap);
    var oldMobilePad = document.getElementById('mobilePad');
    if (oldMobilePad) oldMobilePad.remove();
    var mobilePad = document.createElement('div');
    mobilePad.id = 'mobilePad';
    mobilePad.setAttribute('aria-label', 'Мобильное управление');
    mobilePad.innerHTML =
      '<div class="joy-base" id="joyBase" aria-label="Джойстик управления">' +
        '<div class="joy-hint">ДЖОЙСТИК</div>' +
        '<div class="joy-knob" id="joyKnob"></div>' +
      '</div>' +
      '<div class="mobile-cluster">' +
        '<button id="mTarget" class="m-btn" type="button" aria-label="Следующая планета" style="font-size:16px;">🎯</button>' +
        '<button id="mAction" class="m-btn m-btn-accent" type="button" aria-label="Действие">⤒ ПРЫЖОК</button>' +
        '<button id="mTurbo" class="m-btn m-btn-turbo" type="button" aria-label="Турбо">⚡</button>' +
      '</div>';
    document.body.appendChild(mobilePad);

    function bindHoldKey(el, code) {
      if (!el) return;
      var press = function (e) {
        e.preventDefault();
        ensureAudio();
        el.classList.add('pressed');
        keys.add(code);
        try { if (el.setPointerCapture) el.setPointerCapture(e.pointerId); } catch (err) {}
      };
      var release = function () {
        el.classList.remove('pressed');
        keys.delete(code);
      };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    bindHoldKey(document.getElementById('mTurbo'), 'ShiftLeft');

    // Виртуальный джойстик: управляет и ракетой в космосе, и роботом в городе
    var joyBase = document.getElementById('joyBase');
    var joyKnob = document.getElementById('joyKnob');
    var joyPointerId = null;
    var cityJoyTurn = 0;
    var joyMaxDist = 36;
    var joyKeys = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];

    function resetJoystick() {
      joyPointerId = null;
      cityJoyTurn = 0;
      if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
      joyKeys.forEach(function (k) { keys.delete(k); });
    }

    function updateJoystick(clientX, clientY) {
      if (!joyBase || !joyKnob) return;
      var rect = joyBase.getBoundingClientRect();
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height / 2;
      var dx = clientX - cx;
      var dy = clientY - cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > joyMaxDist) {
        dx = dx / dist * joyMaxDist;
        dy = dy / dist * joyMaxDist;
      }
      joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)';
      var nx = dx / joyMaxDist;
      var ny = dy / joyMaxDist;
      var dead = 0.22;

      if (mode === 'city' && use3dCity) {
        keys.delete('KeyA'); keys.delete('KeyD');
        cityJoyTurn = Math.abs(nx) > dead ? nx : 0;
      } else {
        cityJoyTurn = 0;
        if (nx < -dead) { keys.add('KeyA'); keys.delete('KeyD'); }
        else if (nx > dead) { keys.add('KeyD'); keys.delete('KeyA'); }
        else { keys.delete('KeyA'); keys.delete('KeyD'); }
      }

      if (mode === 'space' || (mode === 'city' && use3dCity)) {
        if (ny < -dead) { keys.add('KeyW'); keys.delete('KeyS'); }
        else if (ny > dead) { keys.add('KeyS'); keys.delete('KeyW'); }
        else { keys.delete('KeyW'); keys.delete('KeyS'); }
      } else {
        keys.delete('KeyW');
        keys.delete('KeyS');
      }
    }

    if (joyBase) {
      joyBase.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        ensureAudio();
        joyPointerId = e.pointerId;
        try { if (joyBase.setPointerCapture) joyBase.setPointerCapture(e.pointerId); } catch (err) {}
        updateJoystick(e.clientX, e.clientY);
      });
      joyBase.addEventListener('pointermove', function (e) {
        if (joyPointerId !== e.pointerId) return;
        e.preventDefault();
        updateJoystick(e.clientX, e.clientY);
      });
      var endJoy = function (e) {
        if (joyPointerId !== null && e.pointerId !== undefined && e.pointerId !== joyPointerId) return;
        resetJoystick();
      };
      joyBase.addEventListener('pointerup', endJoy);
      joyBase.addEventListener('pointercancel', endJoy);
      joyBase.addEventListener('lostpointercapture', endJoy);
      joyBase.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }

    var mTargetBtn = document.getElementById('mTarget');
    if (mTargetBtn) {
      mTargetBtn.addEventListener('click', function () {
        ensureAudio();
        if (mode === 'space') selectPlanet(1);
      });
    }
    var mActionBtn = document.getElementById('mAction');
    if (mActionBtn) {
      mActionBtn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        ensureAudio();
        if (mode === 'city' && !deliveryComplete && !cityHandoff) {
          if (nearRecipient) deliverParcel();
          else if (activeCity && activeCity.player.jump <= 0) { activeCity.player.vy = 520; playJump(); }
        }
      });
    }

    function syncMobilePad() {
      var mTurbo = document.getElementById('mTurbo');
      if (mode === 'space') {
        if (secretCityGroup && secretCityGroup.visible) secretCityGroup.visible = false;
        if (joyBase) joyBase.style.display = 'block';
        if (mTargetBtn) mTargetBtn.style.display = 'flex';
        if (mActionBtn) mActionBtn.style.display = 'none';
        if (mTurbo) mTurbo.style.display = 'flex';
      } else if (mode === 'city') {
        if (joyBase) joyBase.style.display = 'block';
        if (mTargetBtn) mTargetBtn.style.display = 'none';
        if (mActionBtn) {
          mActionBtn.style.display = 'flex';
          mActionBtn.textContent = nearRecipient ? '📦 ВРУЧИТЬ' : '⤒ ПРЫЖОК';
        }
        if (mTurbo) mTurbo.style.display = 'none';
      } else {
        if (joyBase) joyBase.style.display = 'none';
        if (mTargetBtn) mTargetBtn.style.display = 'none';
        if (mActionBtn) mActionBtn.style.display = 'none';
        if (mTurbo) mTurbo.style.display = 'none';
      }
    }
    var radarCtx = radarCanvas.getContext('2d');

    function drawSpaceRadar() {
      var showRadar = mode === 'space' && !winPanel.classList.contains('show');
      radarWrap.style.display = showRadar ? 'flex' : 'none';
      if (!showRadar || !radarCtx) return;

      var size = radarCanvas.width;
      var cx = size / 2;
      var cy = size / 2;
      var radius = size / 2 - 8;
      var radarRange = 185;

      radarCtx.clearRect(0, 0, size, size);

      // Rings & crosshair
      radarCtx.strokeStyle = 'rgba(119,229,237,0.18)';
      radarCtx.lineWidth = 1;
      [0.33, 0.66, 1].forEach(function (frac) {
        radarCtx.beginPath();
        radarCtx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
        radarCtx.stroke();
      });
      radarCtx.beginPath();
      radarCtx.moveTo(cx - radius, cy); radarCtx.lineTo(cx + radius, cy);
      radarCtx.moveTo(cx, cy - radius); radarCtx.lineTo(cx, cy + radius);
      radarCtx.stroke();

      // Forward direction basis matching rocketHeading (forward = (sin H, cos H), right = (-cos H, sin H))
      var fwdX = Math.sin(rocketHeading);
      var fwdZ = Math.cos(rocketHeading);
      var rightX = -Math.cos(rocketHeading);
      var rightZ = Math.sin(rocketHeading);

      var targetDist = 0;
      planetViews.forEach(function (view, idx) {
        var dx = view.home.x - ship.group.position.x;
        var dz = view.home.z - ship.group.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        var relFwd = dx * fwdX + dz * fwdZ;
        var relRight = dx * rightX + dz * rightZ;

        var scaledDist = Math.min(radius - 6, (dist / radarRange) * radius);
        var angle = Math.atan2(relRight, relFwd);
        var px = cx + Math.sin(angle) * scaledDist;
        var py = cy - Math.cos(angle) * scaledDist;

        var isTarget = idx === selectedIndex;
        if (isTarget) {
          targetDist = Math.round(dist);
          radarCtx.strokeStyle = 'rgba(255,224,154,0.45)';
          radarCtx.lineWidth = 1.5;
          radarCtx.beginPath();
          radarCtx.moveTo(cx, cy);
          radarCtx.lineTo(px, py);
          radarCtx.stroke();

          radarCtx.strokeStyle = '#ffe09a';
          radarCtx.lineWidth = 2;
          radarCtx.beginPath();
          radarCtx.arc(px, py, 6.5, 0, Math.PI * 2);
          radarCtx.stroke();
        }

        radarCtx.fillStyle = '#' + new THREE.Color(destinations[idx].roof).getHexString();
        radarCtx.beginPath();
        radarCtx.arc(px, py, isTarget ? 4.2 : 3, 0, Math.PI * 2);
        radarCtx.fill();
      });


      // Hazards (red) and fuel bonuses (green) in radar range.
      spaceHazards.forEach(function (hz) {
        var dx = hz.mesh.position.x - ship.group.position.x;
        var dz = hz.mesh.position.z - ship.group.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > radarRange) return;
        var relFwd = dx * fwdX + dz * fwdZ;
        var relRight = dx * rightX + dz * rightZ;
        var angle = Math.atan2(relRight, relFwd);
        var px = cx + Math.sin(angle) * (dist / radarRange) * radius;
        var py = cy - Math.cos(angle) * (dist / radarRange) * radius;
        radarCtx.fillStyle = '#ff8a6e';
        radarCtx.beginPath();
        radarCtx.arc(px, py, 3.4, 0, Math.PI * 2);
        radarCtx.fill();
      });
      spacePickups.forEach(function (pk) {
        if (!pk.active) return;
        var dx = pk.mesh.position.x - ship.group.position.x;
        var dz = pk.mesh.position.z - ship.group.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > radarRange) return;
        var relFwd = dx * fwdX + dz * fwdZ;
        var relRight = dx * rightX + dz * rightZ;
        var angle = Math.atan2(relRight, relFwd);
        var px = cx + Math.sin(angle) * (dist / radarRange) * radius;
        var py = cy - Math.cos(angle) * (dist / radarRange) * radius;
        radarCtx.fillStyle = '#9df3ec';
        radarCtx.beginPath();
        radarCtx.arc(px, py, 3.2, 0, Math.PI * 2);
        radarCtx.fill();
      });

      // Player ship arrow at center pointing UP (forward)
      radarCtx.fillStyle = '#77e5ed';
      radarCtx.beginPath();
      radarCtx.moveTo(cx, cy - 7);
      radarCtx.lineTo(cx - 5, cy + 5);
      radarCtx.lineTo(cx, cy + 2);
      radarCtx.lineTo(cx + 5, cy + 5);
      radarCtx.closePath();
      radarCtx.fill();

      var targetPlanet = destinations[selectedIndex];
      radarInfo.textContent = '🎯 ' + targetPlanet.planet + ' • ' + targetDist + ' м (Q/E)';
    }

    function buildSpaceField() {
      spaceHazards.length = 0;
      spacePickups.length = 0;
      var hazardSpots = [
        [-32, -12], [24, -28], [48, 8], [-58, 20], [8, -46],
        [-18, 34], [62, -14], [-44, -34], [30, 36], [70, 26]
      ];
      hazardSpots.forEach(function (spot, index) {
        var rock = new THREE.Group();
        var core = new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.15 + (index % 3) * 0.35, 0),
          new THREE.MeshStandardMaterial({ color: 0x6a7483, roughness: 0.95, metalness: 0.08, flatShading: true })
        );
        core.castShadow = true;
        rock.add(core);
        var glow = new THREE.Mesh(
          new THREE.TorusGeometry(1.55 + (index % 3) * 0.35, 0.055, 6, 24),
          new THREE.MeshBasicMaterial({ color: 0xff8a6e, transparent: true, opacity: 0.5 })
        );
        glow.rotation.x = Math.PI / 2;
        rock.add(glow);
        rock.position.set(spot[0], 0, spot[1]);
        spaceGroup.add(rock);
        spaceHazards.push({
          mesh: rock,
          home: new THREE.Vector3(spot[0], 0, spot[1]),
          phase: index * 1.7,
          radius: 2.1 + (index % 3) * 0.35
        });
      });
      var pickupSpots = [[-14, -18], [16, 12], [-40, 8], [42, -10], [-4, 28], [26, 24], [-52, -16], [58, -30]];
      pickupSpots.forEach(function (spot, index) {
        var cell = new THREE.Group();
        var body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.34, 0.8, 10),
          new THREE.MeshStandardMaterial({ color: 0x9df3ec, emissive: 0x2bbec8, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.25 })
        );
        body.castShadow = true;
        cell.add(body);
        var halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.035, 6, 22),
          new THREE.MeshBasicMaterial({ color: 0xffe09a, transparent: true, opacity: 0.75 })
        );
        halo.rotation.x = Math.PI / 2;
        cell.add(halo);
        cell.position.set(spot[0], 0, spot[1]);
        spaceGroup.add(cell);
        spacePickups.push({ mesh: cell, home: new THREE.Vector3(spot[0], 0, spot[1]), active: true, phase: index * 2.1 });
      });
    }

    function updateSpaceField(dt, time) {
      spaceHazards.forEach(function (hazard) {
        hazard.mesh.position.x = hazard.home.x + Math.sin(time * 0.45 + hazard.phase) * 7;
        hazard.mesh.position.z = hazard.home.z + Math.cos(time * 0.37 + hazard.phase) * 5;
        hazard.mesh.rotation.x += dt * 0.42;
        hazard.mesh.rotation.y += dt * 0.31;
      });
      spacePickups.forEach(function (pickup) {
        if (!pickup.active) return;
        pickup.mesh.position.y = 0.35 + Math.sin(time * 2.2 + pickup.phase) * 0.25;
        pickup.mesh.rotation.y += dt * 1.6;
      });
      if (mode !== 'space' || winPanel.classList.contains('show')) return;
      if (hazardHitCooldown > 0) hazardHitCooldown = Math.max(0, hazardHitCooldown - dt);
      var shipPos = ship.group.position;
      if (hazardHitCooldown <= 0) {
        for (var h = 0; h < spaceHazards.length; h += 1) {
          var hz = spaceHazards[h];
          var hdx = shipPos.x - hz.mesh.position.x;
          var hdz = shipPos.z - hz.mesh.position.z;
          if (Math.sqrt(hdx * hdx + hdz * hdz) < hz.radius) {
            hazardHitCooldown = 1.6;
            hazardHits += 1;
            if (!adminInfFuel) fuel = Math.max(0, fuel - 8);
            rocketSpeed *= 0.35;
            playTone(180, 70, 0.24, 'sawtooth', 0.07);
            showToast('Столкновение с астероидом! −8 топлива • замедление');
            break;
          }
        }
      }
      for (var p = 0; p < spacePickups.length; p += 1) {
        var pk = spacePickups[p];
        if (!pk.active) continue;
        var pdx = shipPos.x - pk.mesh.position.x;
        var pdz = shipPos.z - pk.mesh.position.z;
        if (Math.sqrt(pdx * pdx + pdz * pdz) < 2.1) {
          pk.active = false;
          pk.mesh.visible = false;
          pickupCount += 1;
          scoreBonus += 25;
          if (!adminInfFuel) fuel = Math.min(maxFuel(), fuel + 22);
          playDeliver();
          showToast('Бонус: топливная ячейка! +22 топлива • +25 ✦');
          saveProgress();
          updateHud();
        }
      }
    }

    updateHud();
    requestAnimationFrame(animate);

    function onKeyDown(event) {
      ensureAudio();
      var code = normalizeKeyCode(event);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].indexOf(code) >= 0) event.preventDefault();
      if (keys.has(code)) return;
      keys.add(code);
      if (code === 'KeyR') resetGame();
      else if (code === 'KeyV') toggleViewMode();
      else if (code === 'KeyN' && mode === 'city' && deliveryComplete) showToast('Управляй ракетой вручную: W/A/D/S.');
      else if (code === 'KeyE') { if (mode === 'space') selectPlanet(1); else deliverParcel(); }
      else if (code === 'Space' && mode === 'city' && !deliveryComplete && !cityHandoff && activeCity && activeCity.player.jump <= 0) { activeCity.player.vy = 520; playJump(); }
      else if (code === 'KeyQ') selectPlanet(-1);
    }

    function bindWalkButton(id, code, planetStep) {
      var button = document.getElementById(id);
      button.addEventListener('pointerdown', function (event) {
        if (mode === 'city' && !deliveryComplete) {
          event.preventDefault();
          button.setPointerCapture(event.pointerId);
          keys.add(code);
        }
      });
      var release = function () { keys.delete(code); };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
      button.addEventListener('click', function () { selectPlanet(planetStep); });
    }

    function selectPlanet(step) {
      if (mode !== 'space' || deliveries >= destinations.length) return;
      selectedIndex = (selectedIndex + step + destinations.length) % destinations.length;
      playClick();
      updateHud();
    }

    function toggleViewMode() {
      viewMode = viewMode === 'third' ? 'first' : 'third';
      firstPersonLook = 0;
      firstPersonFacing = 1;
      updateViewToggle();
      playViewToggle();
      showToast(viewMode === 'first'
        ? (mode === 'city' ? 'Вид от первого лица' : 'Вид из кабины (1-е лицо)')
        : 'Вид от третьего лица');
    }

    function updateViewToggle() {
      var firstPerson = viewMode === 'first';
      viewToggle.textContent = firstPerson ? '👁 1-е лицо' : '👁 3-е лицо';
      viewToggle.setAttribute('aria-pressed', String(firstPerson));
    }

    function onLookPointerMove(event) {
      if (viewMode !== 'first' || mode !== 'city') return;
      var scale = window.innerHeight / 720;
      var logicalWidth = window.innerWidth / scale;
      var maxLook = logicalWidth * 0.38;
      firstPersonLook = THREE.MathUtils.clamp(firstPersonLook + (event.movementX || 0) / scale * 1.35, -maxLook, maxLook);
      if (firstPersonLook > 55) firstPersonFacing = 1;
      else if (firstPersonLook < -55) firstPersonFacing = -1;
    }

    function startFlight() {
      if (mode === 'travel' || mode === 'secret') return;
      if (mode === 'city' && !deliveryComplete) return;
      currentIndex = selectedIndex;
      activeCity = cityLives[currentIndex];
      cityCanvas.style.display = 'none';
      renderer.domElement.style.visibility = 'visible';
      city3dViews.forEach(function (v) { if (v) v.group.visible = false; });
      activeCity3d = null;
      spaceGroup.visible = true;
      scene.background = spaceColor;
      scene.fog = null;
      camera.position.copy(spaceCameraPosition);
      camera.lookAt(0, 0.2, 0);
      planetViews.forEach(function (view, index) {
        view.group.position.copy(view.home);
        view.group.scale.setScalar(1);
        view.group.visible = true;
        view.group.rotation.set(0, view.baseRotation + index * 0.3, 0);
      });
      ship.group.visible = true;
      landingCooldown = 0;
      if (cockpitOverlay) cockpitOverlay.style.display = 'none';
      ship.group.position.set(0, 0, 11.5);
      starField.position.copy(ship.group.position);
      rocketHeading = Math.PI;
      rocketSpeed = 0;
      rocketBoosting = false;
      ship.group.rotation.set(0, rocketHeading, 0);
      travelPlanetStart.copy(planetViews[currentIndex].group.position);
      travelShipStart.copy(ship.group.position);
      travelTime = 0;
      travelDuration = Math.max(0.95, 2 - upgrades.engine * 0.24);
      mode = 'travel';
      deliveryComplete = false;
      playTakeoff();
      showToast('Автопилот: курс на планету «' + destinations[currentIndex].planet + '»!');
      updateHud();
    }

    function arriveAtCity() {
      spaceGroup.visible = false;
      if (secretCityGroup) secretCityGroup.visible = false;
      city3dViews.forEach(function (v) { if (v) v.group.visible = false; });
      activeCity3d = getCity3d(currentIndex);
      activeCity3d.group.visible = use3dCity;
      if (use3dCity) {
        renderer.domElement.style.visibility = 'visible';
        cityCanvas.style.display = 'none';
        var curPalette = citySkyPalettes[destinations[currentIndex].planet] || [0x6fb6de, 0xdcefd8];
        scene.background = new THREE.Color(curPalette[1]);
        scene.fog = new THREE.Fog(scene.background, 18, 50);
        player3d.x = 0;
        player3d.z = 4.6;
        player3d.y = 0.02;
        player3d.vy = 0;
        player3d.facing = Math.PI;
        player3d.walkPhase = 0;
        if (activeCity3d && activeCity3d.courier) {
          activeCity3d.courier.group.position.set(player3d.x, player3d.y, player3d.z);
          activeCity3d.courier.group.rotation.y = player3d.facing;
        }
        if (activeCity3d && activeCity3d.package) {
          activeCity3d.package.visible = true;
        }
      } else {
        renderer.domElement.style.visibility = 'hidden';
        cityCanvas.style.display = 'block';
      }
      activeCity = cityLives[currentIndex];
      firstPersonLook = 0;
      firstPersonFacing = 1;
      setDeliveryTarget(activeCity, deliveries + 1);
      randomizeCityDetails(activeCity);
      activeCity.player.x = 130;
      activeCity.player.jump = 0;
      activeCity.player.vy = 0;
      activeCity.player.facing = 1;
      activeCity.player.walkPhase = 0;
      activeCity.recipient.received = false;
      activeCity.recipient.wave = 0;
      activeCity.npcs.forEach(function (npc) { npc.reset(); });
      nearRecipient = false;
      cityHandoff = null;
      cityTime = 0;
      deliveryComplete = false;
      fuel = maxFuel();
      lowFuelWarned = false;
      emptyFuelWarned = false;
      mode = 'city';
      showToast('Добро пожаловать в «' + destinations[currentIndex].city + '»! Топливо заправлено на 100%.');
      updateHud();
    }

    function animate() {
      requestAnimationFrame(animate);
      var dt = Math.min(clock.getDelta(), 0.04);
      var time = clock.elapsedTime;
      updateSpace(dt, time);
      updateSpaceField(dt, time);
      if (mode === 'travel') updateTravel(dt);
      if (mode === 'city') updateCity(dt, time);
      if (mode === 'secret') updateSecretCity(dt, time);
      updateHud();
      if (cockpitOverlay && (mode !== 'space' || viewMode !== 'first')) cockpitOverlay.style.display = 'none';
      var globalSpeedLabel = document.getElementById('rocketSpeedLabel');
      if (globalSpeedLabel && (mode !== 'space' || winPanel.classList.contains('show'))) globalSpeedLabel.style.display = 'none';
      if (mode !== 'space') updateEngineSound(mode === 'travel' ? 0.65 : 0, mode === 'travel', mode === 'travel');
      drawSpaceRadar();
      syncMobilePad();
      if (mode === 'city' && !use3dCity) drawCityFrame();
      else renderer.render(scene, camera);
    }

    function updateSpace(dt, time) {
      starField.rotation.y += dt * (mode === 'travel' ? 0.22 : 0.025);
      planetViews.forEach(function (view, index) {
        if (mode !== 'travel' || index !== currentIndex) view.group.rotation.y += dt * (0.08 + index * 0.015);
        view.selection.visible = mode === 'space' && index === selectedIndex;
        view.selection.rotation.z += dt * 0.35;
        view.label.material.opacity = mode === 'space' ? 1 : 0.55;
        view.orbit.material.opacity = mode === 'space' ? 0.38 : 0.12;
      });
      ship.flames.forEach(function (flame, index) {
        flame.scale.y = 0.8 + Math.sin(time * 17 + index) * 0.18;
        flame.material.opacity = mode === 'travel' ? 0.98 : 0.72;
      });
      if (mode === 'space') {
        if (landingCooldown > 0) landingCooldown = Math.max(0, landingCooldown - dt);
        var steering = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0);
        var accelerating = keys.has('KeyW') || keys.has('ArrowUp');
        var braking = keys.has('KeyS') || keys.has('ArrowDown');
        var wantsBoost = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
        rocketBoosting = wantsBoost && fuel > 0.5 && (accelerating || rocketSpeed > 0.5);
        if (adminInfFuel) {
          fuel = maxFuel();
        } else if (accelerating || rocketBoosting) {
          var burnRate = rocketBoosting ? 4.5 : 0.6;
          fuel = Math.max(0, fuel - burnRate * dt);
        }
        var fuelPct = fuel / maxFuel();
        if (fuelPct <= 0.25 && fuelPct > 0 && !lowFuelWarned) {
          lowFuelWarned = true;
          showToast('Низкий запас топлива! Садись на планету для заправки.');
        } else if (fuel <= 0.5 && !emptyFuelWarned) {
          emptyFuelWarned = true;
          showToast('Топливо на исходе — турбо отключено! Лети к ближайшей планете.');
        }
        if (fuelPct > 0.3) lowFuelWarned = false;
        if (fuel > 1.5) emptyFuelWarned = false;
        // A/← поворачивает влево, D/→ — вправо.
        rocketHeading -= steering * 1.85 * dt;
        var maxSpeed = (fuel > 0.5 || adminInfFuel)
          ? rocketMaxSpeed * (rocketBoosting ? 2.6 : 1) * (adminSuperSpeed ? 2.5 : 1)
          : rocketMaxSpeed * 0.55;
        if (accelerating) rocketSpeed = Math.min(maxSpeed, rocketSpeed + (rocketBoosting ? 13 : 7) * dt);
        else if (braking) rocketSpeed = Math.max(-2.5, rocketSpeed - 12 * dt);
        else rocketSpeed = THREE.MathUtils.damp(rocketSpeed, 0, 0.42, dt);

        // Правильный крен в сторону поворота (rotation.z со знаком +steering).
        ship.group.rotation.set(0, rocketHeading, steering * 0.18);
        ship.group.position.x += Math.sin(rocketHeading) * rocketSpeed * dt;
        ship.group.position.z += Math.cos(rocketHeading) * rocketSpeed * dt;
        // Без границ: можно свободно лететь в любую сторону по бесконечному космосу.
        starField.position.copy(ship.group.position);

        // Посадка начинается при подлёте к любой планете (после окончания кулдауна вылета).
        if (landingCooldown <= 0 && Math.abs(rocketSpeed) > 0.3) {
          for (var p = 0; p < planetViews.length; p += 1) {
            var pHome = planetViews[p].home;
            var dxToPlanet = ship.group.position.x - pHome.x;
            var dzToPlanet = ship.group.position.z - pHome.z;
            if (Math.sqrt(dxToPlanet * dxToPlanet + dzToPlanet * dzToPlanet) < 1.9) {
              selectedIndex = p;
              currentIndex = p;
              startFlight();
              return;
            }
          }
        }
        // Секретный нырок вниз (клавиша C или кнопка «Вниз»).
        var diving = keys.has('KeyC') || diveButtonHeld;
        if (diving) {
          rocketAltitude -= 10.5 * dt;
          if (!gameCompleted && rocketAltitude <= -6) {
            rocketAltitude = -6;
            if (!diveLockWarned) {
              diveLockWarned = true;
              showToast('🔒 Секретный город закрыт! Пройди игру: доставь посылки на все 13 планет.');
            }
          } else if (gameCompleted && rocketAltitude <= -17.5) {
            enterSecretCity();
            return;
          }
        } else {
          diveLockWarned = false;
          rocketAltitude = THREE.MathUtils.damp(rocketAltitude, 0, 2.5, dt);
        }
        ship.group.rotation.x = diving ? 0.58 : 0;
        ship.group.position.y = rocketAltitude + Math.sin(time * 1.7) * 0.08;
        ship.flames.forEach(function (flame) {
          flame.scale.y = rocketBoosting ? 1.65 : (accelerating ? 1.2 : 0.8);
          flame.material.opacity = rocketSpeed > 0.2 ? 0.98 : 0.42;
        });
        var forwardX = Math.sin(rocketHeading);
        var forwardZ = Math.cos(rocketHeading);
        if (viewMode === 'first') {
          // Реальный вид из кабины ракеты (1-е лицо) на уровне планет.
          ship.group.visible = false;
          camera.position.set(
            ship.group.position.x + forwardX * 0.6,
            ship.group.position.y + 0.25,
            ship.group.position.z + forwardZ * 0.6
          );
          camera.lookAt(
            ship.group.position.x + forwardX * 25,
            ship.group.position.y + 0.35,
            ship.group.position.z + forwardZ * 25
          );
          if (cockpitOverlay) {
            cockpitOverlay.style.display = winPanel.classList.contains('show') ? 'none' : 'block';
            cockpitOverlay.style.borderColor = rocketBoosting ? 'rgba(255,214,120,.38)' : 'rgba(119,229,237,.16)';
          }
        } else {
          // Камера от 3-го лица всегда остаётся ПОЗАДИ носа ракеты.
          ship.group.visible = true;
          if (cockpitOverlay) cockpitOverlay.style.display = 'none';
          camera.position.set(
            ship.group.position.x - forwardX * 8.5,
            ship.group.position.y + 2.4,
            ship.group.position.z - forwardZ * 8.5
          );
          camera.lookAt(
            ship.group.position.x + forwardX * 4.5,
            ship.group.position.y + 0.35,
            ship.group.position.z + forwardZ * 4.5
          );
        }
        updateEngineSound(Math.min(1, Math.abs(rocketSpeed) / rocketMaxSpeed), rocketBoosting, mode === 'space' && Math.abs(rocketSpeed) > 0.2 && !winPanel.classList.contains('show'));
        var speedLabel = document.getElementById('rocketSpeedLabel');
        if (speedLabel) {
          speedLabel.style.display = winPanel.classList.contains('show') ? 'none' : 'block';
          speedLabel.textContent = '🚀 Скорость: ' + Math.round(Math.abs(rocketSpeed) * 12) + (rocketBoosting ? ' • ТУРБО' : '');
        }
        if (typeof updateDiveBtnUI === 'function') updateDiveBtnUI();
      }
    }

    function updateTravel(dt) {
      travelTime += dt;
      var progress = THREE.MathUtils.clamp(travelTime / travelDuration, 0, 1);
      var eased = progress * progress * (3 - 2 * progress);
      var targetPlanet = planetViews[currentIndex];
      var planetTarget = new THREE.Vector3(0, 0.05, 4.5);
      targetPlanet.group.position.copy(travelPlanetStart).lerp(planetTarget, eased);
      targetPlanet.group.scale.setScalar(1 + eased * 3.4);
      targetPlanet.group.rotation.y += dt * (0.4 + eased * 1.4);

      // Анимация влёта: ракета ныряет к планете, слегка кренится и разгоняет пламя.
      var arcY = Math.sin(progress * Math.PI) * 0.65;
      ship.group.position.copy(travelShipStart).lerp(new THREE.Vector3(0, -0.55, 5.2), eased);
      ship.group.position.y += arcY;
      ship.group.rotation.set(
        -Math.sin(progress * Math.PI) * 0.28,
        Math.PI + Math.sin(progress * Math.PI) * 0.18,
        Math.sin(progress * Math.PI * 2) * 0.22
      );
      ship.flames.forEach(function (flame, idx) {
        flame.scale.y = 1.5 + eased * 2.2 + Math.sin(travelTime * 28 + idx) * 0.25;
        flame.material.opacity = 0.98;
      });

      // Лёгкий варп-зум камеры (FOV) и вспышка атмосферы перед самой посадкой.
      camera.fov = 46 + Math.sin(progress * Math.PI) * 16;
      camera.updateProjectionMatrix();
      var destColor = '#' + new THREE.Color(destinations[currentIndex].roof).getHexString();
      atmosphereFlash.style.background = 'radial-gradient(circle, rgba(255,255,255,.95) 0%, ' + destColor + ' 65%, rgba(10,25,45,.8) 100%)';
      atmosphereFlash.style.opacity = progress > 0.65 ? String(THREE.MathUtils.clamp((progress - 0.65) / 0.35, 0, 0.92)) : '0';

      fuel = THREE.MathUtils.lerp(fuel, maxFuel(), dt * 2.5);
      if (progress >= 1) {
        camera.fov = 46;
        camera.updateProjectionMatrix();
        arriveAtCity();
        // Плавное рассеивание вспышки уже внутри 2D-города.
        setTimeout(function () {
          atmosphereFlash.style.opacity = '0';
        }, 120);
      }
    }

    function updateCity(dt, time) {
      cityTime += dt;
      if (use3dCity && activeCity3d) {
        // Живое окружение: плывущие облака, вращающийся маркер и пульсация посадочной площадки
        if (activeCity3d.clouds) {
          activeCity3d.clouds.forEach(function (c) {
            c.mesh.position.x = c.baseX + Math.sin(time * 0.12 * c.speed) * 4.5;
          });
        }
        if (activeCity3d.marker) {
          activeCity3d.marker.rotation.y += dt * 2.2;
          activeCity3d.marker.position.y = 2.35 + Math.sin(time * 3.2) * 0.18;
        }
        if (activeCity3d.padRing) {
          activeCity3d.padRing.material.opacity = 0.65 + Math.sin(time * 3) * 0.3;
          activeCity3d.padRing.material.transparent = true;
        }
        if (activeCity3d.drones) {
          activeCity3d.drones.forEach(function (dr) {
            dr.mesh.position.y = dr.baseY + Math.sin(time * 1.4 + dr.phase) * 0.35;
            dr.mesh.rotation.y += dt * 0.9;
          });
        }
        var moveX = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0);
        var moveZ = ((keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0) - ((keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0);
        var moveLen = Math.sqrt(moveX * moveX + moveZ * moveZ);
        if (!deliveryComplete && !cityHandoff) {
          if (moveLen > 0) {
            var speed3d = 4.6 + upgrades.boots * 0.85;
            if (cityJoyTurn !== 0) cityCamYaw -= cityJoyTurn * 1.9 * dt;
            var sinY = Math.sin(cityCamYaw);
            var cosY = Math.cos(cityCamYaw);
            var worldX = (moveX * cosY + moveZ * sinY) / moveLen;
            var worldZ = (-moveX * sinY + moveZ * cosY) / moveLen;
            var nextX = THREE.MathUtils.clamp(player3d.x + worldX * speed3d * dt, -10.5, 10.5);
            var nextZ = THREE.MathUtils.clamp(player3d.z + worldZ * speed3d * dt, -10.5, 8.5);
            // Коллизии с домами (AABB) — робот плавно скользит вдоль стен
            if (activeCity3d.houseBoxes) {
              activeCity3d.houseBoxes.forEach(function (b) {
                var dxB = nextX - b.x;
                var dzB = nextZ - b.z;
                var overlapX = b.hw - Math.abs(dxB);
                var overlapZ = b.hd - Math.abs(dzB);
                if (overlapX > 0 && overlapZ > 0) {
                  if (overlapX < overlapZ) nextX += (dxB >= 0 ? overlapX : -overlapX);
                  else nextZ += (dzB >= 0 ? overlapZ : -overlapZ);
                }
              });
            }
            // Коллизии со стволами деревьев
            if (activeCity3d.treeCircles) {
              activeCity3d.treeCircles.forEach(function (tc) {
                var dxT = nextX - tc.x;
                var dzT = nextZ - tc.z;
                var distT = Math.sqrt(dxT * dxT + dzT * dzT);
                if (distT > 0.0001 && distT < tc.r) {
                  nextX = tc.x + (dxT / distT) * tc.r;
                  nextZ = tc.z + (dzT / distT) * tc.r;
                }
              });
            }
            player3d.x = nextX;
            player3d.z = nextZ;
            player3d.facing = Math.atan2(worldX, worldZ);
            player3d.walkPhase += dt * 11;
            if (player3d.y <= 0.05) {
              stepTimer -= dt;
              if (stepTimer <= 0) { playStep(); stepTimer = 0.28; }
            }
          } else {
            stepTimer = 0.08;
            player3d.walkPhase += dt * 1.6;
          }
          // Jump in 3D city
          if (keys.has('Space') && player3d.y <= 0.05) {
            player3d.vy = 6.2;
            playJump();
          }
          player3d.vy -= 16 * dt;
          player3d.y += player3d.vy * dt;
          if (player3d.y < 0.02) { player3d.y = 0.02; player3d.vy = 0; }
        }
        // Sync 3D courier mesh
        var cGroup = activeCity3d.courier.group;
        cGroup.visible = viewMode !== 'first';
        cGroup.position.set(player3d.x, player3d.y + (moveLen > 0 && player3d.y <= 0.05 ? Math.abs(Math.sin(player3d.walkPhase)) * 0.05 : 0), player3d.z);
        cGroup.rotation.y = player3d.facing;
        // Carry parcel in front of courier (or arc to resident during handoff)
        var resPos = activeCity3d.resident.group.position;
        if (cityHandoff) {
          var hp = THREE.MathUtils.clamp(cityHandoff.time / cityHandoff.duration, 0, 1);
          activeCity3d.package.position.set(
            THREE.MathUtils.lerp(player3d.x, resPos.x, hp),
            player3d.y + 0.95 + Math.sin(hp * Math.PI) * 0.85,
            THREE.MathUtils.lerp(player3d.z, resPos.z, hp)
          );
          activeCity3d.package.rotation.y += dt * 5;
        } else if (!deliveryComplete) {
          activeCity3d.package.position.set(
            player3d.x + Math.sin(player3d.facing) * (viewMode === 'first' ? 0.88 : 0.42),
            player3d.y + (viewMode === 'first' ? 0.72 : 0.72) + Math.sin(player3d.walkPhase) * 0.02,
            player3d.z + Math.cos(player3d.facing) * (viewMode === 'first' ? 0.88 : 0.42)
          );
          activeCity3d.package.rotation.y = player3d.facing;
        }
        // Gentle idle wave on resident
        activeCity3d.resident.group.position.y = 0.04 + Math.sin(time * 3) * 0.025;
        // Proximity check to 3D resident
        var rdx = player3d.x - resPos.x;
        var rdz = player3d.z - resPos.z;
        nearRecipient = !deliveryComplete && Math.sqrt(rdx * rdx + rdz * rdz) < 2.3;
        // Sync 2D distance HUD readout
        activeCity.player.x = activeCity.recipient.x - Math.round(Math.sqrt(rdx * rdx + rdz * rdz) * 40);
        // Camera: 3rd person behind/above robot OR 1st person eye-level!
        if (viewMode === 'first') {
          camera.position.set(player3d.x, player3d.y + 1.05, player3d.z);
          camera.lookAt(
            player3d.x + Math.sin(player3d.facing) * 8,
            player3d.y + 0.92,
            player3d.z + Math.cos(player3d.facing) * 8
          );
        } else {
          var camDist = 6.4;
          var targetCamPos = new THREE.Vector3(
            player3d.x + Math.sin(cityCamYaw) * Math.cos(cityCamPitch) * camDist,
            player3d.y + 1.2 + Math.sin(cityCamPitch) * camDist,
            player3d.z + Math.cos(cityCamYaw) * Math.cos(cityCamPitch) * camDist
          );
          camera.position.lerp(targetCamPos, Math.min(1, dt * 7));
          camera.lookAt(player3d.x, player3d.y + 1.05, player3d.z);
        }
        // Handle delivery completion & return to space
        if (cityHandoff) {
          cityHandoff.time += dt;
          if (cityHandoff.time >= cityHandoff.duration) {
            cityHandoff = null;
            deliveryComplete = true;
            fuel = maxFuel();
            var isNewPlanet3d = visitedPlanets.indexOf(currentIndex) < 0;
            if (isNewPlanet3d) {
              visitedPlanets.push(currentIndex);
              deliveries = visitedPlanets.length;
              credits += 35;
              runCredits += 35;
            } else {
              credits += 20;
              runCredits += 20;
            }
            saveProgress();
            if (visitedPlanets.length >= destinations.length) {
              playWin();
              gameCompleted = true;
              credits += 50;
              runCredits += 50;
              saveProgress();
              winText.textContent = 'Ты открыл все 13 планет, собрал ' + pickupCount + ' ячеек, получил ' + hazardHits + ' повреждений и заработал ' + (runCredits + scoreBonus) + ' кредитов! Секрет открыт: зажми C в космосе.';
              showToast('🏆 Игра пройдена! Зажми C в космосе — там секрет!');
              winPanel.classList.add('show');
            } else {
              playDeliver();
              var nextIdx3d = (currentIndex + 1) % destinations.length;
              for (var k3 = 0; k3 < destinations.length; k3 += 1) {
                var cand3 = (currentIndex + 1 + k3) % destinations.length;
                if (visitedPlanets.indexOf(cand3) < 0) { nextIdx3d = cand3; break; }
              }
              selectedIndex = nextIdx3d;
              showToast(isNewPlanet3d
                ? 'Посылка вручена ' + destinations[currentIndex].resident + '! +35 ✦ (' + visitedPlanets.length + '/' + destinations.length + ' планет).'
                : 'Повторная доставка! +20 ✦. До финала остались непосещённые планеты.');
            }
            city3dViews.forEach(function (v) { if (v) v.group.visible = false; });
            activeCity3d = null;
            mode = 'space';
            activeCity = null;
            cityCanvas.style.display = 'none';
            renderer.domElement.style.visibility = 'visible';
            spaceGroup.visible = true;
            scene.background = spaceColor;
            scene.fog = null;
            planetViews.forEach(function (view, index) {
              view.group.position.copy(view.home);
              view.group.scale.setScalar(1);
              view.group.visible = true;
              view.group.rotation.set(0, view.baseRotation + index * 0.3, 0);
            });
            var dep = planetViews[currentIndex].home;
            var nxt = planetViews[selectedIndex].home;
            ship.group.visible = true;
            ship.group.position.set(dep.x, 0, dep.z + 5.2);
            starField.position.copy(ship.group.position);
            rocketHeading = Math.atan2(nxt.x - ship.group.position.x, nxt.z - ship.group.position.z);
            rocketSpeed = 0;
            rocketBoosting = false;
            landingCooldown = 2.5;
            ship.group.rotation.set(0, rocketHeading, 0);
            keys.clear();
            refreshUpgradeUI();
            updateHud();
          }
        }
        return;
      }
      var player = activeCity.player;
      var horizontalDirection = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      var forwardDirection = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      var direction;
      // A/← и S/ы идут влево (-1), D/→ и W/ц идут вправо (+1) — в обоих режимах (1-е и 3-е лицо).
      direction = horizontalDirection !== 0 ? horizontalDirection : forwardDirection;
      if (viewMode === 'first') {
        firstPersonLook = THREE.MathUtils.damp(firstPersonLook, 0, 2.2, dt);
      }
      if (!deliveryComplete && !cityHandoff) {
        if (direction !== 0) {
          player.x += direction * (285 + upgrades.boots * 45) * dt;
          player.x = THREE.MathUtils.clamp(player.x, 55, activeCity.worldWidth - 55);
          player.facing = direction;
          player.walkPhase += dt * 11;
          if (player.jump <= 0) {
            stepTimer -= dt;
            if (stepTimer <= 0) { playStep(); stepTimer = 0.28; }
          }
        } else {
          stepTimer = 0.08;
          player.walkPhase += dt * 2;
        }
        player.vy -= 1350 * dt;
        player.jump = Math.max(0, player.jump + player.vy * dt);
        if (player.jump === 0) player.vy = 0;
      }
      activeCity.npcs.forEach(function (npc) { npc.update(dt); });
      activeCity.recipient.wave += dt;
      nearRecipient = !deliveryComplete && Math.abs(player.x - activeCity.recipient.x) < 72;
      if (cityHandoff) {
        cityHandoff.time += dt;
        if (cityHandoff.time >= cityHandoff.duration) {
          cityHandoff = null;
          deliveryComplete = true;
          activeCity.recipient.received = true;
          fuel = maxFuel();
          var isNewPlanet2d = visitedPlanets.indexOf(currentIndex) < 0;
          if (isNewPlanet2d) {
            visitedPlanets.push(currentIndex);
            deliveries = visitedPlanets.length;
            credits += 35;
            runCredits += 35;
          } else {
            credits += 20;
            runCredits += 20;
          }
          saveProgress();
          if (visitedPlanets.length >= destinations.length) {
            playWin();
            gameCompleted = true;
            credits += 50;
            runCredits += 50;
            saveProgress();
            winText.textContent = 'Ты открыл все 13 планет, собрал ' + pickupCount + ' ячеек, получил ' + hazardHits + ' повреждений и заработал ' + (runCredits + scoreBonus) + ' кредитов! Секрет открыт: зажми C в космосе.';
            showToast('🏆 Игра пройдена! Зажми C в космосе — там секрет!');
            winPanel.classList.add('show');
          } else {
            playDeliver();
            var nextIdx2d = (currentIndex + 1) % destinations.length;
            for (var k2 = 0; k2 < destinations.length; k2 += 1) {
              var cand2 = (currentIndex + 1 + k2) % destinations.length;
              if (visitedPlanets.indexOf(cand2) < 0) { nextIdx2d = cand2; break; }
            }
            selectedIndex = nextIdx2d;
            showToast(isNewPlanet2d
              ? 'Посылка вручена ' + destinations[currentIndex].resident + '! +35 ✦ (' + visitedPlanets.length + '/' + destinations.length + ' планет).'
              : 'Повторная доставка! +20 ✦. До финала остались непосещённые планеты.');
          }

          // Возвращаем игрока в космос сразу после вручения посылки.
          // Дальше он сам управляет ракетой клавишами W/A/D/S — без автопилота.
          mode = 'space';
          activeCity = null;
          cityCanvas.style.display = 'none';
          renderer.domElement.style.visibility = 'visible';
          spaceGroup.visible = true;
          scene.background = spaceColor;
          scene.fog = null;
          planetViews.forEach(function (view, index) {
            view.group.position.copy(view.home);
            view.group.scale.setScalar(1);
            view.group.visible = true;
            view.group.rotation.set(0, view.baseRotation + index * 0.3, 0);
          });
          // Ракета стартует на безопасной дистанции от посещённой планеты и смотрит на следующую.
          var departure = planetViews[currentIndex].home;
          var nextTarget = planetViews[selectedIndex].home;
          ship.group.visible = true;
          ship.group.position.set(departure.x, 0, departure.z + 4.8);
          starField.position.copy(ship.group.position);
          rocketHeading = Math.atan2(nextTarget.x - ship.group.position.x, nextTarget.z - ship.group.position.z);
          rocketSpeed = 0;
          rocketBoosting = false;
          landingCooldown = 2.5;
          ship.group.rotation.set(0, rocketHeading, 0);
          keys.clear();
          refreshUpgradeUI();
          updateHud();
        }
      }
    }

    function deliverParcel() {
      if (mode !== 'city' || deliveryComplete || cityHandoff) return;
      if (!nearRecipient) {
        showToast('Подойди к жителю с жёлтой меткой.');
        return;
      }
      cityHandoff = { time: 0, duration: 0.85 };
      showToast('Вручаю посылку…');
      updateHud();
    }

    function updateHud() {
      var progressCount = Math.min(deliveries, destinations.length);
      progressText.textContent = progressCount + ' из ' + destinations.length + ' доставок';
      var dotsContainer = document.querySelector('.dots');
      if (dotsContainer && dotsContainer.children.length !== destinations.length) {
        dotsContainer.innerHTML = '';
        for (var d = 0; d < destinations.length; d += 1) {
          var newDot = document.createElement('span');
          newDot.className = 'dot';
          dotsContainer.appendChild(newDot);
        }
      }
      Array.prototype.forEach.call(document.querySelectorAll('.dot'), function (dot, index) {
        dot.classList.toggle('done', index < progressCount);
      });
      var fuelPercent = Math.round(fuel / maxFuel() * 100);
      chargeText.textContent = fuelPercent + '%';
      chargeBar.style.width = fuelPercent + '%';
      chargeBar.style.background = fuelPercent < 35 ? 'linear-gradient(90deg,#ff8b77,#ffca78)' : 'linear-gradient(90deg,#70e8d5,#98f18d)';
      refreshUpgradeUI();
      planetText.textContent = destinations[mode === 'city' ? currentIndex : selectedIndex].planet;
      var controls = document.querySelector('.controls');
      var controlMode = mode === 'city' ? 'city-' + viewMode : 'space';
      if (controls.dataset.mode !== controlMode) {
        controls.dataset.mode = controlMode;
        controls.innerHTML = mode === 'city'
          ? (viewMode === 'first'
            ? '<span class="control-group"><span class="key">A</span><span class="key">D</span></span><span class="keyboard-help">ходить</span><span class="control-group"><span class="key">W</span><span class="key">S</span></span><span class="keyboard-help">вперёд / назад</span><span class="control-group"><span class="key">SPACE</span></span><span class="keyboard-help">прыгать</span><span class="control-group"><span class="key">E</span></span><span class="keyboard-help">вручить</span><span class="control-group"><span class="key">V</span></span><span class="keyboard-help">сменить вид</span>'
            : '<span class="control-group"><span class="key">A</span><span class="key">D</span></span><span class="keyboard-help">ходить</span><span class="control-group"><span class="key">SPACE</span></span><span class="keyboard-help">прыгать</span><span class="control-group"><span class="key">E</span></span><span class="keyboard-help">вручить</span><span class="control-group"><span class="key">V</span></span><span class="keyboard-help">сменить вид</span><span class="control-group"><span class="key">N</span></span><span class="keyboard-help">следующий рейс</span>')
          : '<span class="control-group"><span class="key">W</span><span class="key">S</span></span><span class="keyboard-help">газ / тормоз</span><span class="control-group"><span class="key">A</span><span class="key">D</span></span><span class="keyboard-help">поворот</span><span class="control-group"><span class="key">SPACE</span><span class="key">SHIFT</span></span><span class="keyboard-help">турбо</span>';
      }
      if (mode === 'space') {
        eyebrow.textContent = 'Выбери планету • ' + (selectedIndex + 1) + ' из ' + destinations.length;
        objectiveText.textContent = gameCompleted ? '🏆 Игра пройдена! Зажми C (или «⬇️ Вниз»), чтобы найти секретный город под галактикой!' : 'Посети все 13 планет (' + visitedPlanets.length + '/13). В космосе избегай красных астероидов и собирай зелёные ячейки.';
        distanceText.textContent = destinations[selectedIndex].planet + ' • ' + destinations[selectedIndex].city + ' • W/S — скорость • A/D — курс • подлети для посадки';
      } else if (mode === 'travel') {
        eyebrow.textContent = 'Межпланетный перелёт';
        objectiveText.textContent = 'Летим на «' + destinations[currentIndex].planet + '»…';
        distanceText.textContent = 'Прибытие в город через несколько секунд';
      } else if (cityHandoff) {
        eyebrow.textContent = 'Астро-7 • ' + destinations[currentIndex].planet;
        objectiveText.textContent = 'Передаю посылку жителю ' + destinations[currentIndex].resident + '…';
        distanceText.textContent = 'Житель забирает коробку';
      } else if (!deliveryComplete) {
        eyebrow.textContent = 'Астро-7 • ' + destinations[currentIndex].planet;
        objectiveText.textContent = nearRecipient
          ? 'Дом №' + activeCity.targetHouseNumber + ': житель ' + destinations[currentIndex].resident + ' ждёт! Нажми E, чтобы вручить посылку.'
          : 'Иди по тротуару к дому №' + activeCity.targetHouseNumber + ' к жителю ' + destinations[currentIndex].resident + '.';
        distanceText.textContent = nearRecipient
          ? 'У дома №' + activeCity.targetHouseNumber + ' • E — вручить'
          : 'До дома №' + activeCity.targetHouseNumber + ': ' + Math.max(0, Math.round(Math.abs(activeCity.player.x - activeCity.recipient.x) / 10)) + ' м • ' + (viewMode === 'first' ? 'A/D — ходить, W/S — вперёд/назад, Пробел — прыгать' : 'A/D — ходить');
      } else if (deliveries >= destinations.length) {
        eyebrow.textContent = 'Маршрут завершён';
        objectiveText.textContent = 'Все жители получили свои посылки!';
        distanceText.textContent = destinations.length + ' планет • ' + destinations.length + ' счастливых жителей';
      } else {
        eyebrow.textContent = 'Доставка завершена • ' + deliveries + ' из ' + destinations.length;
        objectiveText.textContent = 'Посылка вручена! Нажми N, чтобы лететь на следующую планету.';
        distanceText.textContent = 'Следующий город: ' + destinations[selectedIndex].city;
      }
      if (touchLaunch) {
        if (mode === 'space') {
          touchLaunch.textContent = 'ЛЕТЕТЬ · N';
          touchLaunch.disabled = false;
        } else if (mode === 'travel') {
          touchLaunch.textContent = 'ПОЛЁТ…';
          touchLaunch.disabled = true;
        } else if (cityHandoff) {
          touchLaunch.textContent = 'ВРУЧАЮ…';
          touchLaunch.disabled = true;
        } else if (!deliveryComplete) {
          touchLaunch.textContent = nearRecipient ? 'E · ВРУЧИТЬ' : 'A/D · ХОДИТЬ';
          touchLaunch.disabled = !nearRecipient;
        } else if (deliveries >= destinations.length) {
          touchLaunch.textContent = 'ГОТОВО';
          touchLaunch.disabled = true;
        } else {
          touchLaunch.textContent = 'СЛЕДУЮЩАЯ · N';
          touchLaunch.disabled = false;
        }
      }
    }

    function resetGame() {
      mode = 'space';
      selectedIndex = 0;
      currentIndex = 0;
      deliveries = 0;
      visitedPlanets = [];
      rocketAltitude = 0;
      diveButtonHeld = false;
      diveLockWarned = false;
      if (secretCityGroup) secretCityGroup.visible = false;
      var part2ElReset = document.getElementById('part2Overlay');
      if (part2ElReset) part2ElReset.style.display = 'none';
      fuel = maxFuel();
      lowFuelWarned = false;
      emptyFuelWarned = false;
      runCredits = 0;
      scoreBonus = 0;
      pickupCount = 0;
      hazardHits = 0;
      hazardHitCooldown = 0;
      spacePickups.forEach(function (pk) { pk.active = true; pk.mesh.visible = true; });
      deliveryComplete = false;
      nearRecipient = false;
      cityHandoff = null;
      travelTime = 0;
      activeCity = null;
      cityCanvas.style.display = 'none';
      renderer.domElement.style.visibility = 'visible';
      city3dViews.forEach(function (v) { if (v) v.group.visible = false; });
      activeCity3d = null;
      scene.background = spaceColor;
      scene.fog = null;
      spaceGroup.visible = true;
      camera.position.copy(spaceCameraPosition);
      camera.lookAt(0, 0.2, 0);
      planetViews.forEach(function (view, index) {
        view.group.visible = true;
        view.group.position.copy(view.home);
        view.group.scale.setScalar(1);
        view.group.rotation.set(0, view.baseRotation + index * 0.3, 0);
      });
      ship.group.visible = true;
      landingCooldown = 0;
      if (cockpitOverlay) cockpitOverlay.style.display = 'none';
      ship.group.position.set(0, 0, 11.5);
      starField.position.copy(ship.group.position);
      rocketHeading = Math.PI;
      rocketSpeed = 0;
      rocketBoosting = false;
      ship.group.rotation.set(0, rocketHeading, 0);
      cityLives.forEach(function (city) {
        city.player.x = 130;
        city.player.jump = 0;
        city.player.vy = 0;
        city.recipient.received = false;
        city.recipient.wave = 0;
        city.npcs.forEach(function (npc) { npc.reset(); });
      });
      winPanel.classList.remove('show');
      winText.textContent = 'Доставляй посылки, копи кредиты и прокачивай корабль.';
      keys.clear();
      showToast('Ракета готова! W — газ, S — тормоз, A/D — поворот, Shift/Пробел — турбо.');
      updateHud();
    }


    // === Секретный город (Часть 2 — Продолжение следует) и кнопка нырка ===
    var diveBtn = document.createElement('button');
    diveBtn.id = 'diveBtn';
    diveBtn.type = 'button';
    diveBtn.style.cssText = 'position:fixed;right:18px;bottom:58px;z-index:12;padding:8px 13px;border-radius:999px;border:1px solid rgba(155,216,255,.35);background:rgba(14,26,48,.82);color:#d7ebff;font:700 12px system-ui,sans-serif;cursor:pointer;display:none;transition:transform .15s,border-color .2s,box-shadow .2s;';
    document.body.appendChild(diveBtn);

    function updateDiveBtnUI() {
      var showDive = mode === 'space' && !winPanel.classList.contains('show');
      diveBtn.style.display = showDive ? 'block' : 'none';
      if (!showDive) return;
      if (gameCompleted) {
        diveBtn.textContent = '⬇️ Секретный город (C)';
        diveBtn.style.borderColor = '#66f2c7';
        diveBtn.style.color = '#d9fff3';
        diveBtn.style.boxShadow = '0 0 18px rgba(102,242,199,.38)';
      } else {
        diveBtn.textContent = '🔒 Вниз (C) • ' + visitedPlanets.length + '/13';
        diveBtn.style.borderColor = 'rgba(255,255,255,.2)';
        diveBtn.style.color = 'rgba(220,235,255,.7)';
        diveBtn.style.boxShadow = 'none';
      }
    }

    diveBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); diveButtonHeld = true; });
    window.addEventListener('pointerup', function () { diveButtonHeld = false; });
    window.addEventListener('pointercancel', function () { diveButtonHeld = false; });

    var part2Overlay = document.createElement('div');
    part2Overlay.id = 'part2Overlay';
    part2Overlay.style.cssText = 'display:none;position:fixed;inset:0;z-index:30;background:radial-gradient(circle at center,rgba(20,12,48,.68),rgba(6,8,22,.92));align-items:center;justify-content:center;padding:20px;text-align:center;font-family:system-ui,sans-serif;color:#eef5ff;backdrop-filter:blur(6px);';
    part2Overlay.innerHTML = [
      '<div style="max-width:480px;padding:30px 28px;border-radius:24px;border:1px solid rgba(114,242,208,.45);background:rgba(12,18,40,.88);box-shadow:0 24px 64px rgba(0,0,0,.6);">',
      '<div id="part2Badge" style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(255,215,96,.18);border:1px solid rgba(255,215,96,.55);color:#ffe28a;font-weight:800;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:14px;">🏆 Ачивка: Тайна под звёздами</div>',
      '<h2 style="margin:0 0 8px;font-size:32px;letter-spacing:.04em;color:#7df7d8;">ЧАСТЬ 2</h2>',
      '<p style="margin:0 0 12px;font-size:20px;font-weight:700;color:#ffffff;">Продолжение следует…</p>',
      '<p id="part2Stats" style="margin:0 0 22px;font-size:14px;line-height:1.5;color:rgba(220,234,255,.82);">Ты нырнул под галактику и нашёл скрытый неоновый город!</p>',
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">',
      '<button id="part2BackBtn" type="button" style="padding:11px 18px;border-radius:999px;border:none;background:linear-gradient(135deg,#66f2c7,#57b6ff);color:#061224;font-weight:800;font-size:13px;cursor:pointer;">Вернуться в космос</button>',
      '<button id="part2RestartBtn" type="button" style="padding:11px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.08);color:#eef5ff;font-weight:700;font-size:13px;cursor:pointer;">Начать заново</button>',
      '</div></div>'
    ].join('');
    document.body.appendChild(part2Overlay);

    function buildSecretCity() {
      if (secretCityGroup) return;
      secretCityGroup = new THREE.Group();
      var ground = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ color: 0x0f1630, roughness: 0.9, metalness: 0.2 })
      );
      ground.rotation.x = -Math.PI / 2;
      secretCityGroup.add(ground);

      var road = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 120),
        new THREE.MeshStandardMaterial({ color: 0x1a2648, emissive: 0x164266, emissiveIntensity: 0.45 })
      );
      road.rotation.x = -Math.PI / 2;
      road.position.y = 0.03;
      secretCityGroup.add(road);

      for (var i = -5; i <= 5; i += 1) {
        var hLeft = 5 + ((i * 7 + 19) % 7);
        var hRight = 6 + ((i * 5 + 13) % 8);
        var matL = new THREE.MeshStandardMaterial({ color: 0x1d254a, emissive: 0x102a52, emissiveIntensity: 0.35 });
        var matR = new THREE.MeshStandardMaterial({ color: 0x261c4a, emissive: 0x3b185e, emissiveIntensity: 0.35 });
        var bL = new THREE.Mesh(new THREE.BoxGeometry(5, hLeft, 5), matL);
        bL.position.set(-9, hLeft / 2, i * 9);
        secretCityGroup.add(bL);
        var bR = new THREE.Mesh(new THREE.BoxGeometry(5, hRight, 5), matR);
        bR.position.set(9, hRight / 2, i * 9);
        secretCityGroup.add(bR);
        // Неоновая полоса на фасадах
        var strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 4.6), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x66f2c7 : 0xb280ff }));
        strip.position.set(-6.45, hLeft * 0.72, i * 9);
        secretCityGroup.add(strip);
      }

      secretPortalRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.6, 0.28, 16, 48),
        new THREE.MeshBasicMaterial({ color: 0x66f2c7 })
      );
      secretPortalRing.position.set(0, 5.2, -26);
      secretCityGroup.add(secretPortalRing);

      var portalCore = new THREE.Mesh(
        new THREE.CircleGeometry(4.3, 36),
        new THREE.MeshBasicMaterial({ color: 0x57b6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
      );
      portalCore.position.set(0, 5.2, -26.05);
      secretCityGroup.add(portalCore);

      var secretLight = new THREE.PointLight(0x66f2c7, 2.5, 45);
      secretLight.position.set(0, 6, -18);
      secretCityGroup.add(secretLight);

      scene.add(secretCityGroup);
    }

    function enterSecretCity() {
      buildSecretCity();
      mode = 'secret';
      secretTimer = 0;
      diveButtonHeld = false;
      rocketSpeed = 0;
      rocketBoosting = false;
      if (cockpitOverlay) cockpitOverlay.style.display = 'none';
      var flash = document.getElementById('atmosphereFlash');
      if (flash) {
        flash.style.opacity = '0.9';
        setTimeout(function () { flash.style.opacity = '0'; }, 350);
      }
      var speedLabel = document.getElementById('rocketSpeedLabel');
      if (speedLabel) speedLabel.style.display = 'none';
      diveBtn.style.display = 'none';
      spaceGroup.visible = false;
      city3dViews.forEach(function (v) { if (v) v.group.visible = false; });
      cityCanvas.style.display = 'none';
      renderer.domElement.style.visibility = 'visible';
      scene.background = new THREE.Color(0x0b1026);
      scene.fog = new THREE.Fog(0x0b1026, 20, 95);
      secretCityGroup.visible = true;
      camera.position.set(0, 4.2, 12);
      camera.lookAt(0, 4.2, -26);
      var firstTimeSecret = !secretFound;
      secretFound = true;
      if (firstTimeSecret) {
        credits += 100;
        runCredits += 100;
      }
      saveProgress();
      playWin();
      showToast(firstTimeSecret ? '🏆 Ачивка открыта: «Тайна под звёздами»! +100 ✦' : 'Секретный город — Часть 2!');
      var statsEl = document.getElementById('part2Stats');
      if (statsEl) {
        statsEl.textContent = 'Ты нырнул под галактику и нашёл скрытый неоновый город!'
          + (firstTimeSecret ? ' Бонус за первую находку: +100 ✦.' : '')
          + ' Всего кредитов: ' + credits + ' ✦.';
      }
      refreshUpgradeUI();
      setTimeout(function () {
        if (mode === 'secret') part2Overlay.style.display = 'flex';
      }, 900);
    }

    function updateSecretCity(dt, time) {
      secretTimer += dt;
      if (secretPortalRing) {
        secretPortalRing.rotation.z += dt * 0.7;
        secretPortalRing.scale.setScalar(1 + Math.sin(time * 2.2) * 0.04);
      }
      camera.position.x = Math.sin(time * 0.35) * 1.4;
      camera.position.y = 4.2 + Math.sin(time * 0.6) * 0.25;
      camera.position.z = Math.max(-4, 12 - secretTimer * 2.2);
      camera.lookAt(0, 4.5, -26);
    }

    document.getElementById('part2BackBtn').addEventListener('click', function () {
      part2Overlay.style.display = 'none';
      if (secretCityGroup) secretCityGroup.visible = false;
      mode = 'space';
      spaceGroup.visible = true;
      scene.background = spaceColor;
      scene.fog = null;
      rocketAltitude = 0;
      ship.group.position.set(0, 0, 11.5);
      ship.group.rotation.set(0, Math.PI, 0);
      rocketHeading = Math.PI;
      rocketSpeed = 0;
      starField.position.copy(ship.group.position);
      updateHud();
    });

    document.getElementById('part2RestartBtn').addEventListener('click', function () {
      part2Overlay.style.display = 'none';
      resetGame();
    });


    // === Скрытая админка создателя (только для владельца) ===
    // Вход: Ctrl+Shift+A или 5 быстрых кликов по иконке ✦ в левом верхнем углу.
    // Чтобы сменить пароль, поменяй строку ниже:
    var ADMIN_PASS_HASH = 'f29ca78bbcb831b3fae6f62ecc3ef4b245d2cabad080842f62b0ba00efef0564';
    async function hashAdminPass(str) {
      var data = new TextEncoder().encode(str);
      var buf = await window.crypto.subtle.digest('SHA-256', data);
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('00' + b.toString(16)).slice(-2);
      }).join('');
    }

    var adminPanel = document.createElement('div');
    adminPanel.id = 'creatorAdminPanel';
    adminPanel.style.cssText = 'display:none;position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:50;width:min(360px,92vw);max-height:86vh;overflow-y:auto;padding:18px;border-radius:18px;border:1px solid rgba(255,214,102,.55);background:rgba(10,16,34,.96);box-shadow:0 24px 60px rgba(0,0,0,.72);color:#eef5ff;font-family:system-ui,sans-serif;';
    var planetOpts = destinations.map(function (d, idx) {
      return '<option value="' + idx + '">' + (idx + 1) + '. ' + d.planet + ' (' + d.city + ')</option>';
    }).join('');
    adminPanel.innerHTML = [
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">',
      '<strong style="font-size:15px;color:#ffe28a;">👑 Админка создателя</strong>',
      '<button id="admClose" type="button" style="border:none;background:rgba(255,255,255,.1);color:#fff;border-radius:8px;width:28px;height:28px;cursor:pointer;font-size:16px;">×</button>',
      '</div>',
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">',
      '<button id="admCred500" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(114,242,208,.4);background:rgba(114,242,208,.12);color:#caffef;font-weight:700;font-size:12px;cursor:pointer;">+500 ✦</button>',
      '<button id="admCred2000" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(255,214,102,.45);background:rgba(255,214,102,.15);color:#ffe9a8;font-weight:700;font-size:12px;cursor:pointer;">+2000 ✦</button>',
      '<button id="admInfFuel" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#eef5ff;font-weight:700;font-size:12px;cursor:pointer;">Топливо ∞: ВЫКЛ</button>',
      '<button id="admSuperSpd" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#eef5ff;font-weight:700;font-size:12px;cursor:pointer;">Скорость x2.5: ВЫКЛ</button>',
      '<button id="admAllSkins" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(186,130,255,.45);background:rgba(186,130,255,.15);color:#ebd8ff;font-weight:700;font-size:12px;cursor:pointer;">Все скины</button>',
      '<button id="admFullFuel" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(114,242,208,.4);background:rgba(114,242,208,.12);color:#caffef;font-weight:700;font-size:12px;cursor:pointer;">Бак 100%</button>',
      '<button id="admBeatGame" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(102,242,199,.45);background:rgba(102,242,199,.16);color:#d7fff3;font-weight:700;font-size:12px;cursor:pointer;">Пройти игру (13/13)</button>',
      '<button id="admSecretCity" type="button" style="padding:8px;border-radius:10px;border:1px solid rgba(87,182,255,.5);background:rgba(87,182,255,.18);color:#d4eeff;font-weight:700;font-size:12px;cursor:pointer;">Секретный город</button>',
      '</div>',
      '<div style="display:flex;gap:6px;margin-bottom:10px;">',
      '<select id="admPlanetSel" style="flex:1;padding:7px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0c1428;color:#eef5ff;font-size:12px;">' + planetOpts + '</select>',
      '<button id="admTpBtn" type="button" style="padding:7px 12px;border-radius:10px;border:none;background:#57b6ff;color:#061224;font-weight:800;font-size:12px;cursor:pointer;">ТП</button>',
      '</div>',
      '<div style="display:flex;gap:8px;">',
      '<button id="admResetWin" type="button" style="flex:1;padding:7px;border-radius:10px;border:1px solid rgba(255,130,130,.38);background:rgba(255,100,100,.12);color:#ffc6c6;font-size:11px;font-weight:700;cursor:pointer;">Сбросить финал</button>',
      '<button id="admLock" type="button" style="flex:1;padding:7px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#ccd8ee;font-size:11px;font-weight:700;cursor:pointer;">Заблокировать</button>',
      '</div>'
    ].join('');
    document.body.appendChild(adminPanel);

    var adminToggleBtn = document.createElement('button');
    adminToggleBtn.id = 'adminToggleBtn';
    adminToggleBtn.type = 'button';
    adminToggleBtn.textContent = '👑 Админка';
    adminToggleBtn.style.cssText = 'padding:8px 13px;border-radius:999px;border:1px solid rgba(255,214,102,.42);background:rgba(14,22,42,.86);color:#ffe69a;font:700 12px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35);';
    adminToggleBtn.addEventListener('click', function () { openCreatorAdmin(); });
    var rightStackEl = document.querySelector('.right-stack');
    if (rightStackEl) rightStackEl.appendChild(adminToggleBtn);
    else document.body.appendChild(adminToggleBtn);

    // === Кнопка установки приложения (PWA) в 1 клик ===
    var deferredInstallPrompt = null;
    var installAppBtn = document.createElement('button');
    installAppBtn.id = 'installAppBtn';
    installAppBtn.type = 'button';
    installAppBtn.textContent = '📲 Установить';
    installAppBtn.style.cssText = 'padding:8px 13px;border-radius:999px;border:1px solid rgba(102,242,199,.45);background:rgba(14,34,42,.88);color:#caffef;font:700 12px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35);';
    var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    if (isStandalone) installAppBtn.style.display = 'none';

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (!isStandalone) installAppBtn.style.display = 'block';
    });
    window.addEventListener('appinstalled', function () {
      deferredInstallPrompt = null;
      installAppBtn.style.display = 'none';
      showToast('✅ Игра установлена как приложение!');
    });
    installAppBtn.addEventListener('click', function () {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            installAppBtn.style.display = 'none';
          }
          deferredInstallPrompt = null;
        }).catch(function () {});
      } else {
        var ua = (navigator.userAgent || '').toLowerCase();
        if (ua.indexOf('firefox') >= 0 && ua.indexOf('android') < 0) {
          showToast('В Firefox на ПК нет установки PWA — открой ссылку в Edge или Chrome и нажми «📲 Установить».');
        } else {
          showToast('Открой меню браузера → «Установить приложение» / «На экран Домой».');
        }
      }
    });
    if (rightStackEl) rightStackEl.appendChild(installAppBtn);
    else document.body.appendChild(installAppBtn);


    function openCreatorAdmin() {
      if (adminPanel.style.display === 'block') {
        adminPanel.style.display = 'none';
        return;
      }
      var pass = window.prompt('Пароль создателя:');
      if (pass === null) return;
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        hashAdminPass(pass).then(function (digest) {
          if (digest === ADMIN_PASS_HASH) {
            adminUnlocked = true;
            adminPanel.style.display = 'block';
            showToast('👑 Админка создателя открыта');
          } else {
            showToast('Неверный пароль.');
          }
        }).catch(function () { showToast('Ошибка проверки пароля.'); });
      } else {
        showToast('Открой игру по https:// (GitHub Pages), чтобы проверить пароль.');
      }
    }

    window.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyA') {
        e.preventDefault();
        openCreatorAdmin();
      }
    });

    var brandMarkEl = document.querySelector('.brand-mark');
    if (brandMarkEl) {
      var tapCount = 0;
      var tapTimer = null;
      brandMarkEl.style.cursor = 'pointer';
      brandMarkEl.addEventListener('click', function () {
        tapCount += 1;
        clearTimeout(tapTimer);
        if (tapCount >= 5) {
          tapCount = 0;
          openCreatorAdmin();
        } else {
          tapTimer = setTimeout(function () { tapCount = 0; }, 2200);
        }
      });
    }

    document.getElementById('admClose').addEventListener('click', function () { adminPanel.style.display = 'none'; });
    document.getElementById('admCred500').addEventListener('click', function () { credits += 500; saveProgress(); refreshUpgradeUI(); showToast('👑 +500 ✦'); });
    document.getElementById('admCred2000').addEventListener('click', function () { credits += 2000; saveProgress(); refreshUpgradeUI(); showToast('👑 +2000 ✦'); });
    document.getElementById('admFullFuel').addEventListener('click', function () { fuel = maxFuel(); updateHud(); showToast('👑 Топливо 100%'); });
    document.getElementById('admInfFuel').addEventListener('click', function (e) {
      adminInfFuel = !adminInfFuel;
      if (adminInfFuel) fuel = maxFuel();
      e.target.textContent = 'Топливо ∞: ' + (adminInfFuel ? 'ВКЛ' : 'ВЫКЛ');
      e.target.style.borderColor = adminInfFuel ? '#66f2c7' : 'rgba(255,255,255,.22)';
      updateHud();
    });
    document.getElementById('admSuperSpd').addEventListener('click', function (e) {
      adminSuperSpeed = !adminSuperSpeed;
      e.target.textContent = 'Скорость x2.5: ' + (adminSuperSpeed ? 'ВКЛ' : 'ВЫКЛ');
      e.target.style.borderColor = adminSuperSpeed ? '#ffe28a' : 'rgba(255,255,255,.22)';
    });
    document.getElementById('admAllSkins').addEventListener('click', function () {
      if (typeof shipSkins !== 'undefined' && Array.isArray(shipSkins)) {
        shipSkins.forEach(function (s) { if (ownedSkins.indexOf(s.id) < 0) ownedSkins.push(s.id); });
      } else {
        ['classic', 'neon', 'gold', 'amethyst', 'ruby'].forEach(function (id) { if (ownedSkins.indexOf(id) < 0) ownedSkins.push(id); });
      }
      saveProgress();
      refreshUpgradeUI();
      showToast('👑 Все скины открыты!');
    });
    document.getElementById('admBeatGame').addEventListener('click', function () {
      visitedPlanets = destinations.map(function (_, i) { return i; });
      deliveries = destinations.length;
      gameCompleted = true;
      saveProgress();
      updateHud();
      if (typeof updateDiveBtnUI === 'function') updateDiveBtnUI();
      showToast('👑 Игра отмечена пройденной! Секретный город открыт.');
    });
    document.getElementById('admSecretCity').addEventListener('click', function () {
      adminPanel.style.display = 'none';
      gameCompleted = true;
      saveProgress();
      enterSecretCity();
    });
    document.getElementById('admTpBtn').addEventListener('click', function () {
      var idx = Number(document.getElementById('admPlanetSel').value) || 0;
      adminPanel.style.display = 'none';
      selectedIndex = idx;
      currentIndex = idx;
      if (secretCityGroup) secretCityGroup.visible = false;
      var p2 = document.getElementById('part2Overlay');
      if (p2) p2.style.display = 'none';
      startFlight();
      showToast('👑 Телепорт на «' + destinations[idx].planet + '»');
    });
    document.getElementById('admResetWin').addEventListener('click', function () {
      gameCompleted = false;
      secretFound = false;
      visitedPlanets = [];
      deliveries = 0;
      saveProgress();
      updateHud();
      if (typeof updateDiveBtnUI === 'function') updateDiveBtnUI();
      showToast('👑 Финал и секрет сброшены.');
    });
    document.getElementById('admLock').addEventListener('click', function () {
      adminUnlocked = false;
      adminPanel.style.display = 'none';
      showToast('Админка заблокирована.');
    });

    function loadProgress() {
      try {
        var saved = JSON.parse(window.localStorage.getItem(saveKey) || '{}');
        credits = Math.max(0, Math.floor(Number(saved.credits) || 0));
        Object.keys(upgrades).forEach(function (key) {
          var level = Math.floor(Number(saved.upgrades && saved.upgrades[key]) || 0);
          upgrades[key] = THREE.MathUtils.clamp(level, 0, upgradePrices[key].length);
        });
        if (Array.isArray(saved.ownedSkins)) {
          ownedSkins = saved.ownedSkins.filter(function (id) { return typeof id === 'string'; });
          if (ownedSkins.indexOf('classic') < 0) ownedSkins.push('classic');
        }
        if (saved.gameCompleted === true) gameCompleted = true;
        if (saved.secretFound === true) secretFound = true;
        if (typeof saved.activeSkinId === 'string' && ownedSkins.indexOf(saved.activeSkinId) >= 0) {
          activeSkinId = saved.activeSkinId;
        }
        if (Array.isArray(saved.cityVariationSteps)) {
          saved.cityVariationSteps.forEach(function (step, index) {
            if (index >= cityVariationSteps.length) return;
            var value = Math.floor(Number(step));
            cityVariationSteps[index] = isFinite(value) ? ((value % 20) + 20) % 20 : index;
          });
        }
      } catch (error) {
        credits = 0;
        upgrades = { engine: 0, boots: 0, tank: 0 };
        cityVariationSteps = destinations.map(function (_, i) { return i % 20; });
      }
    }

    function saveProgress() {
      try {
        window.localStorage.setItem(saveKey, JSON.stringify({ credits: credits, upgrades: upgrades, cityVariationSteps: cityVariationSteps, ownedSkins: ownedSkins, activeSkinId: activeSkinId, gameCompleted: gameCompleted, secretFound: secretFound }));
      } catch (error) {
        // Keep the game playable if browser storage is disabled.
      }
    }

    function maxFuel() { return 100 + upgrades.tank * 20; }

    function refreshUpgradeUI() {
      if (typeof renderSkinsUI === 'function') renderSkinsUI();
      creditsText.textContent = String(credits);
      creditsPill.textContent = credits + ' ✦';
      upgradeButtons.forEach(function (button) {
        var key = button.getAttribute('data-upgrade');
        var level = upgrades[key];
        var prices = upgradePrices[key];
        var price = prices[level];
        button.querySelector('.upgrade-level').textContent = 'Ур. ' + level + '/' + prices.length;
        button.querySelector('.upgrade-price').textContent = price === undefined ? 'МАКС' : price + ' ✦';
        button.disabled = price === undefined || credits < price;
      });
    }

    function setUpgradePanel(open) {
      upgradePanel.classList.toggle('show', open);
      upgradePanel.setAttribute('aria-hidden', String(!open));
      upgradeToggle.setAttribute('aria-expanded', String(open));
    }

    function buyUpgrade(key) {
      var prices = upgradePrices[key];
      if (!prices) return;
      var price = prices[upgrades[key]];
      if (price === undefined || credits < price) return;
      credits -= price;
      upgrades[key] += 1;
      if (key === 'tank') fuel = Math.min(maxFuel(), fuel + 20);
      playClick();
      saveProgress();
      refreshUpgradeUI();
      updateHud();
      showToast(upgradeNames[key] + ' прокачан! Уровень ' + upgrades[key]);
    }

    function showToast(message) {
      toast.textContent = message;
      toast.classList.add('show');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () { toast.classList.remove('show'); }, 2200);
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      resizeCityCanvas();
    }

    function resizeCityCanvas() {
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      cityCanvas.width = Math.round(window.innerWidth * ratio);
      cityCanvas.height = Math.round(window.innerHeight * ratio);
    }

    function createPlanet(destination, index) {
      var group = new THREE.Group();
      var home = [
        new THREE.Vector3(-9.5, 1.05, -5),
        new THREE.Vector3(0, 1.65, -9),
        new THREE.Vector3(9.5, 1.05, -5),
        new THREE.Vector3(-5.5, -0.8, 0.5),
        new THREE.Vector3(5.5, -0.8, 0.5),
        new THREE.Vector3(-34, 1.2, -46),
        new THREE.Vector3(38, -0.4, -52),
        new THREE.Vector3(-48, 0.2, 24),
        new THREE.Vector3(48, 0.8, 28),
        new THREE.Vector3(0, 1.5, -145),
        new THREE.Vector3(-135, -0.5, -95),
        new THREE.Vector3(140, 1.2, -88),
        new THREE.Vector3(0, 0.5, 150)
      ][index];
      group.position.copy(home);
      var base = new THREE.Mesh(new THREE.SphereGeometry(1.2, 40, 28), new THREE.MeshStandardMaterial({ color: destination.sea, roughness: 0.76, metalness: 0.08 }));
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
      var landMaterial = new THREE.MeshStandardMaterial({ color: destination.ground, roughness: 0.9 });
      [
        [0.25, 0.89, 0.38, 0.42, 0.12, 0.24],
        [-0.66, 0.48, 0.36, 0.35, 0.1, 0.22],
        [0.67, -0.12, 0.73, 0.31, 0.1, 0.19],
        [-0.5, -0.52, 0.68, 0.38, 0.1, 0.2]
      ].forEach(function (spec) {
        var normal = new THREE.Vector3(spec[0], spec[1], spec[2]).normalize();
        var patch = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), landMaterial);
        patch.position.copy(normal).multiplyScalar(1.13);
        patch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
        patch.scale.set(spec[3], spec[4], spec[5]);
        group.add(patch);
      });
      var clouds = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.025, 5, 64), new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.28 }));
      clouds.rotation.x = Math.PI / 2.8;
      group.add(clouds);
      var orbit = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.012, 5, 80), new THREE.MeshBasicMaterial({ color: 0xa9c7e8, transparent: true, opacity: 0.38 }));
      orbit.rotation.x = Math.PI / 2;
      group.add(orbit);
      var selection = new THREE.Mesh(new THREE.TorusGeometry(1.84, 0.045, 8, 72), new THREE.MeshBasicMaterial({ color: 0xffe09a, transparent: true, opacity: 0.9 }));
      selection.rotation.x = Math.PI / 2;
      selection.visible = false;
      group.add(selection);
      var label = makeLabel(destination.planet, 0xffe09a);
      label.position.set(0, 1.86, 0);
      label.scale.set(1.75, 0.45, 1);
      group.add(label);
      var cityLabel = makeLabel(destination.city, 0xb7d9ee);
      cityLabel.position.set(0, -1.72, 0);
      cityLabel.scale.set(2.55, 0.42, 1);
      group.add(cityLabel);
      return { group: group, selection: selection, orbit: orbit, label: label, home: home, baseRotation: (index - 1) * 0.24 };
    }

    function createCityLife(destination, index) {
      var targetHouseIndex = 1;
      var housePositions = [500, 1120, 1780, 2440, 3100, 3760];
      function makeNpc(type, x, minX, maxX, speed, name, color, appearance) {
        var npc = {
          type: type, x: x, startX: x, minX: minX, maxX: maxX, speed: speed,
          name: name, color: color, appearance: appearance || 0, direction: 1, phase: 0, watering: 0,
          reset: function () { npc.x = npc.startX; npc.direction = 1; npc.phase = 0; npc.watering = 0; },
          update: function (dt) {
            npc.phase += dt;
            if (npc.type === 'walker' || npc.type === 'child') {
              npc.x += npc.direction * npc.speed * dt;
              if (npc.x >= npc.maxX) { npc.x = npc.maxX; npc.direction = -1; }
              if (npc.x <= npc.minX) { npc.x = npc.minX; npc.direction = 1; }
            }
            if (npc.type === 'gardener') npc.watering += dt;
          }
        };
        return npc;
      }
      return {
        planet: destination.planet,
        city: destination.city,
        index: index,
        variationStep: cityVariationSteps[index],
        targetHouseNumber: targetHouseIndex + 1,
        worldWidth: 4100,
        groundY: 522,
        cameraX: 0,
        player: { x: 130, jump: 0, vy: 0, facing: 1, walkPhase: 0 },
        recipient: { x: housePositions[targetHouseIndex] + 200, name: destination.resident, color: destination.roof, appearance: index, received: false, wave: 0 },
        houses: [
          { x: housePositions[0], number: 1, color: destination.roof, label: 'ДОМ 1', target: targetHouseIndex === 0, style: index % 6 },
          { x: housePositions[1], number: 2, color: 0x78b7d9, label: 'МАСТЕРСКАЯ', target: targetHouseIndex === 1, style: (index + 1) % 6 },
          { x: housePositions[2], number: 3, color: 0xf0a76b, label: 'ЛАВКА', target: targetHouseIndex === 2, style: (index + 2) % 6 },
          { x: housePositions[3], number: 4, color: 0x9c8cdb, label: 'ГОСТИНИЦА', target: targetHouseIndex === 3, style: (index + 3) % 6 },
          { x: housePositions[4], number: 5, color: 0x7cb48a, label: 'ОБСЕРВАТОРИЯ', target: targetHouseIndex === 4, style: (index + 4) % 6 },
          { x: housePositions[5], number: 6, color: 0xd78ebc, label: 'ПОЧТОВАЯ СТАНЦИЯ', target: targetHouseIndex === 5, style: (index + 5) % 6 }
        ],
        trees: [270, 870, 1380, 2050, 2700, 3370, 4020],
        npcs: [
          makeNpc('walker', 930, 820, 1510, 88, 'ЭЛИ', 0xe2a1cf, 1),
          makeNpc('gardener', 1250, 1250, 1250, 0, 'САДОВНИК', 0x83b66f, 2),
          makeNpc('child', 1580, 1500, 1700, 105, 'МИК', 0xf2d477, 3),
          makeNpc('vendor', 1905, 1905, 1905, 0, 'ТОРГОВЕЦ', 0x83c1df, 4)
        ]
      };
    }

    function setDeliveryTarget(city, routeIndex) {
      var houseIndex = THREE.MathUtils.clamp(Math.floor(routeIndex), 1, city.houses.length - 1);
      city.targetHouseNumber = houseIndex + 1;
      city.recipient.x = city.houses[houseIndex].x + 200;
      city.houses.forEach(function (house, index) { house.target = index === houseIndex; });
    }

    function randomizeCityDetails(city) {
      city.variationStep = (city.variationStep + 1) % 20;
      cityVariationSteps[city.index] = city.variationStep;
      var houseOffset = city.variationStep % city.houses.length;
      city.houses.forEach(function (house, index) {
        house.style = (index + houseOffset) % city.houses.length;
      });
      var appearances = [0, 1, 2, 3, 4];
      var appearanceOffset = city.variationStep % appearances.length;
      appearances = appearances.slice(appearanceOffset).concat(appearances.slice(0, appearanceOffset));
      city.recipient.appearance = appearances[0];
      city.npcs.forEach(function (npc, index) { npc.appearance = appearances[index + 1]; });
      saveProgress();
    }

    function drawCityFrame() {
      var width = window.innerWidth;
      var height = window.innerHeight;
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      var scale = height / 720;
      var logicalWidth = width / scale;
      var ctx = cityContext;
      var city = activeCity;
      var player = city.player;
      var groundY = city.groundY;
      if (viewMode === 'first') groundY += 52 + player.jump * 0.24;
      var cameraFollow = viewMode === 'first' ? 0.45 : 0.34;
      var cameraMin = viewMode === 'first' ? -logicalWidth * cameraFollow : 0;
      var cameraX = THREE.MathUtils.clamp(player.x - logicalWidth * cameraFollow + (viewMode === 'first' ? firstPersonLook : 0), cameraMin, Math.max(0, city.worldWidth - logicalWidth));
      city.cameraX = cameraX;
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
      ctx.clearRect(0, 0, logicalWidth, 720);

      var sky = ctx.createLinearGradient(0, 0, 0, 500);
      sky.addColorStop(0, '#75c5ec');
      sky.addColorStop(0.56, '#c6e8ef');
      sky.addColorStop(1, '#f4e8c9');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, logicalWidth, 720);
      drawCloud(ctx, logicalWidth * 0.2 - cameraX * 0.1, 104, 1);
      drawCloud(ctx, logicalWidth * 0.66 - cameraX * 0.08, 154, 0.72);
      drawCloud(ctx, logicalWidth * 1.04 - cameraX * 0.12, 90, 0.84);

      var sunX = logicalWidth * 0.83;
      var sunY = 93;
      var sunGlow = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 90);
      sunGlow.addColorStop(0, 'rgba(255,234,168,.8)');
      sunGlow.addColorStop(1, 'rgba(255,234,168,0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath(); ctx.arc(sunX, sunY, 90, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe6a3';
      ctx.beginPath(); ctx.arc(sunX, sunY, 32, 0, Math.PI * 2); ctx.fill();

      drawHills(ctx, logicalWidth, cameraX);
      drawDistantTown(ctx, logicalWidth, cameraX);
      ctx.fillStyle = '#8dc184';
      ctx.fillRect(0, 430, logicalWidth, 290);

      ctx.save();
      ctx.translate(-cameraX, 0);
      drawCityGround(ctx, cameraX, logicalWidth, groundY, city.worldWidth);
      city.trees.forEach(function (x, index) { drawTree2D(ctx, x, groundY, index); });
      city.houses.forEach(function (house) { drawHouse2D(ctx, house, groundY); });
      drawLampPost(ctx, 890, groundY);
      drawLampPost(ctx, 1510, groundY);
      drawMarketStall(ctx, 1905, groundY);

      drawHuman2D(ctx, city.recipient.x, groundY - player.jump * 0, {
        name: city.recipient.name,
        color: city.recipient.color,
        variant: city.recipient.appearance,
        facing: -1,
        phase: city.recipient.wave,
        action: city.recipient.received ? 'celebrate' : 'wave',
        received: city.recipient.received
      });
      city.npcs.forEach(function (npc) {
        drawNpc2D(ctx, npc, groundY);
      });
      if (viewMode !== 'first') drawRobot2D(ctx, player.x, groundY - player.jump, player.facing, player.walkPhase, !deliveryComplete && !cityHandoff);
      if (cityHandoff) {
        var progress = THREE.MathUtils.clamp(cityHandoff.time / cityHandoff.duration, 0, 1);
        var parcelX = player.x + 24 + (city.recipient.x - player.x - 46) * progress;
        var parcelY = groundY - 99 - Math.sin(progress * Math.PI) * 42;
        drawParcel2D(ctx, parcelX, parcelY, colorFromHex(destinations[currentIndex].roof), 1);
      } else if (city.recipient.received) {
        drawParcel2D(ctx, city.recipient.x - 18, groundY - 94, colorFromHex(destinations[currentIndex].roof), 0.8);
      }
      drawRecipientMarker(ctx, city, groundY, nearRecipient, cityHandoff);
      drawForegroundFlowers(ctx, cameraX, logicalWidth, groundY);
      ctx.restore();

      if (viewMode === 'first') {
        var firstPersonMoving = keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD') || keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight');
        drawFirstPersonOverlay(ctx, logicalWidth, 720, player.walkPhase, firstPersonMoving, !deliveryComplete && !cityHandoff, destinations[currentIndex].roof);
      }

      drawCityCaption(ctx, logicalWidth, city);
    }

    function drawFirstPersonOverlay(ctx, width, height, time, moving, carrying, parcelColor) {
      var center = width / 2;
      var bob = Math.sin(time) * (moving ? 7 : 1.5);
      var vignette = ctx.createRadialGradient(center, height * 0.45, height * 0.12, center, height * 0.45, Math.max(width, height) * 0.72);
      vignette.addColorStop(0, 'rgba(7,18,30,0)');
      vignette.addColorStop(1, 'rgba(7,18,30,.28)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = '#1c3448';
      ctx.beginPath();
      ctx.moveTo(center - 20, height + 24); ctx.lineTo(center - 148, height + 24);
      ctx.lineTo(center - 112, height - 92 + bob); ctx.lineTo(center - 38, height - 68 + bob);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(center + 20, height + 24); ctx.lineTo(center + 148, height + 24);
      ctx.lineTo(center + 112, height - 92 + bob); ctx.lineTo(center + 38, height - 68 + bob);
      ctx.closePath(); ctx.fill();

      if (carrying) drawParcel2D(ctx, center, height - 151 + bob, colorFromHex(parcelColor), 1.4);

      function drawHand(handX, angle, thumbSide) {
        ctx.save();
        ctx.translate(handX, height - 103 + bob);
        ctx.rotate(angle);
        ctx.fillStyle = '#13283a';
        roundRect(ctx, -23, -28, 48, 47, 15); ctx.fill();
        ctx.fillStyle = '#dce9ee';
        roundRect(ctx, -21, -31, 42, 42, 14); ctx.fill();
        ctx.fillStyle = '#b8cbd4';
        for (var finger = 0; finger < 4; finger += 1) {
          roundRect(ctx, -19 + finger * 11, -43 - (finger === 1 || finger === 2 ? 3 : 0), 9, 22, 5); ctx.fill();
        }
        roundRect(ctx, thumbSide > 0 ? 14 : -25, -13, 11, 24, 6); ctx.fill();
        ctx.fillStyle = '#65dff0';
        roundRect(ctx, -8, 5, 16, 4, 2); ctx.fill();
        ctx.restore();
      }
      drawHand(center - 66, 0.28, 1);
      drawHand(center + 66, -0.28, -1);

      ctx.strokeStyle = 'rgba(244,251,255,.82)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(center - 10, height * 0.56); ctx.lineTo(center - 4, height * 0.56);
      ctx.moveTo(center + 4, height * 0.56); ctx.lineTo(center + 10, height * 0.56);
      ctx.moveTo(center, height * 0.56 - 10); ctx.lineTo(center, height * 0.56 - 4);
      ctx.moveTo(center, height * 0.56 + 4); ctx.lineTo(center, height * 0.56 + 10);
      ctx.stroke();
    }

    function drawCloud(ctx, x, y, size) {
      var cloudX = ((x % 1800) + 1800) % 1800;
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cloudX, y, 42 * size, 18 * size, 0, 0, Math.PI * 2);
      ctx.ellipse(cloudX + 34 * size, y - 11 * size, 28 * size, 21 * size, 0, 0, Math.PI * 2);
      ctx.ellipse(cloudX - 30 * size, y - 7 * size, 25 * size, 17 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawHills(ctx, width, cameraX) {
      ctx.save();
      ctx.translate(-cameraX * 0.18, 0);
      ctx.fillStyle = '#8ab8a0';
      ctx.beginPath();
      ctx.moveTo(0, 464);
      for (var x = 0; x < width + 500; x += 240) {
        ctx.quadraticCurveTo(x + 100, 376 + Math.sin(x * 0.01) * 19, x + 240, 462);
      }
      ctx.lineTo(width + 500, 530);
      ctx.lineTo(0, 530);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a8c99a';
      ctx.beginPath();
      ctx.moveTo(0, 478);
      for (var x2 = 0; x2 < width + 500; x2 += 290) {
        ctx.quadraticCurveTo(x2 + 140, 410 + Math.cos(x2 * 0.008) * 13, x2 + 290, 475);
      }
      ctx.lineTo(width + 500, 540);
      ctx.lineTo(0, 540);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawDistantTown(ctx, width, cameraX) {
      ctx.save();
      ctx.translate(-cameraX * 0.38, 0);
      for (var i = 0; i < 18; i += 1) {
        var x = i * 155 - 40;
        var height = 25 + (i * 37 % 55);
        ctx.fillStyle = i % 2 ? '#86acaa' : '#91b8b2';
        roundRect(ctx, x, 462 - height, 112, height, 10);
        ctx.fill();
        ctx.fillStyle = 'rgba(240,248,223,.62)';
        for (var j = 0; j < 4; j += 1) {
          ctx.fillRect(x + 14 + (j % 2) * 44, 474 - height + Math.floor(j / 2) * 20, 12, 9);
        }
        ctx.fillStyle = '#719998';
        ctx.beginPath(); ctx.arc(x + 56, 462 - height, 48, Math.PI, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    function drawCityGround(ctx, cameraX, width, groundY, worldWidth) {
      ctx.fillStyle = '#85b979';
      ctx.fillRect(cameraX - 30, 450, width + 80, 270);
      ctx.fillStyle = '#cbbf9d';
      ctx.fillRect(cameraX - 30, groundY - 4, width + 80, 77);
      ctx.fillStyle = '#efe1bd';
      ctx.fillRect(cameraX - 30, groundY + 2, width + 80, 7);
      var roadY = groundY + 70;
      var dashY = roadY + 60;
      var grassY = roadY + 77;
      ctx.fillStyle = '#76828a';
      ctx.fillRect(cameraX - 30, roadY, width + 80, Math.max(40, 720 - roadY));
      ctx.fillStyle = 'rgba(255,255,255,.15)';
      ctx.fillRect(cameraX - 30, roadY, width + 80, 4);
      ctx.fillStyle = '#f5d98b';
      var start = Math.floor(cameraX / 130) * 130;
      for (var x = start; x < cameraX + width + 150; x += 130) {
        ctx.fillRect(x, dashY, 58, 5);
      }
      ctx.fillStyle = '#6b9f62';
      ctx.fillRect(cameraX - 30, grassY, width + 80, Math.max(20, 720 - grassY));
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      var grassStart = Math.floor(cameraX / 43) * 43;
      for (var g = grassStart; g < cameraX + width + 50; g += 43) {
        ctx.beginPath();
        ctx.moveTo(g, grassY - 1);
        ctx.lineTo(g + 5, grassY - 12 - (g % 3) * 2);
        ctx.lineTo(g + 8, grassY - 1);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(100,122,122,.25)';
      ctx.lineWidth = 1;
      for (var tile = Math.floor(cameraX / 72) * 72; tile < cameraX + width + 72; tile += 72) {
        ctx.beginPath(); ctx.moveTo(tile, groundY + 12); ctx.lineTo(tile, 570); ctx.stroke();
      }
    }

    function drawHouse2D(ctx, house, groundY) {
      var x = house.x;
      var style = (house.style || 0) % 6;
      var width = style === 3 ? 166 : style === 4 ? 236 : style === 5 ? 190 : 216;
      var height = style === 3 ? 238 : style === 2 ? 178 : style === 4 ? 220 : style === 5 ? 164 : 195;
      var left = x - width / 2;
      var top = groundY - height;
      ctx.fillStyle = 'rgba(41,60,48,.2)';
      ctx.beginPath(); ctx.ellipse(x + 4, groundY + 2, width * 0.62, 18, 0, 0, Math.PI * 2); ctx.fill();
      var wall = ctx.createLinearGradient(left, top, left + width, groundY);
      wall.addColorStop(0, '#fff0d6');
      wall.addColorStop(1, '#e3c99f');
      ctx.fillStyle = wall;
      roundRect(ctx, left, top, width, height, style === 2 || style === 5 ? 28 : 12);
      ctx.fill();
      ctx.fillStyle = '#b48c6c';
      ctx.fillRect(left - 5, groundY - 12, width + 10, 15);
      ctx.fillStyle = colorFromHex(house.color);
      if (style === 0) {
        ctx.beginPath(); ctx.moveTo(left - 24, top + 12); ctx.lineTo(x, top - 88); ctx.lineTo(left + width + 24, top + 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.beginPath(); ctx.moveTo(left - 5, top + 8); ctx.lineTo(x, top - 76); ctx.lineTo(x + 4, top + 8); ctx.closePath(); ctx.fill();
      } else if (style === 1) {
        roundRect(ctx, left - 11, top - 24, width + 22, 30, 7); ctx.fill();
        ctx.fillStyle = '#d8eef0';
        for (var panel = 0; panel < 3; panel += 1) {
          roundRect(ctx, left + 25 + panel * 53, top - 18, 42, 13, 3); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,.3)';
        ctx.fillRect(left + 14, top + 11, width - 28, 7);
      } else if (style === 2) {
        ctx.beginPath(); ctx.arc(x, top + 66, width * 0.48, Math.PI, 0); ctx.lineTo(x + width * 0.48, top + 74); ctx.lineTo(x - width * 0.48, top + 74); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.24)';
        ctx.beginPath(); ctx.arc(x - 10, top + 63, width * 0.34, Math.PI, Math.PI * 1.5); ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = 7; ctx.stroke();
      } else if (style === 3) {
        ctx.beginPath(); ctx.moveTo(left - 12, top + 12); ctx.lineTo(x, top - 100); ctx.lineTo(left + width + 12, top + 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f7e7bd'; ctx.fillRect(x - 4, top - 78, 8, 34);
        ctx.fillStyle = 'rgba(255,255,255,.24)'; ctx.fillRect(left + 10, top + 12, 8, height - 24);
      } else if (style === 4) {
        ctx.beginPath(); ctx.moveTo(left - 16, top + 12); ctx.lineTo(left + width * 0.22, top - 48); ctx.lineTo(left + width * 0.78, top - 48); ctx.lineTo(left + width + 16, top + 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#dfd1b7'; ctx.fillRect(x + 54, top - 76, 18, 42);
        ctx.fillStyle = 'rgba(255,255,255,.26)'; ctx.fillRect(left + 18, top + 14, 10, height - 28);
      } else {
        roundRect(ctx, left - 8, top - 15, width + 16, 24, 10); ctx.fill();
        ctx.fillStyle = '#dcebf0';
        roundRect(ctx, left + 26, top - 9, 46, 12, 3); ctx.fill();
        roundRect(ctx, left + 82, top - 9, 46, 12, 3); ctx.fill();
        ctx.fillStyle = '#f7e7bd'; ctx.fillRect(x + 48, top - 48, 7, 34);
      }
      ctx.fillStyle = '#fff4d8';
      if (style !== 1 && style !== 2 && style !== 5) ctx.fillRect(left - 16, top + 5, width + 32, 12);
      ctx.fillStyle = '#87664e';
      roundRect(ctx, x - (style === 3 ? 22 : 25), groundY - 91, style === 3 ? 44 : 50, 79, 7);
      ctx.fill();
      ctx.fillStyle = '#ffd97f';
      ctx.beginPath(); ctx.arc(x + 12, groundY - 51, 3.5, 0, Math.PI * 2); ctx.fill();
      (style === 3 ? [-43, 43] : style === 5 ? [-48, 48] : [-66, 66]).forEach(function (offset) {
        ctx.fillStyle = '#9c7559';
        var windowY = style === 3 ? top + 82 : style === 4 ? top + 68 : style === 5 ? top + 42 : top + 55;
        roundRect(ctx, x + offset - 27, windowY, 54, 48, style === 2 || style === 5 ? 22 : 6);
        ctx.fill();
        ctx.fillStyle = '#8fd9e8';
        roundRect(ctx, x + offset - 22, windowY + 5, 44, 38, style === 2 || style === 5 ? 18 : 3);
        ctx.fill();
        ctx.strokeStyle = '#fff0d6';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x + offset, windowY + 5); ctx.lineTo(x + offset, windowY + 43); ctx.moveTo(x + offset - 22, windowY + 24); ctx.lineTo(x + offset + 22, windowY + 24); ctx.stroke();
        if (style === 0 || style === 2) {
          ctx.fillStyle = '#9a6a4e';
          roundRect(ctx, x + offset - 29, windowY + 46, 58, 9, 3); ctx.fill();
          for (var flower = 0; flower < 4; flower += 1) {
            ctx.fillStyle = ['#f17982', '#ffcf66', '#a68cf4', '#fff2a7'][flower];
            ctx.beginPath(); ctx.arc(x + offset - 20 + flower * 13, windowY + 44 - (flower % 2) * 7, 4, 0, Math.PI * 2); ctx.fill();
          }
        }
      });
      ctx.fillStyle = '#785743';
      roundRect(ctx, x - 57, top - 24, 114, 25, 7);
      ctx.fill();
      ctx.fillStyle = '#fff7df';
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(house.target ? 'ДОМ ' + house.number : house.label, x, top - 7);
      ctx.textAlign = 'start';
    }

    function drawTree2D(ctx, x, groundY, index) {
      var sway = Math.sin(cityTime * 1.1 + index) * 2;
      ctx.fillStyle = 'rgba(43,69,46,.2)';
      ctx.beginPath(); ctx.ellipse(x + 2, groundY, 47, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#865c3e';
      roundRect(ctx, x - 10, groundY - 112, 20, 116, 7);
      ctx.fill();
      var greens = ['#4f9c6c', '#5bad73', '#438c64'];
      [[-18, -130, 38], [16, -151, 44], [0, -183, 44], [0, -113, 39]].forEach(function (leaf, leafIndex) {
        ctx.fillStyle = greens[(leafIndex + index) % greens.length];
        ctx.beginPath(); ctx.arc(x + leaf[0] + sway, groundY + leaf[1], leaf[2], 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#f6d77c';
      ctx.beginPath(); ctx.arc(x + 17 + sway, groundY - 151, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 21 + sway, groundY - 125, 5, 0, Math.PI * 2); ctx.fill();
    }

    function drawLampPost(ctx, x, groundY) {
      ctx.fillStyle = '#536d74';
      ctx.fillRect(x - 4, groundY - 202, 8, 202);
      ctx.fillRect(x - 26, groundY - 205, 52, 7);
      ctx.fillStyle = '#ffeaa5';
      ctx.beginPath(); ctx.arc(x + 18, groundY - 194, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,237,168,.12)';
      ctx.beginPath(); ctx.arc(x + 18, groundY - 194, 30, 0, Math.PI * 2); ctx.fill();
    }

    function drawMarketStall(ctx, x, groundY) {
      ctx.fillStyle = '#704f3b';
      roundRect(ctx, x - 86, groundY - 95, 172, 92, 8); ctx.fill();
      ctx.fillStyle = '#fff0d6';
      ctx.fillRect(x - 94, groundY - 112, 188, 20);
      var colors = ['#e66d61', '#e9b750', '#72b878', '#df7f9b', '#ed9454'];
      for (var i = 0; i < 5; i += 1) {
        ctx.fillStyle = colors[i];
        ctx.beginPath(); ctx.moveTo(x - 95 + i * 38, groundY - 110); ctx.lineTo(x - 57 + i * 38, groundY - 110); ctx.lineTo(x - 67 + i * 38, groundY - 68); ctx.lineTo(x - 86 + i * 38, groundY - 68); ctx.closePath(); ctx.fill();
      }
      for (var fruit = 0; fruit < 7; fruit += 1) {
        ctx.fillStyle = colors[fruit % colors.length];
        ctx.beginPath(); ctx.arc(x - 56 + fruit * 17, groundY - 27 - (fruit % 2) * 5, 8, 0, Math.PI * 2); ctx.fill();
      }
    }

    function drawNpc2D(ctx, npc, groundY) {
      if (npc.type === 'gardener') {
        ctx.fillStyle = '#7a6142';
        roundRect(ctx, npc.x - 44, groundY - 9, 88, 18, 7); ctx.fill();
        ctx.fillStyle = '#5a9b61';
        for (var i = 0; i < 5; i += 1) {
          ctx.beginPath(); ctx.ellipse(npc.x - 30 + i * 15, groundY - 19 - Math.sin(npc.watering * 3 + i) * 3, 12, 16, (i - 2) * 0.3, 0, Math.PI * 2); ctx.fill();
        }
        drawHuman2D(ctx, npc.x + 69, groundY, { name: npc.name, color: npc.color, variant: npc.appearance, facing: -1, phase: npc.phase, action: 'water' });
        var drop = (npc.watering * 36) % 30;
        ctx.fillStyle = '#75d9ef';
        ctx.beginPath(); ctx.arc(npc.x + 22 + (drop % 5) * 2, groundY - 48 + drop, 3, 0, Math.PI * 2); ctx.fill();
        return;
      }
      if (npc.type === 'vendor') {
        drawHuman2D(ctx, npc.x, groundY, { name: npc.name, color: npc.color, variant: npc.appearance, facing: -1, phase: npc.phase, action: 'wave' });
        return;
      }
      drawHuman2D(ctx, npc.x, groundY, {
        name: npc.name,
        color: npc.color,
        variant: npc.appearance,
        facing: npc.direction,
        phase: npc.phase,
        action: npc.type === 'child' ? 'skip' : 'walk'
      });
    }

    function drawHuman2D(ctx, x, groundY, options) {
      var phase = options.phase || 0;
      var variant = Math.abs(options.variant || 0) % 5;
      var skinColors = ['#f0ba91', '#9d6648', '#e2c49c', '#c47c5a', '#754a42'];
      var hairColors = ['#4a382f', '#201b25', '#b8733e', '#343e58', '#633f71'];
      var pantsColors = ['#40546a', '#46506f', '#53614b', '#633f49', '#435c60'];
      var skinColor = skinColors[variant];
      var hairColor = hairColors[variant];
      var walk = options.action === 'walk' || options.action === 'skip' ? Math.sin(phase * 8) : 0;
      var face = options.facing || 1;
      var armWave = options.action === 'wave' || options.action === 'celebrate' ? Math.sin(phase * 4) * 0.65 : walk * 0.35;
      ctx.save();
      ctx.translate(x, groundY);
      ctx.scale(face, 1);
      ctx.fillStyle = 'rgba(37,57,44,.22)';
      ctx.beginPath(); ctx.ellipse(0, 0, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round';
      ctx.strokeStyle = pantsColors[variant];
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-8, -31); ctx.lineTo(-10 + walk * 9, -2); ctx.moveTo(8, -31); ctx.lineTo(10 - walk * 9, -2); ctx.stroke();
      ctx.fillStyle = '#f5d7a9';
      roundRect(ctx, -20, -78, 40, 50, 12); ctx.fill();
      ctx.fillStyle = colorFromHex(options.color || 0xe2a1cf);
      roundRect(ctx, -22, -73, 44, 40, 12); ctx.fill();
      ctx.fillStyle = skinColor;
      ctx.beginPath(); ctx.arc(0, -101, variant === 2 ? 20 : 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hairColor;
      ctx.beginPath();
      if (variant === 3) {
        ctx.arc(0, -106, 20, Math.PI, Math.PI * 2);
        ctx.lineTo(20, -99); ctx.lineTo(-20, -99);
      } else {
        ctx.arc(-1, -106, 19, Math.PI, Math.PI * 2);
        ctx.lineTo(17, -100); ctx.quadraticCurveTo(2, -112, -17, -98);
      }
      ctx.closePath(); ctx.fill();
      if (variant === 1) {
        ctx.beginPath(); ctx.ellipse(-16, -88, 6, 16, -0.12, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(16, -88, 6, 16, 0.12, 0, Math.PI * 2); ctx.fill();
      } else if (variant === 2) {
        ctx.beginPath(); ctx.arc(-15, -110, 7, 0, Math.PI * 2); ctx.arc(15, -110, 7, 0, Math.PI * 2); ctx.fill();
      } else if (variant === 3) {
        ctx.fillStyle = '#e8c56e';
        roundRect(ctx, -22, -117, 44, 7, 3); ctx.fill();
        ctx.fillStyle = hairColor;
        roundRect(ctx, -16, -126, 32, 12, 5); ctx.fill();
      } else if (variant === 4) {
        [-12, 0, 12].forEach(function (offset) {
          ctx.beginPath(); ctx.arc(offset, -117, 9, 0, Math.PI * 2); ctx.fill();
        });
      }
      ctx.fillStyle = '#263646';
      ctx.beginPath(); ctx.arc(6, -102, 2, 0, Math.PI * 2); ctx.fill();
      if (variant === 2) {
        ctx.strokeStyle = '#e5eef2'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-6, -102, 5, 0, Math.PI * 2); ctx.arc(7, -102, 5, 0, Math.PI * 2); ctx.moveTo(-1, -102); ctx.lineTo(2, -102); ctx.stroke();
      }
      ctx.strokeStyle = skinColor;
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-20, -67); ctx.lineTo(-30 + walk * 7, -44); ctx.stroke();
      ctx.save();
      ctx.translate(20, -67);
      ctx.rotate(options.action === 'wave' || options.action === 'celebrate' ? -1.2 + armWave * 0.35 : -walk * 0.45);
      ctx.strokeStyle = skinColor;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2, -27); ctx.stroke();
      ctx.restore();
      if (variant === 1 || variant === 3) {
        ctx.fillStyle = variant === 1 ? '#f3d270' : '#dbe8ec';
        roundRect(ctx, -21, -78, 42, 8, 4); ctx.fill();
      }
      if (options.action === 'water') {
        ctx.fillStyle = '#9db3be';
        roundRect(ctx, -48, -54, 18, 14, 4); ctx.fill();
        ctx.fillStyle = '#53869b';
        ctx.fillRect(-45, -52, 11, 9);
      }
      ctx.fillStyle = '#e9f2df';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.scale(face, 1);
      ctx.fillText(options.name || 'ЖИТЕЛЬ', 0, -128);
      ctx.restore();
      ctx.restore();
    }

    function drawRobot2D(ctx, x, groundY, facing, phase, carrying) {
      var walk = Math.sin(phase) * 0.65;
      ctx.save();
      ctx.translate(x, groundY);
      ctx.scale(facing || 1, 1);
      ctx.fillStyle = 'rgba(37,57,44,.24)';
      ctx.beginPath(); ctx.ellipse(0, 0, 29, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#425b70';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-10, -30); ctx.lineTo(-13 + walk * 9, -3); ctx.moveTo(10, -30); ctx.lineTo(13 - walk * 9, -3); ctx.stroke();
      ctx.fillStyle = '#183448';
      roundRect(ctx, -27, -91, 54, 57, 13); ctx.fill();
      ctx.fillStyle = '#ffab50';
      roundRect(ctx, -22, -86, 44, 48, 11); ctx.fill();
      ctx.fillStyle = '#e8f1f3';
      roundRect(ctx, -26, -119, 52, 39, 15); ctx.fill();
      ctx.fillStyle = '#173149';
      roundRect(ctx, -17, -108, 34, 17, 7); ctx.fill();
      ctx.fillStyle = '#79edfa';
      ctx.beginPath(); ctx.arc(-8, -100, 4, 0, Math.PI * 2); ctx.arc(8, -100, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#183448';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -119); ctx.lineTo(0, -132); ctx.stroke();
      ctx.fillStyle = '#82edfa';
      ctx.beginPath(); ctx.arc(0, -136, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e8f1f3';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-23, -76); ctx.lineTo(-33 + walk * 5, -51); ctx.moveTo(23, -76); ctx.lineTo(34 - walk * 5, -52); ctx.stroke();
      ctx.fillStyle = '#172e40';
      roundRect(ctx, -31, -94, 12, 35, 5); ctx.fill();
      ctx.fillStyle = 'rgba(88,220,255,.7)';
      ctx.beginPath(); ctx.moveTo(-26, -57); ctx.lineTo(-32, -43 - Math.sin(phase * 2) * 4); ctx.lineTo(-21, -57); ctx.fill();
      if (carrying) drawParcel2D(ctx, -37, -95, colorFromHex(destinations[currentIndex].roof), 0.72);
      ctx.fillStyle = '#1c3446';
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.scale(facing || 1, 1);
      ctx.fillText('КУРЬЕР', 0, -150);
      ctx.restore();
      ctx.restore();
    }

    function drawParcel2D(ctx, x, y, color, scale) {
      var size = 26 * (scale || 1);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale || 1, scale || 1);
      ctx.fillStyle = '#603f34';
      roundRect(ctx, -size / 2, -size / 2, size, size, 4); ctx.fill();
      ctx.fillStyle = color;
      roundRect(ctx, -size / 2 + 2, -size / 2 + 2, size - 4, size - 4, 3); ctx.fill();
      ctx.fillStyle = '#fff3d0';
      ctx.fillRect(-3, -size / 2 + 2, 6, size - 4);
      ctx.fillRect(-size / 2 + 2, -3, size - 4, 6);
      ctx.restore();
    }

    function drawRecipientMarker(ctx, city, groundY, near, handoff) {
      var recipient = city.recipient;
      var pulse = Math.sin(cityTime * 4) * 4;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff4d1';
      ctx.beginPath(); ctx.arc(recipient.x, groundY - 171 - pulse, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e69148';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillText(recipient.received ? '✓' : '!', recipient.x, groundY - 165 - pulse);
      if (!recipient.received) {
        ctx.fillStyle = '#163247';
        roundRect(ctx, recipient.x - 64, groundY - 211 - pulse, 128, 23, 11); ctx.fill();
        ctx.fillStyle = '#fff7df';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.fillText(handoff ? 'ВРУЧАЮ…' : near ? 'E · ВРУЧИТЬ' : 'ПОСЫЛКА', recipient.x, groundY - 196 - pulse);
      }
      ctx.restore();
    }

    function drawForegroundFlowers(ctx, cameraX, width, groundY) {
      var start = Math.floor(cameraX / 85) * 85;
      for (var x = start; x < cameraX + width + 85; x += 85) {
        ctx.strokeStyle = '#5a995e';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, groundY + 28); ctx.lineTo(x + 2, groundY + 9); ctx.stroke();
        ctx.fillStyle = ['#e98b8b', '#f1ce70', '#9c8de3'][Math.floor(x / 85) % 3];
        ctx.beginPath(); ctx.arc(x + 2, groundY + 8, 4, 0, Math.PI * 2); ctx.fill();
      }
    }

    function drawCityCaption(ctx, width, city) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(11,28,43,.74)';
      roundRect(ctx, width / 2 - 142, 24, 284, 46, 15); ctx.fill();
      ctx.fillStyle = '#9fe9e6';
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillText(city.planet.toUpperCase() + ' • 2D ГОРОД', width / 2, 43);
      ctx.fillStyle = '#f4f7fd';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(city.city, width / 2, 60);
      ctx.restore();
    }

    function roundRect(ctx, x, y, width, height, radius) {
      var r = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function colorFromHex(hex) {
      return '#' + Number(hex).toString(16).padStart(6, '0');
    }

    function createStars() {
      var positions = [];
      var colors = [];
      for (var i = 0; i < 1250; i += 1) {
        var angle = Math.random() * Math.PI * 2;
        var y = Math.random() * 2 - 1;
        var circle = Math.sqrt(1 - y * y);
        var distance = 18 + Math.random() * 62;
        positions.push(Math.cos(angle) * circle * distance, y * distance, Math.sin(angle) * circle * distance);
        var brightness = 0.55 + Math.random() * 0.45;
        colors.push(0.55 * brightness, 0.72 * brightness, brightness);
      }
      var geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      return new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.075, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.9 }));
    }

    function createShip() {
      var group = new THREE.Group();
      var bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xe7f2f5, roughness: 0.36, metalness: 0.28 });
      var orange = new THREE.MeshStandardMaterial({ color: 0xffa64d, roughness: 0.48, metalness: 0.14 });
      var dark = new THREE.MeshStandardMaterial({ color: 0x22384c, roughness: 0.36, metalness: 0.3 });
      var blue = new THREE.MeshStandardMaterial({ color: 0x61d9f3, emissive: 0x249bc4, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.18 });
      var fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.43, 1.45, 12), bodyMaterial);
      fuselage.rotation.x = Math.PI / 2;
      fuselage.castShadow = true;
      group.add(fuselage);
      var nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.58, 12), orange);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 0.98;
      nose.castShadow = true;
      group.add(nose);
      var cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 12), blue);
      cockpit.scale.set(0.85, 0.7, 0.7);
      cockpit.position.set(0, 0.3, 0.26);
      group.add(cockpit);
      var wing = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.09, 0.48), orange);
      wing.position.set(0, -0.06, -0.15);
      wing.castShadow = true;
      group.add(wing);
      var tail = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.3), dark);
      tail.position.set(0, 0.02, -0.67);
      group.add(tail);
      var flames = [];
      [-0.2, 0.2].forEach(function (x) {
        var flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 10), new THREE.MeshBasicMaterial({ color: 0x65e3ff, transparent: true, opacity: 0.72, depthWrite: false }));
        flame.rotation.x = -Math.PI / 2;
        flame.position.set(x, 0, -1.06);
        group.add(flame);
        flames.push(flame);
      });
      group.scale.setScalar(0.88);
      group.position.set(0, -2.1, 3.4);
      group.rotation.x = -0.08;
      return { group: group, flames: flames, bodyMaterial: bodyMaterial, accentMaterial: orange, tailMaterial: dark, cockpitMaterial: blue };
    }

    function patternTexture(kind, base, accent) {
      var key = kind + '-' + base + '-' + accent;
      var cached = cityPatternCache[key];
      if (!cached) {
        var canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#' + new THREE.Color(base).getHexString();
        ctx.fillRect(0, 0, 128, 128);
        var accentColor = '#' + new THREE.Color(accent).getHexString();
        if (kind === 'tile') {
          ctx.strokeStyle = accentColor;
          ctx.globalAlpha = 0.5;
          ctx.lineWidth = 2;
          for (var t = 0; t <= 128; t += 32) {
            ctx.beginPath(); ctx.moveTo(t, 0); ctx.lineTo(t, 128); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, t); ctx.lineTo(128, t); ctx.stroke();
          }
          ctx.globalAlpha = 0.18;
          for (var sIdx = 0; sIdx < 40; sIdx += 1) {
            ctx.fillStyle = sIdx % 2 ? '#ffffff' : accentColor;
            ctx.fillRect((sIdx * 37) % 128, (sIdx * 71) % 128, 3, 3);
          }
        } else if (kind === 'road') {
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = accentColor;
          for (var r = 0; r < 90; r += 1) {
            ctx.fillRect((r * 47) % 128, (r * 83) % 128, 2 + (r % 3), 2);
          }
        } else {
          ctx.globalAlpha = 0.32;
          ctx.fillStyle = accentColor;
          for (var g = 0; g < 55; g += 1) {
            var gx = (g * 53) % 128;
            var gy = (g * 97) % 128;
            ctx.fillRect(gx, gy, 2, 5);
            ctx.fillRect(gx + 3, gy + 2, 2, 3);
          }
        }
        cached = new THREE.CanvasTexture(canvas);
        cached.wrapS = THREE.RepeatWrapping;
        cached.wrapT = THREE.RepeatWrapping;
        cached.colorSpace = THREE.SRGBColorSpace;
        cityPatternCache[key] = cached;
      }
      var texture = cached.clone();
      texture.needsUpdate = true;
      return texture;
    }

    function boxMesh(w, h, d, material, x, y, z, parent, cast, receive) {
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      if (cast) mesh.castShadow = true;
      if (receive) mesh.receiveShadow = true;
      if (parent) parent.add(mesh);
      return mesh;
    }

    function makeSkyDome(top, bottom) {
      var canvas = document.createElement('canvas');
      canvas.width = 8;
      canvas.height = 256;
      var ctx = canvas.getContext('2d');
      var gradient = ctx.createLinearGradient(0, 0, 0, 256);
      var topColor = new THREE.Color(top);
      var bottomColor = new THREE.Color(bottom);
      var midColor = topColor.clone().lerp(bottomColor, 0.55);
      gradient.addColorStop(0, '#' + topColor.getHexString());
      gradient.addColorStop(0.55, '#' + midColor.getHexString());
      gradient.addColorStop(1, '#' + bottomColor.getHexString());
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 8, 256);
      var texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return new THREE.Mesh(
        new THREE.SphereGeometry(260, 32, 18),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, depthWrite: false, fog: false })
      );
    }

    function makeGlowSprite(color) {
      var canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      var ctx = canvas.getContext('2d');
      var col = new THREE.Color(color);
      var rgb = Math.round(col.r * 255) + ',' + Math.round(col.g * 255) + ',' + Math.round(col.b * 255);
      var g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(0.2, 'rgba(' + rgb + ',.85)');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      var texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }));
    }

    function makeGableRoof(w, d, h, color, wallColor) {
      var group = new THREE.Group();
      var shape = new THREE.Shape();
      shape.moveTo(-w / 2 - 0.14, 0);
      shape.lineTo(w / 2 + 0.14, 0);
      shape.lineTo(0, h);
      shape.lineTo(-w / 2 - 0.14, 0);
      var roof = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth: d + 0.45, bevelEnabled: false }),
        new THREE.MeshStandardMaterial({ color: color, roughness: 0.68, metalness: 0.05, flatShading: true })
      );
      roof.geometry.translate(0, 0, -(d + 0.45) / 2);
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(roof);
      var facadeShape = new THREE.Shape();
      facadeShape.moveTo(-w / 2, 0.02);
      facadeShape.lineTo(w / 2, 0.02);
      facadeShape.lineTo(0, h - 0.08);
      facadeShape.lineTo(-w / 2, 0.02);
      var facade = new THREE.Mesh(
        new THREE.ExtrudeGeometry(facadeShape, { depth: 0.07, bevelEnabled: false }),
        new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9 })
      );
      facade.position.z = (d + 0.45) / 2 + 0.01;
      group.add(facade);
      boxMesh(0.14, 0.12, d + 0.55, new THREE.MeshStandardMaterial({ color: 0xf7f2e4, roughness: 0.7 }), 0, h, 0, group);
      return group;
    }

    function makeWindow(w, h, lit, frameColor) {
      var group = new THREE.Group();
      var frameMat = new THREE.MeshStandardMaterial({ color: frameColor || 0xf7f4e9, roughness: 0.6 });
      var glassMat = new THREE.MeshStandardMaterial({
        color: lit ? 0xffe3a8 : 0x8fc9dc,
        emissive: lit ? 0xffb95c : 0x245a72,
        emissiveIntensity: lit ? 0.85 : 0.22,
        roughness: 0.22,
        metalness: 0.15
      });
      boxMesh(w + 0.13, h + 0.13, 0.08, frameMat, 0, 0, 0, group);
      boxMesh(w, h, 0.05, glassMat, 0, 0, 0.055, group);
      boxMesh(0.045, h, 0.06, frameMat, 0, 0, 0.09, group);
      boxMesh(w, 0.045, 0.06, frameMat, 0, 0, 0.09, group);
      boxMesh(w + 0.24, 0.09, 0.24, frameMat, 0, -h / 2 - 0.1, 0.09, group, true, true);
      return group;
    }

    function createCity(destination, index) {
      var group = new THREE.Group();
      var isVolcanic = destination.planet === 'Вулкан' || destination.planet === 'Эмбер';
      var groundColor = isVolcanic ? 0x39292b : destination.ground;
      var sky = citySkyPalettes[destination.planet] || [0x6fb6de, 0xdcefd8];
      group.add(makeSkyDome(sky[0], sky[1]));

      var grassTexture = patternTexture('grass', groundColor, new THREE.Color(groundColor).lerp(new THREE.Color(0xffffff), 0.22).getHex());
      grassTexture.repeat.set(16, 16);
      var ground = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 160),
        new THREE.MeshStandardMaterial({ map: grassTexture, roughness: 1 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.1;
      ground.receiveShadow = true;
      group.add(ground);

      var skylineColor = new THREE.Color(sky[0]).lerp(new THREE.Color(0x172438), isVolcanic ? 0.72 : 0.5);
      var skylineMat = new THREE.MeshStandardMaterial({ color: skylineColor, roughness: 1, flatShading: true });
      var skylineWindowMat = new THREE.MeshBasicMaterial({ color: 0xffda9a });
      for (var b = 0; b < 14; b += 1) {
        var side = b % 2 ? 1 : -1;
        var bx = side * (14 + (b % 4) * 3.6);
        var bz = -24 + ((b * 7) % 36);
        var bh = 4.5 + (b % 5) * 1.8;
        var bw = 2.8 + (b % 3) * 1.1;
        boxMesh(bw, bh, 3.4, skylineMat, bx, bh / 2 - 0.05, bz, group);
        for (var wy = 1.1; wy < bh - 0.4; wy += 1.35) {
          boxMesh(0.26, 0.38, 0.05, skylineWindowMat, bx - bw / 4, wy, bz + 1.73, group);
          boxMesh(0.26, 0.38, 0.05, skylineWindowMat, bx + bw / 4, wy, bz + 1.73, group);
        }
      }

      var hillMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(groundColor).multiplyScalar(0.78), roughness: 1, flatShading: true });
      for (var h = 0; h < 10; h += 1) {
        var hAng = (h / 10) * Math.PI * 2;
        var hDist = 24 + (h % 3) * 6;
        var hill = new THREE.Mesh(new THREE.ConeGeometry(7 + (h % 4) * 2, 5 + (h % 3) * 3, 7), hillMat);
        hill.position.set(Math.cos(hAng) * hDist, 2, Math.sin(hAng) * hDist);
        group.add(hill);
      }

      var roadTexture = patternTexture('road', 0x3d4754, 0x5c6878);
      roadTexture.repeat.set(2, 12);
      boxMesh(4.4, 0.07, 34, new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.96 }), 0, 0.005, -1, group, false, true);
      var tileTexture = patternTexture('tile', 0xdcd8c5, 0xb6b3a1);
      tileTexture.repeat.set(2, 12);
      var tileMat = new THREE.MeshStandardMaterial({ map: tileTexture, roughness: 0.9 });
      [-1, 1].forEach(function (side) {
        boxMesh(2.75, 0.13, 34, tileMat, side * 3.6, 0.01, -1, group, false, true);
        boxMesh(0.16, 0.17, 34, new THREE.MeshStandardMaterial({ color: 0xf3efe1, roughness: 0.8 }), side * 2.25, 0.045, -1, group);
      });
      var lineMat = new THREE.MeshBasicMaterial({ color: 0xf6df9c });
      for (var lane = -15; lane <= 11; lane += 3) {
        boxMesh(0.1, 0.02, 1.4, lineMat, 0, 0.05, lane, group);
      }
      var zebraMat = new THREE.MeshBasicMaterial({ color: 0xf7f9fb });
      for (var stripe = -1.8; stripe <= 1.8; stripe += 0.5) {
        boxMesh(0.3, 0.02, 4.35, zebraMat, stripe, 0.052, -1.4, group);
      }
      boxMesh(20, 0.06, 2.6, new THREE.MeshStandardMaterial({ color: 0x414b58, roughness: 0.95 }), 0, 0.004, -5.4, group, false, true);
      boxMesh(20, 0.02, 0.1, lineMat, 0, 0.045, -5.4, group);

      var plazaStone = patternTexture('tile', 0x536375, 0x77889a);
      plazaStone.repeat.set(4, 4);
      var pad = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.85, 0.16, 40), new THREE.MeshStandardMaterial({ map: plazaStone, roughness: 0.75, metalness: 0.12 }));
      pad.position.set(0, 0.02, 5.4);
      pad.receiveShadow = true;
      group.add(pad);
      var padRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.07, 8, 56), new THREE.MeshBasicMaterial({ color: 0x77e5ed, transparent: true, opacity: 0.85 }));
      padRing.rotation.x = Math.PI / 2;
      padRing.position.set(0, 0.13, 5.4);
      group.add(padRing);
      var padInner = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffe09a, transparent: true, opacity: 0.8 }));
      padInner.rotation.x = Math.PI / 2;
      padInner.position.set(0, 0.13, 5.4);
      group.add(padInner);
      var postMat = new THREE.MeshStandardMaterial({ color: 0x2b3d4d, metalness: 0.4, roughness: 0.45 });
      [-2.65, 2.65].forEach(function (ax) {
        boxMesh(0.18, 2.7, 0.18, postMat, ax, 1.35, 5.4, group, true);
        var cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0x77e5ed }));
        cap.position.set(ax, 2.78, 5.4);
        group.add(cap);
      });
      var archSign = makeLabel('ОРБИТАЛЬНАЯ ПОЧТА', 0x77e5ed);
      archSign.position.set(0, 2.62, 5.4);
      archSign.scale.set(4.6, 0.95, 1);
      group.add(archSign);

      var houseColors = [destination.roof, 0xef9d73, 0x77b7df, 0xc6a1e6, 0xe4868c];
      var houseSpots = [
        { x: -5.9, z: -3.1, roof: houseColors[(0 + index) % houseColors.length] },
        { x: 5.9, z: -2.9, roof: houseColors[(1 + index) % houseColors.length] },
        { x: -5.9, z: -8.0, roof: houseColors[(2 + index) % houseColors.length] },
        { x: 5.9, z: -7.8, roof: houseColors[(3 + index) % houseColors.length] },
        { x: 0, z: -14.1, roof: 0x6fa8c9, hall: true, name: destination.city },
        { x: -10.7, z: -3.2, roof: houseColors[(4 + index) % houseColors.length] },
        { x: 10.7, z: -3.0, roof: houseColors[(0 + index) % houseColors.length] },
        { x: -10.5, z: -8.3, roof: houseColors[(1 + index) % houseColors.length] },
        { x: 10.5, z: -8.1, roof: houseColors[(2 + index) % houseColors.length] }
      ];
      houseSpots.forEach(function (spot, houseIndex) {
        group.add(createHouse(spot.x, spot.z, spot.roof, spot.name || '', houseIndex + index));
      });
      var houseBoxes = houseSpots.map(function (spot) {
        return { x: spot.x, z: spot.z, hw: spot.hall ? 2.15 : 1.35, hd: spot.hall ? 1.5 : 1.15 };
      });

      var lampMat = new THREE.MeshStandardMaterial({ color: 0x2d4354, metalness: 0.5, roughness: 0.38 });
      var bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe6ad });
      var glowMat = new THREE.MeshBasicMaterial({ color: 0xffdca0, transparent: true, opacity: 0.12, depthWrite: false });
      [-1, 1].forEach(function (side) {
        [-8.4, -3.4, 1.6].forEach(function (lz) {
          var lamp = new THREE.Group();
          lamp.position.set(side * 3.0, 0, lz);
          var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 2.75, 10), lampMat);
          pole.position.y = 1.38;
          pole.castShadow = true;
          lamp.add(pole);
          var arm = boxMesh(0.5, 0.07, 0.07, lampMat, -side * 0.24, 2.68, 0, lamp);
          arm.rotation.z = side * 0.14;
          var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bulbMat);
          bulb.position.set(-side * 0.48, 2.6, 0);
          lamp.add(bulb);
          var glow = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), glowMat);
          glow.rotation.x = -Math.PI / 2;
          glow.position.y = 0.09;
          lamp.add(glow);
          if (lz === -3.4 || lz === 1.6) {
            var lampLight = new THREE.PointLight(0xffdca0, 1.6, 8, 1.8);
            lampLight.position.set(-side * 0.48, 2.5, 0);
            lamp.add(lampLight);
          }
          group.add(lamp);
        });
      });

      var woodMat = new THREE.MeshStandardMaterial({ color: 0x9a6b43, roughness: 0.82 });
      [[-2.9, -3.7], [2.9, -0.5]].forEach(function (bp) {
        var bench = new THREE.Group();
        bench.position.set(bp[0], 0, bp[1]);
        boxMesh(1.0, 0.09, 0.42, woodMat, 0, 0.38, 0, bench, true);
        boxMesh(1.0, 0.34, 0.08, woodMat, 0, 0.63, -0.18, bench, true);
        [-0.38, 0.38].forEach(function (lx) { boxMesh(0.08, 0.36, 0.3, lampMat, lx, 0.18, 0, bench); });
        group.add(bench);
      });
      var flowerColors = [0xff7eb6, 0xffe066, 0x77e5ed, 0xff9f68];
      [[-3.1, 0.8], [3.1, -4.7], [-8.2, -5.4], [8.2, -5.1]].forEach(function (fp, fi) {
        boxMesh(1.15, 0.2, 0.72, new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 1 }), fp[0], 0.12, fp[1], group);
        for (var fl = 0; fl < 6; fl += 1) {
          var bloom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({ color: flowerColors[(fl + fi + index) % flowerColors.length], emissive: flowerColors[(fl + fi + index) % flowerColors.length], emissiveIntensity: 0.12 }));
          bloom.position.set(fp[0] - 0.4 + fl * 0.16, 0.3, fp[1] + ((fl % 2) * 0.18 - 0.09));
          group.add(bloom);
        }
      });
      [-1, 1].forEach(function (side) {
        var mailbox = new THREE.Group();
        mailbox.position.set(side * 2.75, 0, -6.4);
        boxMesh(0.12, 0.75, 0.12, lampMat, 0, 0.38, 0, mailbox);
        boxMesh(0.5, 0.36, 0.34, new THREE.MeshStandardMaterial({ color: 0x2f7dd1, roughness: 0.5, metalness: 0.2 }), 0, 0.82, 0, mailbox, true);
        boxMesh(0.36, 0.05, 0.05, new THREE.MeshBasicMaterial({ color: 0xffe066 }), 0, 0.84, 0.18, mailbox);
        group.add(mailbox);
      });

      var treeSpots = [[-3.15, -1.9], [3.2, -1.7], [-3.7, -6.0], [3.7, -6.1], [-7.9, 0.9], [7.9, 0.7], [-8.4, -5.5], [8.4, -5.5], [-2.9, 2.9], [2.9, 2.9], [-7.8, -11.2], [7.8, -11.0]];
      treeSpots.forEach(function (spot, treeIndex) { group.add(createTree(spot[0], spot[1], treeIndex % 2 ? 0x3f9a68 : 0x58ad78)); });
      var treeCircles = treeSpots.map(function (spot) { return { x: spot[0], z: spot[1], r: 0.58 }; });

      var drones = [];
      for (var di = 0; di < 3; di += 1) {
        var drone = new THREE.Group();
        drone.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf2f7fa, metalness: 0.3, roughness: 0.35 })));
        var droneRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 20), new THREE.MeshBasicMaterial({ color: 0x77e5ed }));
        droneRing.rotation.x = Math.PI / 2;
        drone.add(droneRing);
        [-0.28, 0.28].forEach(function (dx) {
          var droneLight = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
          droneLight.position.set(dx, -0.06, 0);
          drone.add(droneLight);
        });
        drone.position.set((di - 1) * 4.2, 3.2 + di * 0.55, -3 - di * 3);
        group.add(drone);
        drones.push({ mesh: drone, baseY: 3.2 + di * 0.55, phase: di * 2.1 });
      }

      var clouds = [];
      var cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, fog: false });
      [[-12, 10, -26], [9, 12, -30], [0, 14, -36]].forEach(function (cp, ci) {
        var cloud = new THREE.Group();
        cloud.position.set(cp[0], cp[1], cp[2]);
        [[0, 0, 0, 1.5], [1.3, -0.2, 0, 1.05], [-1.2, -0.25, 0, 0.95]].forEach(function (part) {
          var puff = new THREE.Mesh(new THREE.SphereGeometry(part[3], 12, 10), cloudMat);
          puff.position.set(part[0], part[1], part[2]);
          cloud.add(puff);
        });
        group.add(cloud);
        clouds.push({ mesh: cloud, baseX: cp[0], speed: 0.6 + ci * 0.25 });
      });

      var pName = destination.planet;
      if (isVolcanic) {
        var lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5e1f });
        var lavaGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
        [[-11, -1.5, 4.2, 2.1], [11.5, 3, 3.6, 1.8], [-10.5, -10.5, 5, 2.2], [12, -9.5, 4.5, 2]].forEach(function (lp) {
          var pool = new THREE.Mesh(new THREE.CylinderGeometry(lp[2], lp[2] * 1.1, 0.09, 22), lavaMat);
          pool.position.set(lp[0], -0.02, lp[1]);
          pool.scale.set(1, 1, lp[3] / lp[2]);
          group.add(pool);
          var core = new THREE.Mesh(new THREE.CylinderGeometry(lp[2] * 0.55, lp[2] * 0.65, 0.1, 18), lavaGlowMat);
          core.position.set(lp[0], -0.012, lp[1]);
          core.scale.set(1, 1, lp[3] / lp[2]);
          group.add(core);
        });
        var lavaLight = new THREE.PointLight(0xff6b2b, 2.4, 20, 1.5);
        lavaLight.position.set(-10, 2.5, -4);
        group.add(lavaLight);
      }
      if (pName === 'Фрост' || pName === 'Сапфир') {
        var iceMat = new THREE.MeshStandardMaterial({ color: 0x8be4ff, emissive: 0x2688b5, emissiveIntensity: 0.4, roughness: 0.15, metalness: 0.3 });
        [[-9, 2], [9.5, -2], [-10, -8.5], [10, -8], [0, -17]].forEach(function (ip, ii) {
          var crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1 + (ii % 2) * 0.45, 0), iceMat);
          crystal.scale.set(0.72, 2, 0.72);
          crystal.position.set(ip[0], 1.2, ip[1]);
          group.add(crystal);
        });
      }
      if (pName === 'Аврора') {
        [0x4ef5c5, 0x62a8ff, 0x9b72ff].forEach(function (ac, ai) {
          var ribbon = new THREE.Mesh(new THREE.TorusGeometry(22 + ai * 5, 0.9, 6, 48, Math.PI * 0.85), new THREE.MeshBasicMaterial({ color: ac, transparent: true, opacity: 0.4, fog: false }));
          ribbon.position.set(0, 14 + ai * 2.4, -30 - ai * 2);
          ribbon.rotation.set(0.18, 0, Math.PI * 0.05);
          group.add(ribbon);
        });
      }
      if (pName === 'Аурум') {
        var oasis = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.07, 26), new THREE.MeshStandardMaterial({ color: 0x2fb3c9, roughness: 0.15, metalness: 0.25 }));
        oasis.position.set(-11, -0.03, -4.5);
        group.add(oasis);
      }
      if (pName === 'Аметист') {
        var amMat = new THREE.MeshStandardMaterial({ color: 0xd58cff, emissive: 0x8b38d6, emissiveIntensity: 0.6, roughness: 0.2 });
        [[-9, -1], [9.2, -3], [-9.5, -11], [10, -10], [1, -18]].forEach(function (ap, ai) {
          var spire = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.9 + (ai % 2) * 1.2, 6), amMat);
          spire.position.set(ap[0], 1.35, ap[1]);
          spire.rotation.z = ai % 2 ? 0.14 : -0.14;
          group.add(spire);
        });
      }
      if (pName === 'Кронос') {
        var megaRing = new THREE.Mesh(new THREE.TorusGeometry(30, 1.5, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffe09a, transparent: true, opacity: 0.42, fog: false }));
        megaRing.position.set(0, 8, -22);
        megaRing.rotation.set(Math.PI * 0.42, 0.2, 0.15);
        group.add(megaRing);
      }

      var mainResident = createResident(destination, true);
      var deliveryTargets = [
        { rx: -3.2, rz: -2.8, ex: -1.8, ez: -2.0 },
        { rx: 3.1, rz: -2.6, ex: 1.8, ez: -1.8 },
        { rx: -3.4, rz: -7.2, ex: -2.0, ez: -6.2 },
        { rx: 3.2, rz: -7.2, ex: 1.8, ez: -6.2 },
        { rx: 0.6, rz: -9.8, ex: 0.6, ez: -8.2 },
        { rx: -7.8, rz: -3.1, ex: -6.4, ez: -2.4 }
      ];
      var tSpot = deliveryTargets[index % deliveryTargets.length];
      mainResident.group.position.set(tSpot.rx, 0.04, tSpot.rz);
      group.add(mainResident.group);
      var marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      marker.position.set(0, 2.35, 0);
      mainResident.group.add(marker);

      var neighbors = [];
      [{ x: -2.4, z: 1.2, color: 0xffdc8e }, { x: 3.1, z: -6.2, color: 0xc9a6f1 }].forEach(function (person, personIndex) {
        var neighborData = { resident: ['Эм', 'Ро'][personIndex], roof: person.color };
        var neighbor = createResident(neighborData, false);
        neighbor.group.position.set(person.x, 0.04, person.z);
        group.add(neighbor.group);
        neighbors.push(neighbor);
      });

      var courier = createCourier();
      group.add(courier.group);
      var packageMesh = makeParcel(destination.roof);
      group.add(packageMesh);
      var courierStart = new THREE.Vector3(0, 0.24, 4.6);
      var courierEnd = new THREE.Vector3(tSpot.ex, 0.24, tSpot.ez);
      var packageStart = new THREE.Vector3(0, 1.0, 4.0);
      var packageEnd = new THREE.Vector3(tSpot.rx - 0.15, 0.98, tSpot.rz + 0.15);
      courier.group.position.copy(courierStart);
      packageMesh.position.copy(packageStart);
      return {
        group: group,
        courier: courier,
        resident: mainResident,
        neighbors: neighbors,
        package: packageMesh,
        courierStart: courierStart,
        courierEnd: courierEnd,
        packageStart: packageStart,
        packageEnd: packageEnd,
        clouds: clouds,
        drones: drones,
        marker: marker,
        padRing: padRing,
        houseBoxes: houseBoxes,
        treeCircles: treeCircles
      };
    }

    function createHouse(x, z, roofColor, name, variant) {
      var group = new THREE.Group();
      group.position.set(x, 0, z);
      var hall = !!name;
      var w = hall ? 4.2 : 2.6;
      var d = hall ? 3.0 : 2.15;
      var wallH = hall ? 2.5 : 1.7 + (variant % 3) * 0.16;
      var wallPalette = [0xf2e7d2, 0xe9dcc8, 0xdfe9f2, 0xf3dfd6, 0xe6e2f2];
      var wallColor = hall ? 0xf5ead2 : wallPalette[variant % wallPalette.length];
      var trimMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ea, roughness: 0.78 });
      boxMesh(w + 0.16, 0.22, d + 0.16, new THREE.MeshStandardMaterial({ color: 0x77685a, roughness: 0.95 }), 0, 0.11, 0, group, true, true);
      boxMesh(w, wallH, d, new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88 }), 0, wallH / 2 + 0.18, 0, group, true, true);
      [-1, 1].forEach(function (sx) { boxMesh(0.12, wallH, 0.12, trimMat, sx * (w / 2 - 0.06), wallH / 2 + 0.18, d / 2 + 0.02, group); });
      boxMesh(w + 0.2, 0.14, d + 0.2, trimMat, 0, wallH + 0.2, 0, group, true);
      var roof = makeGableRoof(w, d, hall ? 1.25 : 0.9, roofColor, wallColor);
      roof.position.y = wallH + 0.26;
      group.add(roof);
      var lit = (variant % 3) !== 1;
      var winCount = hall ? 3 : 2;
      for (var wi = 0; wi < winCount; wi += 1) {
        var spread = hall ? 1.25 : 0.62;
        var wx = winCount === 1 ? 0 : (wi - (winCount - 1) / 2) * spread * 2;
        var window = makeWindow(hall ? 0.58 : 0.52, hall ? 0.62 : 0.5, lit && wi !== 1, 0xfbf7ea);
        window.position.set(wx, wallH * 0.63 + 0.12, d / 2 + 0.06);
        group.add(window);
        boxMesh(hall ? 0.7 : 0.62, 0.12, 0.32, trimMat, wx, wallH * 0.63 - 0.24, d / 2 + 0.14, group);
      }
      [-1, 1].forEach(function (side) {
        var sideWindow = makeWindow(0.5, 0.48, lit, 0xfbf7ea);
        sideWindow.rotation.y = side * Math.PI / 2;
        sideWindow.position.set(side * (w / 2 + 0.06), wallH * 0.62 + 0.12, -0.25);
        group.add(sideWindow);
      });
      var doorMat = new THREE.MeshStandardMaterial({ color: hall ? 0x4d6a85 : 0x7b5a46, roughness: 0.72 });
      boxMesh(hall ? 0.9 : 0.68, hall ? 1.3 : 1.05, 0.1, trimMat, 0, (hall ? 1.3 : 0.7) / 2 + 0.18, d / 2 + 0.04, group);
      boxMesh(hall ? 0.78 : 0.56, hall ? 1.18 : 0.93, 0.07, doorMat, 0, (hall ? 1.18 : 0.93) / 2 + 0.18, d / 2 + 0.11, group, true);
      var handle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffd477, metalness: 0.65, roughness: 0.3 }));
      handle.position.set(hall ? 0.25 : 0.17, hall ? 0.84 : 0.66, d / 2 + 0.16);
      group.add(handle);
      boxMesh(hall ? 1.2 : 0.95, 0.1, 0.6, new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.7 }), 0, hall ? 1.48 : 1.2, d / 2 + 0.32, group, true);
      boxMesh(hall ? 1.4 : 0.9, 0.1, 0.5, trimMat, 0, 0.1, d / 2 + 0.32, group);
      if (!hall && variant % 2 === 0) {
        var balcony = new THREE.Group();
        balcony.position.set(0, wallH * 0.62 - 0.1, d / 2 + 0.34);
        boxMesh(1.05, 0.09, 0.55, trimMat, 0, 0, 0, balcony, true);
        [-0.46, 0.46].forEach(function (bx) { boxMesh(0.06, 0.42, 0.06, trimMat, bx, 0.24, 0.2, balcony); });
        boxMesh(1.0, 0.06, 0.06, trimMat, 0, 0.44, 0.2, balcony);
        group.add(balcony);
      }
      var chimney = boxMesh(0.34, hall ? 1.25 : 0.9, 0.34, new THREE.MeshStandardMaterial({ color: 0x9b7a64, roughness: 0.9 }), w / 2 - 0.5, wallH + (hall ? 1.55 : 1.25), -0.35, group, true);
      boxMesh(0.44, 0.1, 0.44, trimMat, chimney.position.x, chimney.position.y + (hall ? 0.66 : 0.5), -0.35, group);
      if (name) {
        var sign = makeLabel(name, 0x77e5ed);
        sign.position.set(0, wallH + 1.75, d / 2 + 0.2);
        sign.scale.set(3.9, 0.8, 1);
        group.add(sign);
      }
      return group;
    }

    function createTree(x, z, green) {
      var group = new THREE.Group();
      group.position.set(x, 0, z);
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.28, 12), new THREE.MeshStandardMaterial({ color: 0xa78b72, roughness: 0.9 }));
      pot.position.y = 0.14;
      pot.castShadow = true;
      group.add(pot);
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.88, 8), new THREE.MeshStandardMaterial({ color: 0x79543b, roughness: 0.95 }));
      trunk.position.y = 0.64;
      group.add(trunk);
      var leafMat = new THREE.MeshStandardMaterial({ color: green, roughness: 0.88, flatShading: true });
      [[0, 1.12, 0.62], [0.14, 1.5, 0.5], [-0.12, 1.78, 0.38]].forEach(function (part) {
        var leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(part[2], 1), leafMat);
        leaf.position.set(part[0], part[1], 0);
        leaf.castShadow = true;
        group.add(leaf);
      });
      var fruit = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd477, emissive: 0xb57323, emissiveIntensity: 0.2 }));
      fruit.position.set(0.28, 1.3, 0.28);
      group.add(fruit);
      return group;
    }

    function createResident(data, isMain) {
      var group = new THREE.Group();
      var skin = new THREE.MeshStandardMaterial({ color: isMain ? 0xf0ba91 : 0xdca67f, roughness: 0.86 });
      var clothes = new THREE.MeshStandardMaterial({ color: data.roof || 0xffa967, roughness: 0.72 });
      var pants = new THREE.MeshStandardMaterial({ color: 0x40556b, roughness: 0.86 });
      var hair = new THREE.MeshStandardMaterial({ color: isMain ? 0x49372f : 0x343a4b, roughness: 0.9 });
      var torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.32, 4, 8), clothes);
      torso.position.y = 0.72;
      torso.castShadow = true;
      group.add(torso);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), skin);
      head.position.y = 1.12;
      head.castShadow = true;
      group.add(head);
      var hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), hair);
      hairCap.position.y = 1.15;
      group.add(hairCap);
      [-1, 1].forEach(function (side) {
        var eye = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 6), new THREE.MeshBasicMaterial({ color: 0x193145 }));
        eye.position.set(side * 0.062, 1.13, 0.166);
        group.add(eye);
      });
      [-0.09, 0.09].forEach(function (side) {
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.35, 8), pants);
        leg.position.set(side, 0.22, 0);
        leg.castShadow = true;
        group.add(leg);
      });
      function arm(side) {
        var pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 0.87, 0);
        var sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.072, 0.32, 8), clothes);
        sleeve.position.y = -0.13;
        pivot.add(sleeve);
        var hand = new THREE.Mesh(new THREE.SphereGeometry(0.063, 10, 8), skin);
        hand.position.set(0, -0.29, 0.035);
        pivot.add(hand);
        group.add(pivot);
        return pivot;
      }
      var leftArm = arm(-1);
      var rightArm = arm(1);
      leftArm.rotation.z = -0.08;
      rightArm.rotation.z = 0.08;
      var parcel = makeParcel(data.roof || 0xffd477);
      parcel.visible = false;
      parcel.scale.setScalar(0.55);
      group.add(parcel);
      var label = makeLabel(data.resident || 'ЖИТЕЛЬ', 0xffffff);
      label.position.set(0, 1.65, 0);
      label.scale.set(1.35, 0.36, 1);
      group.add(label);
      return {
        group: group,
        leftArm: leftArm,
        rightArm: rightArm,
        mailParcel: parcel,
        packageAnchor: new THREE.Vector3(-0.22, 0.91, 0.24)
      };
    }

    // Наш главный курьер: Астро-7
    function createCourier() {
      var group = new THREE.Group();
      var body = new THREE.Group();
      group.add(body);
      var white = new THREE.MeshStandardMaterial({ color: 0xf2f7fa, roughness: 0.32, metalness: 0.22 });
      var suit = new THREE.MeshStandardMaterial({ color: 0x2f7dd1, roughness: 0.42, metalness: 0.18 });
      var orange = new THREE.MeshStandardMaterial({ color: 0xffa64d, roughness: 0.45, metalness: 0.1 });
      var dark = new THREE.MeshStandardMaterial({ color: 0x14263a, roughness: 0.38, metalness: 0.3 });
      var visorMat = new THREE.MeshStandardMaterial({ color: 0x0b1f33, emissive: 0x52f2e8, emissiveIntensity: 0.65, roughness: 0.12, metalness: 0.6 });
      var torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.36), suit);
      torso.position.y = 0.78;
      torso.castShadow = true;
      body.add(torso);
      // Курьерский значок-звезда на груди
      var badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      badge.position.set(0, 0.84, 0.19);
      body.add(badge);
      // Оранжевый воротник/шарф
      var scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.09, 14), orange);
      scarf.position.y = 1.05;
      body.add(scarf);
      // Шлем + визор + светящаяся антенна
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), white);
      head.position.y = 1.25;
      head.castShadow = true;
      body.add(head);
      var visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.16), visorMat);
      visor.position.set(0, 1.26, 0.21);
      body.add(visor);
      var antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8), dark);
      antStem.position.set(0.14, 1.56, -0.02);
      body.add(antStem);
      var antTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0x66f2c7 }));
      antTip.position.set(0.14, 1.69, -0.02);
      body.add(antTip);
      // Плечи
      [-0.31, 0.31].forEach(function (sx) {
        var pad = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), orange);
        pad.position.set(sx, 0.96, 0);
        body.add(pad);
      });
      var backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.24), dark);
      backpack.position.set(0, 0.78, -0.27);
      body.add(backpack);
      var packGlow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.04), new THREE.MeshBasicMaterial({ color: 0x66f2c7 }));
      packGlow.position.set(0, 0.88, -0.395);
      body.add(packGlow);
      var arms = [];
      [-0.34, 0.34].forEach(function (side) {
        var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.4, 10), white);
        arm.position.set(side, 0.76, 0);
        arm.rotation.z = side < 0 ? -0.2 : 0.2;
        body.add(arm);
        arms.push(arm);
      });
      [-0.13, 0.13].forEach(function (side) {
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.38, 10), dark);
        leg.position.set(side, 0.23, 0);
        body.add(leg);
      });
      var flames = [];
      [-0.12, 0.12].forEach(function (side) {
        var flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 10), new THREE.MeshBasicMaterial({ color: 0x65e3ff, transparent: true, opacity: 0.72, depthWrite: false }));
        flame.rotation.x = Math.PI;
        flame.position.set(side, 0.02, 0.03);
        body.add(flame);
        flames.push(flame);
      });
      return { group: group, body: body, rightArm: arms[1], flames: flames };
    }

    function makeParcel(color) {
      var group = new THREE.Group();
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.34), new THREE.MeshStandardMaterial({ color: color, roughness: 0.62 }));
      box.castShadow = true;
      group.add(box);
      var ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.36), new THREE.MeshStandardMaterial({ color: 0xfff1d0, roughness: 0.52 }));
      ribbon.position.y = 0.025;
      group.add(ribbon);
      var sideRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.33, 0.36), ribbon.material);
      group.add(sideRibbon);
      var sticker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.014), new THREE.MeshStandardMaterial({ color: 0x233a4c }));
      sticker.position.set(0.1, 0.03, 0.18);
      group.add(sticker);
      return group;
    }

    function makeLabel(text, color) {
      var canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      var context = canvas.getContext('2d');
      context.fillStyle = 'rgba(8, 21, 36, .88)';
      context.beginPath();
      context.roundRect(8, 8, 496, 112, 24);
      context.fill();
      context.strokeStyle = '#' + new THREE.Color(color).getHexString();
      context.lineWidth = 5;
      context.stroke();
      context.fillStyle = '#f5f8ff';
      context.font = '800 42px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(text, 256, 66);
      var texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      var material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, sizeAttenuation: true });
      return new THREE.Sprite(material);
    }
  };
}());
