// 6DoF WebXR (ARCore) yüzey algılama ve parkuru gerçek dünyaya kilitleme

const AR_SCALE = 0.08; // 1 oyun birimi = 8 cm  →  parkur ≈ 1.8 m, araba ≈ 14 cm

export class ARWorldManager {
  constructor(renderer, scene, arenaRoot, callbacks) {
    this.renderer = renderer;
    this.scene = scene;
    this.arenaRoot = arenaRoot;
    this.cb = callbacks;

    this.xrSession = null;
    this.hitTestSource = null;
    this.hitTestRequested = false;
    this.isPlaced = false;

    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x00f5ff, side: THREE.DoubleSide })
    );
    this.reticle.matrixAutoUpdate = false;
    this.reticle.visible = false;
    scene.add(this.reticle);

    renderer.xr.enabled = true;

    // Dinleyici sadece bir kez eklenir (her AR açılışında çoğalmasın)
    this.controller = renderer.xr.getController(0);
    this.controller.addEventListener('select', () => this.placeArenaAtReticle());
    scene.add(this.controller);
  }

  get active() {
    return !!this.xrSession;
  }

  async isSupported() {
    if (!navigator.xr) return false;
    try {
      return await navigator.xr.isSessionSupported('immersive-ar');
    } catch {
      return false;
    }
  }

  async toggle(overlayRoot) {
    if (this.xrSession) {
      await this.xrSession.end();
      return;
    }

    if (!(await this.isSupported())) {
      this.cb.onStatus('Bu cihaz/tarayıcı ARCore WebXR desteklemiyor. Android Chrome + HTTPS gerekli.');
      return;
    }

    try {
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: overlayRoot }
      });

      this.xrSession = session;
      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(session);

      this.isPlaced = false;
      this.hitTestRequested = false;
      this.hitTestSource = null;

      this.arenaRoot.scale.setScalar(AR_SCALE);
      this.arenaRoot.visible = false;
      document.body.classList.add('xr-active');

      session.addEventListener('end', () => {
        this.xrSession = null;
        this.hitTestSource = null;
        this.hitTestRequested = false;
        this.isPlaced = false;
        this.reticle.visible = false;
        this.arenaRoot.scale.setScalar(1);
        this.arenaRoot.position.set(0, 0, 0);
        this.arenaRoot.rotation.set(0, 0, 0);
        this.arenaRoot.visible = true;
        document.body.classList.remove('xr-active');
        this.cb.onEnd();
      });

      this.cb.onStart();
      this.cb.onStatus('Telefonu masaya/zemine tut. Halka çıkınca boş bir yere dokun.');
    } catch {
      this.xrSession = null;
      this.cb.onStatus('AR başlatılamadı (kamera izni ve HTTPS gerekli).');
    }
  }

  placeArenaAtReticle() {
    if (!this.xrSession || !this.reticle.visible || this.isPlaced) return;

    const pos = new THREE.Vector3().setFromMatrixPosition(this.reticle.matrix);
    this.arenaRoot.position.copy(pos);

    // Start düzlüğü oyuncuya yakın tarafta olacak şekilde parkuru oyuncuya döndür
    const xrCam = this.renderer.xr.getCamera();
    const camPos = new THREE.Vector3().setFromMatrixPosition(xrCam.matrixWorld);
    const yaw = Math.atan2(camPos.x - pos.x, camPos.z - pos.z) + Math.PI;
    this.arenaRoot.rotation.set(0, yaw, 0);

    this.arenaRoot.visible = true;
    this.reticle.visible = false;
    this.isPlaced = true;
    this.cb.onPlaced();
  }

  resetPlacement() {
    if (!this.xrSession) return;
    this.isPlaced = false;
    this.arenaRoot.visible = false;
    this.cb.onUnplaced();
    this.cb.onStatus('Yeni yer seç: halkayı yüzeye getir ve dokun.');
  }

  update(frame) {
    if (!frame || !this.xrSession || this.isPlaced) return;

    if (!this.hitTestRequested) {
      this.hitTestRequested = true;
      const session = this.xrSession;
      session.requestReferenceSpace('viewer')
        .then((viewerSpace) => session.requestHitTestSource({ space: viewerSpace }))
        .then((source) => { this.hitTestSource = source; })
        .catch(() => { this.hitTestRequested = false; });
    }

    if (!this.hitTestSource) return;
    const results = frame.getHitTestResults(this.hitTestSource);
    if (results.length > 0) {
      const pose = results[0].getPose(this.renderer.xr.getReferenceSpace());
      if (pose) {
        this.reticle.visible = true;
        this.reticle.matrix.fromArray(pose.transform.matrix);
        return;
      }
    }
    this.reticle.visible = false;
  }
}
