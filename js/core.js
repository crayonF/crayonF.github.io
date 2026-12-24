import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VIEW_DIST, VIEW_Y, FOV, EXPOSURE, DPR_CAP,
  CTRL_MIN_DIST, CTRL_MAX_DIST, CTRL_MIN_POLAR, CTRL_MAX_POLAR, CTRL_TARGET } from './config.js?v=20261224g';

/* ==================== 基础场景 ==================== */
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060d);

export const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, VIEW_Y, VIEW_DIST);

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, DPR_CAP)); // 移动端也保 DPR 2：1.5 在高 DPI 手机上发糊；负载靠 Q=0.5 与半分辨率泛光控
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = EXPOSURE;
document.body.appendChild(renderer.domElement);

export const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = CTRL_MIN_DIST;
controls.maxDistance = CTRL_MAX_DIST;
controls.minPolarAngle = CTRL_MIN_POLAR;
controls.maxPolarAngle = CTRL_MAX_POLAR;
controls.target.set(...CTRL_TARGET);
controls.update();

// 树容器：树体 / 彩灯 / 彩带 / 星星 / 树上挂件随其缓慢自转
export const treeGroup = new THREE.Group();
scene.add(treeGroup);

// 实体材质（星星 / 挂件）所需灯光
scene.add(new THREE.AmbientLight(0x8899bb, 0.6));
const keyLight = new THREE.DirectionalLight(0xfff2d8, 1.4);
keyLight.position.set(6, 16, 9);
scene.add(keyLight);
