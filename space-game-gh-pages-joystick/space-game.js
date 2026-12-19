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
    // Управление ракетой в космосе
    var rocketHeading = Math.PI;
    var rocketSpeed = 0;
    var rocketMaxSpeed = 14;
    var rocketBoosting = false;
    var landingCooldown = 0;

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

    var scene = new THREE.Scene();
    var spaceColor = new THREE.Color(0x07101f);
    var cityColor = new THREE.Color(0x88cceb);
    scene.background = spaceColor;
    var camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 1200);
    scene.add(camera);
    var spaceCameraPosition = new THREE.Vector3(0, 0.6, 13);
    camera.position.copy(spaceCameraPosition);
    camera.lookAt(0, 0.2, 0);

    var hemiLight = new THREE.HemisphereLight(0xcce8ff, 0x32423a, 1.8);
    scene.add(hemiLight);
    var sun = new THREE.DirectionalLight(0xfff0cf, 3);
    sun.position.set(-6, 10, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    sun.shadow.bias = -0.0008;
    scene.add(sun);
    scene.add(sun.target);
    scene.add(new THREE.AmbientLight(0x91b9ff, 0.55));

    var CITY_JUMP_VY = 7.4;
    var CITY_GRAVITY = 20;
    var cityCamYaw = -0.32;
    var cityCamPitch = 0.28;
    var cityCamDist = 9.5;
    var spaceCamOrbitYaw = 0;
    var spaceCamOrbitPitch = 0;
    var isDraggingLook = false;
    var lookPointerId = null;
    var lastLookX = 0;
    var lastLookY = 0;
    var joyVecX = 0;
    var joyVecY = 0;

    var firstPersonRig = createFirstPersonRig();
    firstPersonRig.group.visible = false;
    camera.add(firstPersonRig.group);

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
    var cityGroup = new THREE.Group();
    cityGroup.visible = false;
    scene.add(cityGroup);
    var city3D = null;
    var starField = createStars();
    spaceGroup.add(starField);
    var planetViews = destinations.map(function (destination, index) {
      var view = createPlanet(destination, index);
      spaceGroup.add(view.group);
      return view;
    });
    var ship = createShip();
    spaceGroup.add(ship.group);

    var cityLives = destinations.map(createCityLife);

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
    renderer.domElement.addEventListener('pointerdown', function (event) {
      ensureAudio();
      isDraggingLook = true;
      lookPointerId = event.pointerId;
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      try { if (renderer.domElement.setPointerCapture) renderer.domElement.setPointerCapture(event.pointerId); } catch (err) {}
    });
    window.addEventListener('pointermove', onLookPointerMove);
    function endLookDrag(event) {
      if (!isDraggingLook) return;
      if (lookPointerId !== null && event.pointerId !== undefined && event.pointerId !== lookPointerId) return;
      isDraggingLook = false;
      lookPointerId = null;
    }
    window.addEventListener('pointerup', endLookDrag);
    window.addEventListener('pointercancel', endLookDrag);
    renderer.domElement.addEventListener('wheel', function (event) {
      if (mode === 'city' && viewMode === 'third') {
        cityCamDist = THREE.MathUtils.clamp(cityCamDist + event.deltaY * 0.008, 4.8, 15.5);
      }
    }, { passive: true });
    window.addEventListener('blur', function () {
      keys.clear();
      isDraggingLook = false;
      lookPointerId = null;
      joyVecX = 0;
      joyVecY = 0;
    });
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
    var joyMaxDist = 36;
    var joyKeys = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];

    function resetJoystick() {
      joyPointerId = null;
      joyVecX = 0;
      joyVecY = 0;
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
      var dead = 0.18;
      joyVecX = Math.abs(nx) < dead ? 0 : nx;
      joyVecY = Math.abs(ny) < dead ? 0 : ny;

      if (nx < -dead) { keys.add('KeyA'); keys.delete('KeyD'); }
      else if (nx > dead) { keys.add('KeyD'); keys.delete('KeyA'); }
      else { keys.delete('KeyA'); keys.delete('KeyD'); }

      if (mode === 'space' || mode === 'city') {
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
    function jumpCityPlayer() {
      if (mode !== 'city' || deliveryComplete || cityHandoff || !activeCity) return;
      if (activeCity.player.jump <= 0) {
        activeCity.player.vy = CITY_JUMP_VY;
        playJump();
      }
    }

    var mActionBtn = document.getElementById('mAction');
    if (mActionBtn) {
      mActionBtn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        ensureAudio();
        if (mode === 'city' && !deliveryComplete && !cityHandoff) {
          if (nearRecipient) deliverParcel();
          else jumpCityPlayer();
        }
      });
    }

    function syncMobilePad() {
      var mTurbo = document.getElementById('mTurbo');
      if (mode === 'space') {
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
      else if (code === 'Space' && mode === 'city') jumpCityPlayer();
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
      if (mode === 'city' && activeCity) {
        if (viewMode === 'first') {
          cityCamYaw = activeCity.player.yaw - Math.PI;
          cityCamPitch = 0.04;
        } else {
          cityCamYaw = -0.32;
          cityCamPitch = 0.28;
        }
      }
      updateViewToggle();
      playViewToggle();
      showToast(viewMode === 'first'
        ? (mode === 'city' ? 'Вид от первого лица (тяни мышью для обзора)' : 'Вид из кабины (1-е лицо)')
        : 'Вид от третьего лица');
    }

    function updateViewToggle() {
      var firstPerson = viewMode === 'first';
      viewToggle.textContent = firstPerson ? '👁 1-е лицо' : '👁 3-е лицо';
      viewToggle.setAttribute('aria-pressed', String(firstPerson));
    }

    function onLookPointerMove(event) {
      if (!isDraggingLook) return;
      if (lookPointerId !== null && event.pointerId !== undefined && event.pointerId !== lookPointerId) return;
      var dx = event.clientX - lastLookX;
      var dy = event.clientY - lastLookY;
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      if (mode === 'city') {
        cityCamYaw -= dx * 0.0065;
        var minPitch = viewMode === 'first' ? -0.55 : 0.08;
        var maxPitch = viewMode === 'first' ? 0.55 : 0.85;
        cityCamPitch = THREE.MathUtils.clamp(cityCamPitch + dy * 0.005, minPitch, maxPitch);
      } else if (mode === 'space' && viewMode === 'third') {
        spaceCamOrbitYaw -= dx * 0.006;
        spaceCamOrbitPitch = THREE.MathUtils.clamp(spaceCamOrbitPitch + dy * 0.0045, -0.45, 0.75);
      }
    }

    function returnToSpaceView(shipPos, heading, cooldown) {
      mode = 'space';
      activeCity = null;
      cityGroup.visible = false;
      clearGroup3D(cityGroup);
      city3D = null;
      firstPersonRig.group.visible = false;
      spaceGroup.visible = true;
      scene.background = spaceColor;
      scene.fog = null;
      hemiLight.color.setHex(0xcce8ff);
      hemiLight.groundColor.setHex(0x32423a);
      hemiLight.intensity = 1.8;
      sun.position.set(-6, 10, 8);
      sun.target.position.set(0, 0, 0);
      planetViews.forEach(function (view, index) {
        view.group.position.copy(view.home);
        view.group.scale.setScalar(1);
        view.group.visible = true;
        view.group.rotation.set(0, view.baseRotation + index * 0.3, 0);
      });
      ship.group.visible = true;
      ship.group.position.copy(shipPos);
      starField.position.copy(ship.group.position);
      rocketHeading = heading;
      rocketSpeed = 0;
      rocketBoosting = false;
      landingCooldown = cooldown;
      spaceCamOrbitYaw = 0;
      spaceCamOrbitPitch = 0;
      ship.group.rotation.set(0, rocketHeading, 0);
    }

    function startFlight() {
      if (mode === 'travel' || deliveries >= destinations.length) return;
      if (mode === 'city' && !deliveryComplete) return;
      currentIndex = selectedIndex;
      activeCity = cityLives[currentIndex];
      cityGroup.visible = false;
      firstPersonRig.group.visible = false;
      spaceGroup.visible = true;
      scene.background = spaceColor;
      scene.fog = null;
      hemiLight.color.setHex(0xcce8ff);
      hemiLight.groundColor.setHex(0x32423a);
      hemiLight.intensity = 1.8;
      sun.position.set(-6, 10, 8);
      sun.target.position.set(0, 0, 0);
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
      spaceCamOrbitYaw = 0;
      spaceCamOrbitPitch = 0;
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
      activeCity = cityLives[currentIndex];
      setDeliveryTarget(activeCity, deliveries + 1);
      randomizeCityDetails(activeCity);
      activeCity.player.x = 2.5;
      activeCity.player.z = 0.5;
      activeCity.player.jump = 0;
      activeCity.player.vy = 0;
      activeCity.player.yaw = Math.PI / 2;
      activeCity.player.walkPhase = 0;
      activeCity.recipient.received = false;
      activeCity.recipient.wave = 0;
      activeCity.npcs.forEach(function (npc) { npc.reset(); });
      nearRecipient = false;
      cityHandoff = null;
      cityTime = 0;
      deliveryComplete = false;
      cityCamYaw = viewMode === 'first' ? -Math.PI / 2 : -0.32;
      cityCamPitch = viewMode === 'first' ? 0.04 : 0.28;
      cityCamDist = 9.5;
      buildCity3D(activeCity, destinations[currentIndex]);
      cityGroup.visible = true;
      mode = 'city';
      showToast('Добро пожаловать в 3D-город «' + destinations[currentIndex].city + '»!');
      updateHud();
    }

    function animate() {
      requestAnimationFrame(animate);
      var dt = Math.min(clock.getDelta(), 0.04);
      var time = clock.elapsedTime;
      updateSpace(dt, time);
      if (mode === 'travel') updateTravel(dt);
      if (mode === 'city') updateCity(dt, time);
      updateHud();
      if (cockpitOverlay && (mode !== 'space' || viewMode !== 'first')) cockpitOverlay.style.display = 'none';
      var globalSpeedLabel = document.getElementById('rocketSpeedLabel');
      if (globalSpeedLabel && (mode !== 'space' || winPanel.classList.contains('show'))) globalSpeedLabel.style.display = 'none';
      if (mode !== 'space') updateEngineSound(mode === 'travel' ? 0.65 : 0, mode === 'travel', mode === 'travel');
      drawSpaceRadar();
      syncMobilePad();
      renderer.render(scene, camera);
    }

    function updateSpace(dt, time) {
      starField.rotation.y += dt * (mode === 'travel' ? 0.22 : 0.025);
      planetViews.forEach(function (view, index) {
        if (mode !== 'travel' || index !== currentIndex) view.group.rotation.y += dt * (0.08 + index * 0.015);
        if (view.moonPivot) view.moonPivot.rotation.y += dt * (0.45 + index * 0.05);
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
        rocketBoosting = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
        // A/← поворачивает влево, D/→ — вправо.
        rocketHeading -= steering * 1.85 * dt;
        var maxSpeed = rocketMaxSpeed * (rocketBoosting ? 2.6 : 1);
        if (accelerating) rocketSpeed = Math.min(maxSpeed, rocketSpeed + (rocketBoosting ? 13 : 7) * dt);
        else if (braking) rocketSpeed = Math.max(-2.5, rocketSpeed - 12 * dt);
        else rocketSpeed = THREE.MathUtils.damp(rocketSpeed, 0, 0.42, dt);

        if (!isDraggingLook && Math.abs(rocketSpeed) > 0.5) {
          spaceCamOrbitYaw = THREE.MathUtils.damp(spaceCamOrbitYaw, 0, 2.2, dt);
          spaceCamOrbitPitch = THREE.MathUtils.damp(spaceCamOrbitPitch, 0, 2.2, dt);
        }

        // Правильный крен в сторону поворота и лёгкий тангаж при разгоне.
        var pitchTilt = accelerating ? (rocketBoosting ? -0.14 : -0.07) : (braking ? 0.08 : 0);
        ship.group.rotation.set(pitchTilt, rocketHeading, steering * 0.24);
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
        ship.group.position.y = Math.sin(time * 1.7) * 0.08;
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
          // Камера от 3-го лица позади ракеты с возможностью обзора мышью.
          ship.group.visible = true;
          if (cockpitOverlay) cockpitOverlay.style.display = 'none';
          var camYaw = rocketHeading + spaceCamOrbitYaw;
          var camDist = 8.6;
          var camHeight = 2.4 + spaceCamOrbitPitch * 5.2;
          camera.position.set(
            ship.group.position.x - Math.sin(camYaw) * camDist,
            ship.group.position.y + camHeight,
            ship.group.position.z - Math.cos(camYaw) * camDist
          );
          camera.lookAt(
            ship.group.position.x + forwardX * 4.2,
            ship.group.position.y + 0.35,
            ship.group.position.z + forwardZ * 4.2
          );
        }
        updateEngineSound(Math.min(1, Math.abs(rocketSpeed) / rocketMaxSpeed), rocketBoosting, mode === 'space' && Math.abs(rocketSpeed) > 0.2 && !winPanel.classList.contains('show'));
        var speedLabel = document.getElementById('rocketSpeedLabel');
        if (speedLabel) {
          speedLabel.style.display = winPanel.classList.contains('show') ? 'none' : 'block';
          speedLabel.textContent = '🚀 Скорость: ' + Math.round(Math.abs(rocketSpeed) * 12) + (rocketBoosting ? ' • ТУРБО' : '');
        }
      }
    }

    function updateTravel(dt) {
      travelTime += dt;
      var progress = THREE.MathUtils.clamp(travelTime / travelDuration, 0, 1);
      var eased = progress * progress * (3 - 2 * progress);
      var targetPlanet = planetViews[currentIndex];
      var planetTarget = new THREE.Vector3(0, 0.05, 4.5);
      targetPlanet.group.position.copy(travelPlanetStart).lerp(planetTarget, eased);
      targetPlanet.group.scale.setScalar(1 + eased * 2.6);
      ship.group.position.copy(travelShipStart).lerp(new THREE.Vector3(0, -1.05, 5.1), eased);
      ship.group.rotation.y = Math.sin(progress * Math.PI) * 0.16;
      fuel = Math.max(30, maxFuel() - progress * 45);
      if (progress >= 1) arriveAtCity();
    }

    function updateCity(dt, time) {
      cityTime += dt;
      var player = activeCity.player;
      var keyX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      var keyZ = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      var moveRight = joyVecX !== 0 ? joyVecX : keyX;
      var moveForward = joyVecY !== 0 ? -joyVecY : keyZ;
      var moveLen = Math.hypot(moveRight, moveForward);
      var moving = false;

      if (!deliveryComplete && !cityHandoff) {
        if (moveLen > 0.05) {
          moving = true;
          var normR = moveLen > 1 ? moveRight / moveLen : moveRight;
          var normF = moveLen > 1 ? moveForward / moveLen : moveForward;
          var fwdX = -Math.sin(cityCamYaw);
          var fwdZ = -Math.cos(cityCamYaw);
          var rightX = Math.cos(cityCamYaw);
          var rightZ = -Math.sin(cityCamYaw);
          var worldVX = rightX * normR + fwdX * normF;
          var worldVZ = rightZ * normR + fwdZ * normF;
          var speed = 5.6 + upgrades.boots * 0.95;

          player.x += worldVX * speed * dt;
          player.z += worldVZ * speed * dt;
          resolveCityCollisions(activeCity, player);
          var bounds = activeCity.bounds || { minX: -26, maxX: 112, minZ: -32, maxZ: 30 };
          player.x = THREE.MathUtils.clamp(player.x, bounds.minX, bounds.maxX);
          player.z = THREE.MathUtils.clamp(player.z, bounds.minZ, bounds.maxZ);

          var targetYaw = Math.atan2(worldVX, worldVZ);
          var angleDiff = Math.atan2(Math.sin(targetYaw - player.yaw), Math.cos(targetYaw - player.yaw));
          player.yaw += angleDiff * Math.min(1, dt * 12);
          player.walkPhase += dt * 11 * Math.min(1.2, moveLen);
          if (player.jump <= 0) {
            stepTimer -= dt;
            if (stepTimer <= 0) { playStep(); stepTimer = 0.28; }
          }
        } else {
          stepTimer = 0.08;
          player.walkPhase += dt * 2;
        }
        player.vy -= CITY_GRAVITY * dt;
        player.jump = Math.max(0, player.jump + player.vy * dt);
        if (player.jump === 0) player.vy = 0;
      }

      activeCity.npcs.forEach(function (npc) { npc.update(dt); });
      activeCity.recipient.wave += dt;
      var distToRecipient = Math.hypot(player.x - activeCity.recipient.x, player.z - activeCity.recipient.z);
      nearRecipient = !deliveryComplete && distToRecipient < 2.35;

      updateCity3DVisuals(dt, time, moving);

      if (cityHandoff) {
        cityHandoff.time += dt;
        if (cityHandoff.time >= cityHandoff.duration) {
          cityHandoff = null;
          deliveryComplete = true;
          activeCity.recipient.received = true;
          deliveries += 1;
          fuel = maxFuel();
          credits += 35;
          runCredits += 35;
          saveProgress();
          if (deliveries >= destinations.length) {
            playWin();
            credits += 25;
            runCredits += 25;
            saveProgress();
            winText.textContent = 'За этот рейс ты заработал ' + runCredits + ' кредитов. Теперь можно свободно летать по космосу!';
            showToast('Все доставки завершены! Свободный полёт открыт.');
            winPanel.classList.add('show');
          } else {
            playDeliver();
            selectedIndex = (currentIndex + 1) % destinations.length;
            showToast('Посылка вручена ' + destinations[currentIndex].resident + '! +35 кредитов. Теперь лети сам к следующей планете.');
          }

          // Возвращаем игрока в космос сразу после вручения посылки.
          var departure = planetViews[currentIndex].home;
          var nextTarget = planetViews[selectedIndex].home;
          var startPos = new THREE.Vector3(departure.x, 0, departure.z + 4.8);
          var heading = Math.atan2(nextTarget.x - startPos.x, nextTarget.z - startPos.z);
          returnToSpaceView(startPos, heading, 2.5);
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
          ? '<span class="control-group"><span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span></span><span class="keyboard-help">ходить в 3D</span><span class="control-group"><span class="key">SPACE</span></span><span class="keyboard-help">прыгать</span><span class="control-group"><span class="key">МЫШЬ</span></span><span class="keyboard-help">обзор</span><span class="control-group"><span class="key">E</span></span><span class="keyboard-help">вручить</span><span class="control-group"><span class="key">V</span></span><span class="keyboard-help">вид</span>'
          : '<span class="control-group"><span class="key">W</span><span class="key">S</span></span><span class="keyboard-help">газ / тормоз</span><span class="control-group"><span class="key">A</span><span class="key">D</span></span><span class="keyboard-help">поворот</span><span class="control-group"><span class="key">SPACE</span><span class="key">SHIFT</span></span><span class="keyboard-help">турбо</span>';
      }
      if (mode === 'space') {
        eyebrow.textContent = 'Выбери планету • ' + (selectedIndex + 1) + ' из ' + destinations.length;
        objectiveText.textContent = 'Лети сам: W — газ, S — тормоз, A/D — поворот, Shift или Пробел — турбо. Подлети к планете для посадки.';
        distanceText.textContent = destinations[selectedIndex].planet + ' • ' + destinations[selectedIndex].city + ' • W/S — скорость • A/D — курс • подлети для посадки';
      } else if (mode === 'travel') {
        eyebrow.textContent = 'Межпланетный перелёт';
        objectiveText.textContent = 'Летим на «' + destinations[currentIndex].planet + '»…';
        distanceText.textContent = 'Прибытие в город через несколько секунд';
      } else if (cityHandoff) {
        eyebrow.textContent = '3D-город • ' + destinations[currentIndex].planet;
        objectiveText.textContent = 'Передаю посылку жителю ' + destinations[currentIndex].resident + '…';
        distanceText.textContent = 'Житель забирает коробку';
      } else if (!deliveryComplete) {
        var distMeters = Math.max(0, Math.round(Math.hypot(activeCity.player.x - activeCity.recipient.x, activeCity.player.z - activeCity.recipient.z)));
        eyebrow.textContent = '3D-город • ' + destinations[currentIndex].planet + ' • ' + destinations[currentIndex].city;
        objectiveText.textContent = nearRecipient
          ? 'Дом №' + activeCity.targetHouseNumber + ': житель ' + destinations[currentIndex].resident + ' ждёт! Нажми E, чтобы вручить посылку.'
          : 'Иди по 3D-улице к дому №' + activeCity.targetHouseNumber + ' к жителю ' + destinations[currentIndex].resident + '.';
        distanceText.textContent = nearRecipient
          ? 'У дома №' + activeCity.targetHouseNumber + ' • E — вручить'
          : '📍 До дома №' + activeCity.targetHouseNumber + ': ' + distMeters + ' м • WASD — движение • тяни мышью для обзора';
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
          touchLaunch.textContent = nearRecipient ? 'E · ВРУЧИТЬ' : 'WASD · 3D';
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
      selectedIndex = 0;
      currentIndex = 0;
      deliveries = 0;
      fuel = maxFuel();
      runCredits = 0;
      deliveryComplete = false;
      nearRecipient = false;
      cityHandoff = null;
      travelTime = 0;
      if (cockpitOverlay) cockpitOverlay.style.display = 'none';
      returnToSpaceView(new THREE.Vector3(0, 0, 11.5), Math.PI, 0);
      camera.position.copy(spaceCameraPosition);
      camera.lookAt(0, 0.2, 0);
      cityLives.forEach(function (city) {
        city.player.x = 2.5;
        city.player.z = 0.5;
        city.player.jump = 0;
        city.player.vy = 0;
        city.player.yaw = Math.PI / 2;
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

    function loadProgress() {
      try {
        var saved = JSON.parse(window.localStorage.getItem(saveKey) || '{}');
        credits = Math.max(0, Math.floor(Number(saved.credits) || 0));
        Object.keys(upgrades).forEach(function (key) {
          var level = Math.floor(Number(saved.upgrades && saved.upgrades[key]) || 0);
          upgrades[key] = THREE.MathUtils.clamp(level, 0, upgradePrices[key].length);
        });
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
        window.localStorage.setItem(saveKey, JSON.stringify({ credits: credits, upgrades: upgrades, cityVariationSteps: cityVariationSteps }));
      } catch (error) {
        // Keep the game playable if browser storage is disabled.
      }
    }

    function maxFuel() { return 100 + upgrades.tank * 20; }

    function refreshUpgradeUI() {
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
      var atmosphere = new THREE.Mesh(
        new THREE.SphereGeometry(1.3, 28, 20),
        new THREE.MeshBasicMaterial({ color: destination.roof, transparent: true, opacity: 0.14, side: THREE.BackSide, depthWrite: false })
      );
      group.add(atmosphere);
      if (index === 9 || index === 11 || index === 12) {
        var ring = new THREE.Mesh(
          new THREE.RingGeometry(1.48, 2.02, 48),
          new THREE.MeshBasicMaterial({ color: destination.roof, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = Math.PI / 2.4;
        ring.rotation.y = 0.25;
        group.add(ring);
      }
      var moonPivot = new THREE.Group();
      moonPivot.rotation.z = (index % 3 - 1) * 0.22;
      var miniMoon = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.14, 1),
        new THREE.MeshStandardMaterial({ color: 0xd9e6f2, roughness: 0.85, flatShading: true })
      );
      miniMoon.position.set(1.68, 0.2, 0);
      moonPivot.add(miniMoon);
      group.add(moonPivot);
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
      return { group: group, selection: selection, orbit: orbit, label: label, moonPivot: moonPivot, home: home, baseRotation: (index - 1) * 0.24 };
    }

    function createCityLife(destination, index) {
      var targetHouseIndex = 1;
      var houseXs = [10, 25, 40, 55, 70, 85];
      function makeNpc(type, x, z, minX, maxX, speed, name, color, appearance) {
        var npc = {
          type: type, x: x, z: z, startX: x, startZ: z, minX: minX, maxX: maxX, speed: speed,
          name: name, color: color, appearance: appearance || 0, direction: 1, phase: 0, watering: 0,
          reset: function () { npc.x = npc.startX; npc.z = npc.startZ; npc.direction = 1; npc.phase = 0; npc.watering = 0; },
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
        worldWidth: 112,
        bounds: { minX: -26, maxX: 112, minZ: -32, maxZ: 30 },
        player: { x: 2.5, z: 0.5, jump: 0, vy: 0, yaw: Math.PI / 2, walkPhase: 0 },
        recipient: { x: houseXs[targetHouseIndex] + 3.0, z: -3.1, name: destination.resident, color: destination.roof, appearance: index, received: false, wave: 0 },
        houses: [
          { x: houseXs[0], z: -6.2, number: 1, color: destination.roof, label: 'ДОМ 1', target: targetHouseIndex === 0, style: index % 6 },
          { x: houseXs[1], z: -6.2, number: 2, color: 0x78b7d9, label: 'МАСТЕРСКАЯ', target: targetHouseIndex === 1, style: (index + 1) % 6 },
          { x: houseXs[2], z: -6.2, number: 3, color: 0xf0a76b, label: 'ЛАВКА', target: targetHouseIndex === 2, style: (index + 2) % 6 },
          { x: houseXs[3], z: -6.2, number: 4, color: 0x9c8cdb, label: 'ГОСТИНИЦА', target: targetHouseIndex === 3, style: (index + 3) % 6 },
          { x: houseXs[4], z: -6.2, number: 5, color: 0x7cb48a, label: 'ОБСЕРВАТОРИЯ', target: targetHouseIndex === 4, style: (index + 4) % 6 },
          { x: houseXs[5], z: -6.2, number: 6, color: 0xd78ebc, label: 'ПОЧТОВАЯ СТАНЦИЯ', target: targetHouseIndex === 5, style: (index + 5) % 6 }
        ],
        trees: [
          { x: 5.5, z: -4.6 }, { x: 17.5, z: -4.6 }, { x: 32.5, z: -4.6 }, { x: 47.5, z: -4.6 },
          { x: 62.5, z: -4.6 }, { x: 77.5, z: -4.6 }, { x: 92.5, z: -4.6 },
          { x: 8.5, z: 5.0 }, { x: 20.5, z: 5.1 }, { x: 37.0, z: 5.0 }, { x: 60.5, z: 5.1 }, { x: 75.0, z: 4.9 }, { x: 89.0, z: 5.1 },
          { x: -12.0, z: -12.0 }, { x: -4.0, z: -16.5 }, { x: 6.0, z: -14.5 }, { x: 17.5, z: -13.0 },
          { x: 32.5, z: -14.0 }, { x: 47.5, z: -12.5 }, { x: 62.5, z: -14.5 }, { x: 77.5, z: -13.0 },
          { x: 92.5, z: -15.0 }, { x: 101.0, z: -8.0 }, { x: 14.0, z: -24.0 }, { x: 41.0, z: -25.0 },
          { x: 68.0, z: -23.5 }, { x: 90.0, z: -24.5 },
          { x: -15.0, z: 10.5 }, { x: 4.0, z: 14.0 }, { x: 23.0, z: 16.5 }, { x: 40.0, z: 14.5 },
          { x: 83.0, z: 16.0 }, { x: 98.0, z: 11.5 }, { x: 16.0, z: 24.0 }, { x: 52.0, z: 25.0 }, { x: 79.0, z: 24.0 }
        ],
        npcs: [
          makeNpc('walker', 18.0, -2.6, 14.0, 36.0, 1.9, 'ЭЛИ', 0xe2a1cf, 1),
          makeNpc('gardener', 28.5, 4.1, 28.5, 28.5, 0, 'САДОВНИК', 0x83b66f, 2),
          makeNpc('child', 43.0, 2.9, 38.0, 54.0, 2.35, 'МИК', 0xf2d477, 3),
          makeNpc('vendor', 49.5, 4.5, 49.5, 49.5, 0, 'ТОРГОВЕЦ', 0x83c1df, 4)
        ]
      };
    }

    function setDeliveryTarget(city, routeIndex) {
      var houseIndex = THREE.MathUtils.clamp(Math.floor(routeIndex), 1, city.houses.length - 1);
      city.targetHouseNumber = houseIndex + 1;
      city.recipient.x = city.houses[houseIndex].x + 3.0;
      city.recipient.z = -3.1;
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

    function clearGroup3D(group) {
      while (group.children.length > 0) {
        var child = group.children[0];
        group.remove(child);
        child.traverse(function (node) {
          if (node.geometry && node.geometry.dispose) node.geometry.dispose();
          if (node.material) {
            var mats = Array.isArray(node.material) ? node.material : [node.material];
            mats.forEach(function (mat) {
              if (mat.map && mat.map.dispose) mat.map.dispose();
              if (mat.dispose) mat.dispose();
            });
          }
        });
      }
    }

    function resolveCityCollisions(city, player) {
      if (!city3D || !city3D.colliders) return;
      var r = 0.42;
      for (var i = 0; i < city3D.colliders.length; i += 1) {
        var c = city3D.colliders[i];
        var closestX = THREE.MathUtils.clamp(player.x, c.minX, c.maxX);
        var closestZ = THREE.MathUtils.clamp(player.z, c.minZ, c.maxZ);
        var dx = player.x - closestX;
        var dz = player.z - closestZ;
        var distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          var dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            var push = r - dist;
            player.x += (dx / dist) * push;
            player.z += (dz / dist) * push;
          } else {
            player.z = c.maxZ + r;
          }
        }
      }
    }

    function buildCity3D(city, destination) {
      clearGroup3D(cityGroup);

      var skyColor = new THREE.Color(0x88cceb)
        .lerp(new THREE.Color(destination.sea), 0.16)
        .lerp(new THREE.Color(destination.roof), 0.08);
      scene.background = skyColor;
      scene.fog = new THREE.Fog(skyColor, 48, 165);
      hemiLight.color.setHex(0xe5f6ff);
      hemiLight.groundColor.setHex(destination.ground);
      hemiLight.intensity = 1.6;

      var colliders = [];

      // Expanded ground plane
      var ground = new THREE.Mesh(
        new THREE.PlaneGeometry(340, 280),
        new THREE.MeshStandardMaterial({ color: destination.ground, roughness: 0.96 })
      );
      ground.position.set(42, 0, 0);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      cityGroup.add(ground);

      // Planet sea / lakes (south park lake & north backyard pond)
      var isHotPlanet = destination.planet === 'Эмбер' || destination.planet === 'Вулкан';
      var pondMat = new THREE.MeshStandardMaterial({
        color: destination.sea,
        emissive: isHotPlanet ? destination.sea : 0x0b2236,
        emissiveIntensity: isHotPlanet ? 0.45 : 0.08,
        roughness: 0.18,
        metalness: 0.25
      });
      var pond = new THREE.Mesh(new THREE.CircleGeometry(6.5, 28), pondMat);
      pond.rotation.x = -Math.PI / 2;
      pond.scale.set(2.5, 1.0, 1);
      pond.position.set(62, 0.015, 14.5);
      pond.receiveShadow = true;
      cityGroup.add(pond);

      var backPond = new THREE.Mesh(new THREE.CircleGeometry(4.0, 24), pondMat);
      backPond.rotation.x = -Math.PI / 2;
      backPond.scale.set(1.8, 1.0, 1);
      backPond.position.set(24, 0.015, -18.5);
      backPond.receiveShadow = true;
      cityGroup.add(backPond);

      // Road & curbs (wider and longer street + backyard & park paths)
      var roadMat = new THREE.MeshStandardMaterial({ color: 0x455360, roughness: 0.92 });
      var road = new THREE.Mesh(new THREE.BoxGeometry(118, 0.05, 4.4), roadMat);
      road.position.set(45, 0.025, 0);
      road.receiveShadow = true;
      cityGroup.add(road);

      var walkMat = new THREE.MeshStandardMaterial({ color: 0xd6d0b8, roughness: 0.94 });
      var northWalk = new THREE.Mesh(new THREE.BoxGeometry(118, 0.09, 2.1), walkMat);
      northWalk.position.set(45, 0.045, -3.25);
      northWalk.receiveShadow = true;
      cityGroup.add(northWalk);

      var southWalk = new THREE.Mesh(new THREE.BoxGeometry(118, 0.09, 2.0), walkMat);
      southWalk.position.set(45, 0.045, 3.2);
      southWalk.receiveShadow = true;
      cityGroup.add(southWalk);

      // Backyard path behind all houses so exploring behind houses feels natural
      var backWalk = new THREE.Mesh(new THREE.BoxGeometry(110, 0.06, 1.8), walkMat);
      backWalk.position.set(45, 0.03, -10.5);
      backWalk.receiveShadow = true;
      cityGroup.add(backWalk);

      // Connecting side paths between houses to the backyard
      [2.0, 17.5, 32.5, 47.5, 62.5, 77.5, 92.5].forEach(function (px) {
        var sidePath = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.055, 7.6), walkMat);
        sidePath.position.set(px, 0.028, -6.8);
        sidePath.receiveShadow = true;
        cityGroup.add(sidePath);
      });

      // Park path toward south lake
      var parkPath = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.055, 11.5), walkMat);
      parkPath.position.set(48, 0.028, 9.6);
      parkPath.receiveShadow = true;
      cityGroup.add(parkPath);

      var stripeMat = new THREE.MeshBasicMaterial({ color: 0xf6df9c });
      for (var sx = -10; sx <= 98; sx += 3.4) {
        var stripe = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.015, 0.14), stripeMat);
        stripe.position.set(sx, 0.055, 0);
        cityGroup.add(stripe);
      }

      // Landing pad + parked 3D rocket at street entrance
      var padGroup = new THREE.Group();
      padGroup.position.set(-2.2, 0, 0);
      var padBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.45, 0.14, 24), new THREE.MeshStandardMaterial({ color: 0x35495a, roughness: 0.55, metalness: 0.25 }));
      padBase.position.y = 0.07;
      padBase.receiveShadow = true;
      padGroup.add(padBase);
      var padRing = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.06, 8, 36), new THREE.MeshBasicMaterial({ color: 0x77e5ed }));
      padRing.rotation.x = Math.PI / 2;
      padRing.position.y = 0.15;
      padGroup.add(padRing);
      var parkedShip = createShip();
      parkedShip.group.position.set(0, 1.25, 0);
      parkedShip.group.rotation.set(-Math.PI / 2, 0, 0);
      parkedShip.group.scale.setScalar(0.95);
      parkedShip.flames.forEach(function (f) { f.visible = false; });
      padGroup.add(parkedShip.group);
      cityGroup.add(padGroup);
      colliders.push({ minX: -3.5, maxX: -0.9, minZ: -1.3, maxZ: 1.3 });

      // Distant 3D hills ringing the expanded valley
      var hillColor1 = new THREE.Color(destination.ground).multiplyScalar(0.82);
      var hillColor2 = new THREE.Color(destination.ground).multiplyScalar(0.68);
      for (var h = -36; h <= 128; h += 14) {
        var northHill = new THREE.Mesh(
          new THREE.ConeGeometry(9 + (Math.abs(h * 7) % 6), 7.5 + (Math.abs(h * 3) % 5), 7),
          new THREE.MeshStandardMaterial({ color: (h % 2 === 0 ? hillColor1 : hillColor2), roughness: 0.98, flatShading: true })
        );
        northHill.position.set(h, 3.2, -45 - (Math.abs(h) % 9));
        cityGroup.add(northHill);

        var southHill = new THREE.Mesh(
          new THREE.ConeGeometry(9 + (Math.abs(h * 5) % 6), 7.0 + (Math.abs(h * 2) % 4), 7),
          new THREE.MeshStandardMaterial({ color: (h % 2 === 0 ? hillColor2 : hillColor1), roughness: 0.98, flatShading: true })
        );
        southHill.position.set(h, 3.0, 42 + (Math.abs(h) % 9));
        cityGroup.add(southHill);
      }
      for (var hz = -34; hz <= 34; hz += 15) {
        [-40, 128].forEach(function (hx, sideIdx) {
          var sideHill = new THREE.Mesh(
            new THREE.ConeGeometry(8.5, 6.8 + (Math.abs(hz) % 4), 7),
            new THREE.MeshStandardMaterial({ color: sideIdx === 0 ? hillColor1 : hillColor2, roughness: 0.98, flatShading: true })
          );
          sideHill.position.set(hx, 3.0, hz);
          cityGroup.add(sideHill);
        });
      }

      // Scenic boulders scattered in outer meadow & behind town
      var rockMat = new THREE.MeshStandardMaterial({ color: 0x7b8992, roughness: 0.92, flatShading: true });
      [[-10, -19], [11, -22], [39, -20], [74, -22], [96, -18], [-8, 15], [32, 20], [88, 22]].forEach(function (rk, idx) {
        var scale = 0.7 + (idx % 3) * 0.25;
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), rockMat);
        rock.position.set(rk[0], scale * 0.55, rk[1]);
        rock.rotation.set(idx * 0.4, idx * 0.9, 0);
        rock.castShadow = true;
        rock.receiveShadow = true;
        cityGroup.add(rock);
        colliders.push({ minX: rk[0] - scale * 0.7, maxX: rk[0] + scale * 0.7, minZ: rk[1] - scale * 0.7, maxZ: rk[1] + scale * 0.7 });
      });

      // 3D Sun + drifting clouds
      var sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.2, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffe6a3 }));
      sunMesh.position.set(72, 34, -56);
      cityGroup.add(sunMesh);

      var clouds = [];
      var cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
      for (var cl = 0; cl < 12; cl += 1) {
        var cloudGroup = new THREE.Group();
        [[-0.9, 0, 0, 0.85], [0, 0.35, 0.1, 1.1], [0.95, 0.05, -0.1, 0.8]].forEach(function (b) {
          var puff = new THREE.Mesh(new THREE.IcosahedronGeometry(b[3], 1), cloudMat);
          puff.position.set(b[0], b[1], b[2]);
          cloudGroup.add(puff);
        });
        cloudGroup.position.set(cl * 13 - 20, 14.5 + (cl % 3) * 2.4, -22 - (cl % 5) * 4.5);
        cloudGroup.scale.setScalar(1.2 + (cl % 3) * 0.3);
        cityGroup.add(cloudGroup);
        clouds.push({ group: cloudGroup, baseX: cloudGroup.position.x, speed: 0.35 + (cl % 3) * 0.12 });
      }

      // Flowers along sidewalks and backyard meadows
      var flowerColors = [0xe98b8b, 0xf1ce70, 0x9c8de3, 0x89ece4];
      var stemMat = new THREE.MeshStandardMaterial({ color: 0x4f9356, roughness: 0.9 });
      for (var fx = -10; fx <= 98; fx += 3.0) {
        [4.4, -4.4, -12.2, 11.2].forEach(function (fz, fIdx) {
          if ((Math.abs(Math.floor(fx)) + fIdx) % 2 !== 0) return;
          var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 5), stemMat);
          stem.position.set(fx, 0.1, fz);
          cityGroup.add(stem);
          var petal = new THREE.Mesh(
            new THREE.SphereGeometry(0.075, 6, 5),
            new THREE.MeshStandardMaterial({ color: flowerColors[Math.abs(Math.floor(fx) + fIdx) % flowerColors.length], roughness: 0.6 })
          );
          petal.position.set(fx, 0.21, fz);
          cityGroup.add(petal);
        });
      }

      // Houses
      var targetBeacon = null;
      city.houses.forEach(function (house) {
        var built = createHouse3D(house);
        cityGroup.add(built.group);
        colliders.push(built.collider);
        if (house.target) targetBeacon = built.beacon;
      });

      // Trees (slim trunk colliders so player can walk around and behind every tree)
      var treeMeshes = [];
      city.trees.forEach(function (t, idx) {
        var tree = createTree3D(t.x, t.z, idx);
        cityGroup.add(tree);
        treeMeshes.push(tree);
        colliders.push({ minX: t.x - 0.22, maxX: t.x + 0.22, minZ: t.z - 0.22, maxZ: t.z + 0.22 });
      });

      // Street lamps
      [14.5, 29.5, 44.5, 59.5, 74.5, 89.5].forEach(function (lx) {
        cityGroup.add(createLampPost3D(lx, -2.3));
      });

      // Market stall & Garden bed
      cityGroup.add(createMarketStall3D(49.5, 5.4));
      colliders.push({ minX: 47.9, maxX: 51.1, minZ: 4.8, maxZ: 6.1 });

      var garden = createGardenBed3D(26.8, 4.1);
      cityGroup.add(garden.group);
      colliders.push({ minX: 25.7, maxX: 27.9, minZ: 3.4, maxZ: 4.8 });

      // Characters: Robot, Recipient, NPCs
      var robot = createRobot3D(destination.roof);
      robot.group.position.set(city.player.x, city.player.jump, city.player.z);
      robot.group.rotation.y = city.player.yaw;
      cityGroup.add(robot.group);

      var recipientVisual = createHuman3D({
        name: city.recipient.name,
        color: city.recipient.color,
        variant: city.recipient.appearance
      });
      recipientVisual.group.position.set(city.recipient.x, 0, city.recipient.z);
      recipientVisual.group.rotation.y = 0;
      cityGroup.add(recipientVisual.group);

      var marker = createRecipientMarker3D(city.recipient.x, city.recipient.z);
      cityGroup.add(marker.group);

      var npcVisuals = city.npcs.map(function (npc) {
        var vis = createHuman3D({
          name: npc.name,
          color: npc.color,
          variant: npc.appearance,
          isGardener: npc.type === 'gardener'
        });
        vis.group.position.set(npc.x, 0, npc.z);
        cityGroup.add(vis.group);
        return { data: npc, visual: vis };
      });

      var handoffParcel = makeParcel(destination.roof);
      handoffParcel.visible = false;
      cityGroup.add(handoffParcel);

      city3D = {
        colliders: colliders,
        clouds: clouds,
        trees: treeMeshes,
        targetBeacon: targetBeacon,
        gardenDrops: garden.drops,
        robot: robot,
        recipient: recipientVisual,
        marker: marker,
        npcs: npcVisuals,
        handoffParcel: handoffParcel
      };
    }

    function updateCity3DVisuals(dt, time, moving) {
      if (!city3D || !activeCity) return;
      var player = activeCity.player;
      var dest = destinations[currentIndex];

      // Keep directional sun shadows centered near player everywhere in the world
      sun.position.set(player.x - 12, 22, player.z + 14);
      sun.target.position.set(player.x, 0, player.z);

      city3D.clouds.forEach(function (c) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 130) c.group.position.x = -28;
      });
      city3D.trees.forEach(function (tree, idx) {
        tree.rotation.z = Math.sin(time * 1.3 + idx) * 0.025;
      });
      if (city3D.targetBeacon) {
        city3D.targetBeacon.position.y = 3.5 + Math.sin(time * 3.5) * 0.25;
        city3D.targetBeacon.rotation.y += dt * 1.8;
      }

      // Robot courier animation
      var robot = city3D.robot;
      robot.group.visible = viewMode !== 'first';
      robot.group.position.set(player.x, player.jump, player.z);
      robot.group.rotation.y = player.yaw;
      var swing = moving ? Math.sin(player.walkPhase) * 0.65 : 0;
      robot.leftLeg.rotation.x = swing;
      robot.rightLeg.rotation.x = -swing;
      var carrying = !deliveryComplete && !cityHandoff;
      robot.leftArm.rotation.x = carrying ? -0.95 : -swing * 0.7;
      robot.rightArm.rotation.x = carrying ? -0.95 : swing * 0.7;
      robot.heldParcel.visible = carrying;
      robot.flames.forEach(function (flame, idx) {
        flame.scale.y = player.jump > 0.05 ? 1.5 + Math.sin(time * 24 + idx) * 0.25 : 0.75 + Math.sin(time * 14 + idx) * 0.15;
      });

      // 1st-person 3D arms & parcel attached to camera
      firstPersonRig.group.visible = viewMode === 'first';
      if (viewMode === 'first') {
        var bobY = Math.sin(player.walkPhase) * (moving ? 0.022 : 0.004);
        var bobX = Math.cos(player.walkPhase * 0.5) * (moving ? 0.012 : 0.002);
        firstPersonRig.group.position.set(bobX, -0.34 + bobY, -0.52);
        firstPersonRig.parcel.visible = carrying;
        if (firstPersonRig.boxMaterial) firstPersonRig.boxMaterial.color.setHex(dest.roof);
      }

      // NPCs
      city3D.npcs.forEach(function (entry) {
        var npc = entry.data;
        var vis = entry.visual;
        vis.group.position.set(npc.x, 0, npc.z);
        if (npc.type === 'walker' || npc.type === 'child') {
          vis.group.rotation.y = npc.direction > 0 ? Math.PI / 2 : -Math.PI / 2;
          var walkSwing = Math.sin(npc.phase * 8) * 0.55;
          vis.leftLeg.rotation.x = walkSwing;
          vis.rightLeg.rotation.x = -walkSwing;
          vis.leftArm.rotation.x = -walkSwing * 0.7;
          vis.rightArm.rotation.x = walkSwing * 0.7;
          if (npc.type === 'child') {
            vis.group.position.y = Math.abs(Math.sin(npc.phase * 8)) * 0.1;
          }
        } else if (npc.type === 'gardener') {
          vis.group.rotation.y = -Math.PI / 2;
          vis.leftArm.rotation.x = -0.6 + Math.sin(npc.watering * 3) * 0.18;
        } else if (npc.type === 'vendor') {
          vis.group.rotation.y = Math.PI;
          vis.rightArm.rotation.z = 0.4 + Math.sin(npc.phase * 4) * 0.4;
        }
      });

      if (city3D.gardenDrops) {
        city3D.gardenDrops.forEach(function (drop, idx) {
          var t = (time * 1.8 + idx * 0.33) % 1;
          drop.position.y = 0.65 - t * 0.55;
          drop.position.x = -0.4 - t * 0.35;
        });
      }

      // Recipient & Marker
      var rec = activeCity.recipient;
      var recVis = city3D.recipient;
      recVis.group.position.set(rec.x, rec.received ? Math.abs(Math.sin(rec.wave * 6)) * 0.18 : 0, rec.z);
      recVis.group.rotation.y = Math.atan2(player.x - rec.x, player.z - rec.z);
      recVis.rightArm.rotation.z = 0.35 + Math.sin(rec.wave * 4.5) * 0.55;
      recVis.heldParcel.visible = rec.received;

      var marker = city3D.marker;
      var markerState = rec.received ? 'done' : (cityHandoff ? 'handoff' : (nearRecipient ? 'near' : 'far'));
      if (marker.state !== markerState) {
        marker.state = markerState;
        marker.updateText(
          rec.received ? '✓ ПОЛУЧЕНО' : (cityHandoff ? 'ВРУЧАЮ…' : (nearRecipient ? 'E · ВРУЧИТЬ' : '! ПОСЫЛКА')),
          rec.received ? 0x89ece4 : 0xffd477
        );
      }
      marker.group.position.set(rec.x, 2.25 + Math.sin(time * 4) * 0.1, rec.z);

      // Handoff parcel 3D arc
      if (cityHandoff) {
        var progress = THREE.MathUtils.clamp(cityHandoff.time / cityHandoff.duration, 0, 1);
        city3D.handoffParcel.visible = true;
        city3D.handoffParcel.position.set(
          THREE.MathUtils.lerp(player.x, rec.x, progress),
          0.95 + Math.sin(progress * Math.PI) * 0.9,
          THREE.MathUtils.lerp(player.z, rec.z, progress)
        );
        city3D.handoffParcel.rotation.y += dt * 6;
      } else {
        city3D.handoffParcel.visible = false;
      }

      // Camera update (1st-person or 3rd-person orbit)
      if (viewMode === 'first') {
        var eyeY = 1.42 + player.jump;
        camera.position.set(player.x, eyeY, player.z);
        var lookDist = 12;
        var cosPitch = Math.cos(cityCamPitch);
        camera.lookAt(
          player.x - Math.sin(cityCamYaw) * cosPitch * lookDist,
          eyeY - Math.sin(cityCamPitch) * lookDist,
          player.z - Math.cos(cityCamYaw) * cosPitch * lookDist
        );
      } else {
        var targetX = player.x;
        var targetY = 1.15 + player.jump * 0.6;
        var targetZ = player.z;
        var horizDist = Math.cos(cityCamPitch) * cityCamDist;
        var camY = Math.max(0.8, targetY + Math.sin(cityCamPitch) * cityCamDist);
        var camX = targetX + Math.sin(cityCamYaw) * horizDist;
        var camZ = targetZ + Math.cos(cityCamYaw) * horizDist;
        camera.position.set(camX, camY, camZ);
        camera.lookAt(targetX, targetY + 0.15, targetZ);
      }
    }

    function createHouse3D(house) {
      var group = new THREE.Group();
      group.position.set(house.x, 0, house.z);
      var style = (house.style || 0) % 6;
      var w = style === 3 ? 2.5 : style === 4 ? 3.8 : style === 5 ? 3.0 : 3.2;
      var h = style === 3 ? 3.2 : style === 2 ? 2.2 : style === 4 ? 2.7 : style === 5 ? 2.1 : 2.5;
      var d = 2.6;

      var wallMat = new THREE.MeshStandardMaterial({ color: 0xf4e3c6, roughness: 0.88 });
      var trimMat = new THREE.MeshStandardMaterial({ color: 0xb48c6c, roughness: 0.85 });
      var roofMat = new THREE.MeshStandardMaterial({ color: house.color, roughness: 0.68 });
      var glassMat = new THREE.MeshStandardMaterial({ color: 0x8fd9e8, emissive: 0x2e829c, emissiveIntensity: 0.28, roughness: 0.25 });

      var base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.22, d + 0.25), trimMat);
      base.position.y = 0.11;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      var walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      walls.position.y = 0.22 + h / 2;
      walls.castShadow = true;
      walls.receiveShadow = true;
      group.add(walls);

      var roofTopY = 0.22 + h;
      if (style === 0 || style === 3) {
        var coneH = style === 3 ? 1.7 : 1.35;
        var roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, coneH, 4), roofMat);
        roof.position.y = roofTopY + coneH / 2 - 0.04;
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        group.add(roof);
        if (style === 0) {
          var chimney = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.75, 0.32), trimMat);
          chimney.position.set(w * 0.26, roofTopY + 0.65, -0.35);
          chimney.castShadow = true;
          group.add(chimney);
        }
      } else if (style === 1 || style === 5) {
        var flatRoof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.28, d + 0.34), roofMat);
        flatRoof.position.y = roofTopY + 0.14;
        flatRoof.castShadow = true;
        group.add(flatRoof);
        var skyCount = style === 1 ? 3 : 2;
        for (var sk = 0; sk < skyCount; sk += 1) {
          var skylight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.9), glassMat);
          skylight.position.set((sk - (skyCount - 1) / 2) * 0.85, roofTopY + 0.33, 0);
          group.add(skylight);
        }
        if (style === 5) {
          var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.95, 8), trimMat);
          mast.position.set(w * 0.28, roofTopY + 0.72, -0.2);
          group.add(mast);
        }
      } else if (style === 2) {
        var dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.45, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), roofMat);
        dome.position.y = roofTopY - 0.05;
        dome.castShadow = true;
        group.add(dome);
      } else {
        var hipRoof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.74, 0.9, 4), roofMat);
        hipRoof.position.y = roofTopY + 0.43;
        hipRoof.rotation.y = Math.PI / 4;
        hipRoof.castShadow = true;
        group.add(hipRoof);
        var manorChimney = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 0.35), trimMat);
        manorChimney.position.set(w * 0.25, roofTopY + 0.82, -0.25);
        group.add(manorChimney);
      }

      // Door & knob
      var door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.25, 0.08), new THREE.MeshStandardMaterial({ color: 0x7c5a43, roughness: 0.78 }));
      door.position.set(0, 0.22 + 0.625, d / 2 + 0.02);
      group.add(door);
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffd477, metalness: 0.6, roughness: 0.3 }));
      knob.position.set(0.2, 0.84, d / 2 + 0.075);
      group.add(knob);

      // Windows (front & back so houses look detailed from behind too)
      var winX = w * 0.31;
      [-winX, winX].forEach(function (wx) {
        [-1, 1].forEach(function (zSide) {
          var wz = zSide * (d / 2 + 0.02);
          var pz = zSide * (d / 2 + 0.055);
          var frame = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.58, 0.08), trimMat);
          frame.position.set(wx, 0.22 + h * 0.58, wz);
          group.add(frame);
          var pane = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.04), glassMat);
          pane.position.set(wx, 0.22 + h * 0.58, pz);
          group.add(pane);
        });
      });

      var sign = makeLabel(house.target ? 'ДОМ ' + house.number : house.label, house.target ? 0xffd477 : house.color);
      sign.position.set(0, roofTopY + (style === 3 ? 1.95 : 1.55), 0);
      sign.scale.set(2.8, 0.68, 1);
      group.add(sign);

      var beacon = null;
      if (house.target) {
        beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({ color: 0xffd477, emissive: 0xffa824, emissiveIntensity: 0.9 })
        );
        beacon.position.set(0, roofTopY + 2.45, 0);
        group.add(beacon);
      }

      return {
        group: group,
        beacon: beacon,
        collider: {
          minX: house.x - w / 2 - 0.15,
          maxX: house.x + w / 2 + 0.15,
          minZ: house.z - d / 2 - 0.15,
          maxZ: house.z + d / 2 + 0.15
        }
      };
    }

    function createTree3D(x, z, index) {
      var group = new THREE.Group();
      group.position.set(x, 0, z);
      var trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.2, 1.35, 8),
        new THREE.MeshStandardMaterial({ color: 0x7f583c, roughness: 0.95 })
      );
      trunk.position.y = 0.675;
      trunk.castShadow = true;
      group.add(trunk);
      var greens = [0x4f9c6c, 0x5bad73, 0x438c64];
      var crownMat = new THREE.MeshStandardMaterial({ color: greens[index % greens.length], roughness: 0.88, flatShading: true });
      [
        [0, 1.75, 0, 0.72],
        [-0.35, 1.52, 0.2, 0.52],
        [0.36, 1.62, -0.18, 0.55]
      ].forEach(function (c) {
        var blob = new THREE.Mesh(new THREE.IcosahedronGeometry(c[3], 1), crownMat);
        blob.position.set(c[0], c[1], c[2]);
        blob.castShadow = true;
        group.add(blob);
      });
      var fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffd477, emissive: 0xb57323, emissiveIntensity: 0.25 })
      );
      fruit.position.set(0.32, 1.65, 0.45);
      group.add(fruit);
      return group;
    }

    function createLampPost3D(x, z) {
      var group = new THREE.Group();
      group.position.set(x, 0, z);
      var metal = new THREE.MeshStandardMaterial({ color: 0x455f68, roughness: 0.5, metalness: 0.35 });
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 8), metal);
      pole.position.y = 1.35;
      pole.castShadow = true;
      group.add(pole);
      var arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.55), metal);
      arm.position.set(0, 2.68, 0.22);
      group.add(arm);
      var bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff0b5, emissive: 0xffc857, emissiveIntensity: 1.1 })
      );
      bulb.position.set(0, 2.52, 0.42);
      group.add(bulb);
      return group;
    }

    function createMarketStall3D(x, z) {
      var group = new THREE.Group();
      group.position.set(x, 0, z);
      var wood = new THREE.MeshStandardMaterial({ color: 0x73513c, roughness: 0.9 });
      var counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 1.1), wood);
      counter.position.y = 0.475;
      counter.castShadow = true;
      counter.receiveShadow = true;
      group.add(counter);
      [-1.25, 1.25].forEach(function (px) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.15, 6), wood);
        post.position.set(px, 1.075, -0.45);
        post.castShadow = true;
        group.add(post);
      });
      var stripeColors = [0xe66d61, 0xfff0d6, 0x72b878, 0xfff0d6, 0xe9b750];
      for (var i = 0; i < 5; i += 1) {
        var awning = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 0.12, 1.45),
          new THREE.MeshStandardMaterial({ color: stripeColors[i], roughness: 0.7 })
        );
        awning.position.set(-1.16 + i * 0.58, 2.08, 0);
        awning.rotation.x = 0.18;
        awning.castShadow = true;
        group.add(awning);
      }
      for (var f = 0; f < 6; f += 1) {
        var fruit = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 6),
          new THREE.MeshStandardMaterial({ color: stripeColors[f % stripeColors.length], roughness: 0.5 })
        );
        fruit.position.set(-0.9 + f * 0.36, 1.03, 0.18);
        group.add(fruit);
      }
      return group;
    }

    function createGardenBed3D(x, z) {
      var group = new THREE.Group();
      group.position.set(x, 0, z);
      var box = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.28, 1.0),
        new THREE.MeshStandardMaterial({ color: 0x7a6142, roughness: 0.92 })
      );
      box.position.y = 0.14;
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
      var plantMat = new THREE.MeshStandardMaterial({ color: 0x5a9b61, roughness: 0.85 });
      for (var i = 0; i < 5; i += 1) {
        var bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), plantMat);
        bush.position.set(-0.6 + i * 0.3, 0.36, (i % 2 === 0 ? -0.15 : 0.15));
        group.add(bush);
      }
      var drops = [];
      var dropMat = new THREE.MeshBasicMaterial({ color: 0x75d9ef });
      for (var d = 0; d < 3; d += 1) {
        var drop = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), dropMat);
        drop.position.set(-0.4, 0.6, 0);
        group.add(drop);
        drops.push(drop);
      }
      return { group: group, drops: drops };
    }

    function createRobot3D(parcelColor) {
      var group = new THREE.Group();
      var white = new THREE.MeshStandardMaterial({ color: 0xe8f1f3, roughness: 0.4, metalness: 0.16 });
      var orange = new THREE.MeshStandardMaterial({ color: 0xffa64d, roughness: 0.5, metalness: 0.08 });
      var dark = new THREE.MeshStandardMaterial({ color: 0x193145, roughness: 0.4, metalness: 0.24 });
      var eyeMat = new THREE.MeshStandardMaterial({ color: 0x102638, emissive: 0x60dff0, emissiveIntensity: 0.9 });

      var torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.36), orange);
      torso.position.y = 0.78;
      torso.castShadow = true;
      group.add(torso);

      var head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), white);
      head.position.y = 1.24;
      head.castShadow = true;
      group.add(head);

      var visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.1), dark);
      visor.position.set(0, 1.25, 0.22);
      group.add(visor);

      [-1, 1].forEach(function (side) {
        var eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), eyeMat);
        eye.position.set(side * 0.09, 1.25, 0.27);
        group.add(eye);
      });

      var antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.18, 6), dark);
      antenna.position.set(0, 1.56, 0);
      group.add(antenna);
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
      tip.position.set(0, 1.67, 0);
      group.add(tip);

      var backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.22), dark);
      backpack.position.set(0, 0.78, -0.26);
      backpack.castShadow = true;
      group.add(backpack);

      var flames = [];
      [-0.1, 0.1].forEach(function (fx) {
        var flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.065, 0.28, 8),
          new THREE.MeshBasicMaterial({ color: 0x65e3ff, transparent: true, opacity: 0.72, depthWrite: false })
        );
        flame.rotation.x = Math.PI;
        flame.position.set(fx, 0.42, -0.26);
        group.add(flame);
        flames.push(flame);
      });

      function makeLimb(x, y, rTop, rBot, len, mat) {
        var pivot = new THREE.Group();
        pivot.position.set(x, y, 0);
        var mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 8), mat);
        mesh.position.y = -len / 2;
        mesh.castShadow = true;
        pivot.add(mesh);
        group.add(pivot);
        return pivot;
      }

      var leftArm = makeLimb(-0.33, 0.98, 0.07, 0.085, 0.38, white);
      var rightArm = makeLimb(0.33, 0.98, 0.07, 0.085, 0.38, white);
      var leftLeg = makeLimb(-0.14, 0.48, 0.08, 0.09, 0.48, dark);
      var rightLeg = makeLimb(0.14, 0.48, 0.08, 0.09, 0.48, dark);

      var heldParcel = makeParcel(parcelColor);
      heldParcel.scale.setScalar(0.85);
      heldParcel.position.set(0, 0.85, 0.46);
      group.add(heldParcel);

      var label = makeLabel('КУРЬЕР', 0x77e5ed);
      label.position.set(0, 1.98, 0);
      label.scale.set(1.25, 0.34, 1);
      group.add(label);

      return {
        group: group,
        leftArm: leftArm,
        rightArm: rightArm,
        leftLeg: leftLeg,
        rightLeg: rightLeg,
        heldParcel: heldParcel,
        flames: flames
      };
    }

    function createFirstPersonRig() {
      var group = new THREE.Group();
      var armMat = new THREE.MeshStandardMaterial({ color: 0xe8f1f3, roughness: 0.4, metalness: 0.14 });
      var cuffMat = new THREE.MeshStandardMaterial({ color: 0x193145, roughness: 0.45 });
      [-1, 1].forEach(function (side) {
        var arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.42), armMat);
        arm.position.set(side * 0.24, -0.02, 0.06);
        arm.rotation.set(0.28, -side * 0.24, 0);
        group.add(arm);
        var cuff = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.125, 0.09), cuffMat);
        cuff.position.set(side * 0.22, -0.01, -0.02);
        cuff.rotation.set(0.28, -side * 0.24, 0);
        group.add(cuff);
      });
      var boxMaterial = new THREE.MeshStandardMaterial({ color: 0xffa64d, roughness: 0.62 });
      var parcel = new THREE.Group();
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.22), boxMaterial);
      parcel.add(box);
      var ribbonMat = new THREE.MeshStandardMaterial({ color: 0xfff1d0, roughness: 0.5 });
      var r1 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.035, 0.23), ribbonMat);
      var r2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.21, 0.23), ribbonMat);
      parcel.add(r1, r2);
      parcel.position.set(0, 0.03, -0.04);
      parcel.rotation.set(-0.2, 0.12, 0);
      group.add(parcel);
      return { group: group, parcel: parcel, boxMaterial: boxMaterial };
    }

    function createHuman3D(options) {
      var group = new THREE.Group();
      var variant = Math.abs(options.variant || 0) % 5;
      var skinColors = [0xf0ba91, 0x9d6648, 0xe2c49c, 0xc47c5a, 0x754a42];
      var hairColors = [0x4a382f, 0x201b25, 0xb8733e, 0x343e58, 0x633f71];
      var pantsColors = [0x40546a, 0x46506f, 0x53614b, 0x633f49, 0x435c60];

      var skin = new THREE.MeshStandardMaterial({ color: skinColors[variant], roughness: 0.86 });
      var clothes = new THREE.MeshStandardMaterial({ color: options.color || 0xffa967, roughness: 0.72 });
      var pants = new THREE.MeshStandardMaterial({ color: pantsColors[variant], roughness: 0.86 });
      var hair = new THREE.MeshStandardMaterial({ color: hairColors[variant], roughness: 0.9 });

      var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.52, 10), clothes);
      torso.position.y = 0.76;
      torso.castShadow = true;
      group.add(torso);

      var head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), skin);
      head.position.y = 1.2;
      head.castShadow = true;
      group.add(head);

      var hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
      hairCap.position.y = 1.23;
      group.add(hairCap);

      if (variant === 1) {
        [-0.18, 0.18].forEach(function (px) {
          var tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.26, 8), hair);
          tail.position.set(px, 1.12, -0.04);
          group.add(tail);
        });
      } else if (variant === 2) {
        [-0.16, 0.16].forEach(function (bx) {
          var bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), hair);
          bun.position.set(bx, 1.36, -0.02);
          group.add(bun);
        });
      } else if (variant === 3) {
        var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 14), new THREE.MeshStandardMaterial({ color: 0xe8c56e, roughness: 0.7 }));
        brim.position.y = 1.35;
        group.add(brim);
      }

      [-1, 1].forEach(function (side) {
        var eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), new THREE.MeshBasicMaterial({ color: 0x193145 }));
        eye.position.set(side * 0.065, 1.21, 0.178);
        group.add(eye);
      });

      function makeLimb(x, y, r, len, mat) {
        var pivot = new THREE.Group();
        pivot.position.set(x, y, 0);
        var mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, len, 8), mat);
        mesh.position.y = -len / 2;
        mesh.castShadow = true;
        pivot.add(mesh);
        group.add(pivot);
        return pivot;
      }

      var leftLeg = makeLimb(-0.095, 0.5, 0.07, 0.5, pants);
      var rightLeg = makeLimb(0.095, 0.5, 0.07, 0.5, pants);
      var leftArm = makeLimb(-0.24, 0.96, 0.062, 0.42, clothes);
      var rightArm = makeLimb(0.24, 0.96, 0.062, 0.42, clothes);

      if (options.isGardener) {
        var can = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.22), new THREE.MeshStandardMaterial({ color: 0x67a7be, roughness: 0.5 }));
        can.position.set(0, -0.42, 0.14);
        leftArm.add(can);
      }

      var heldParcel = makeParcel(options.color || 0xffd477);
      heldParcel.scale.setScalar(0.62);
      heldParcel.position.set(0, 0.88, 0.34);
      heldParcel.visible = false;
      group.add(heldParcel);

      var label = makeLabel(options.name || 'ЖИТЕЛЬ', 0xffffff);
      label.position.set(0, 1.72, 0);
      label.scale.set(1.3, 0.34, 1);
      group.add(label);

      return {
        group: group,
        leftArm: leftArm,
        rightArm: rightArm,
        leftLeg: leftLeg,
        rightLeg: rightLeg,
        heldParcel: heldParcel
      };
    }

    function createRecipientMarker3D(x, z) {
      var group = new THREE.Group();
      group.position.set(x, 2.25, z);
      var sprite = makeLabel('! ПОСЫЛКА', 0xffd477);
      sprite.scale.set(1.9, 0.48, 1);
      group.add(sprite);

      function updateText(text, colorHex) {
        group.remove(sprite);
        if (sprite.material) {
          if (sprite.material.map) sprite.material.map.dispose();
          sprite.material.dispose();
        }
        sprite = makeLabel(text, colorHex);
        sprite.scale.set(1.9, 0.48, 1);
        group.add(sprite);
      }
      return { group: group, state: '', updateText: updateText };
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
      return { group: group, flames: flames };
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
      var material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
      return new THREE.Sprite(material);
    }
  };
}());
