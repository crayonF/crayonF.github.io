import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { isMobile, BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD } from './config.js?v=20261224g';
import { scene, camera, renderer } from './core.js?v=20261224g';
import { state } from './state.js?v=20261224g';

/* ==================== 后期泛光 ==================== */
let composer, bloom;

export function initFX() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  bloom = new UnrealBloomPass(
    new THREE.Vector2(innerWidth / (isMobile ? 2 : 1), innerHeight / (isMobile ? 2 : 1)),
    BLOOM_STRENGTH,   // strength
    BLOOM_RADIUS,     // radius：收 Tight 光晕，减手机上的糊感
    BLOOM_THRESHOLD   // threshold
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}

export function updateFX() {
  bloom.strength = BLOOM_STRENGTH + state.bloomSurge;
}

export function resizeFX(w, h) {
  composer.setSize(w, h);
  bloom.setSize(w / (isMobile ? 2 : 1), h / (isMobile ? 2 : 1));
}

export function renderFX() {
  composer.render();
}
