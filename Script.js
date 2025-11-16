// BrainRot Runner - Three.js infinite runner (single-file logic)
// Pour Replit: coller dans script.js

// ==== Basic scene setup ====
let scene, camera, renderer;
let clock = new THREE.Clock();

const laneX = [-2.5, 0, 2.5]; // 3 lanes
let currentLane = 1; // middle
let targetX = laneX[currentLane];

let speed = 8; // world forward speed (units/sec)
const speedIncreaseRate = 0.005; // how fast it speeds up per second
let distanceTraveled = 0;
let score = 0;
let coins = parseInt(localStorage.getItem('br_coins') || '0', 10);
let ownedSkins = JSON.parse(localStorage.getItem('br_owned') || '[]');
if (ownedSkins.length === 0) {
  ownedSkins = ['default']; // give default skin
  localStorage.setItem('br_owned', JSON.stringify(ownedSkins));
}
let equippedSkin = localStorage.getItem('br_equipped') || 'default';

const obstacles = [];
const pickups = [];
let spawnTimer = 0;
let pickupTimer = 0;
let gameOver = false;

const laneCount = laneX.length;

init();
animate();

function init(){
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x111111, 0.03);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 200);
  camera.position.set(0, 6, -10);
  camera.lookAt(0,1, 10);

  renderer = new THREE.WebGLRenderer({canvas: document.getElementById('c'), antialias:true});
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x0b0b0b);

  // ground (infinite feel with repeating planes)
  const groundMat = new THREE.MeshStandardMaterial({color:0x222222});
  for (let i=0;i<8;i++){
    const g = new THREE.Mesh(new THREE.PlaneGeometry(12, 50), groundMat);
    g.rotation.x = -Math.PI/2;
    g.position.z = i*50;
    g.receiveShadow = true;
    scene.add(g);
  }

  // lights
  const hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 0.7);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff,0.6);
  dir.position.set(-5,10,-5);
  scene.add(dir);

  // Player (brain rot style) - simple stylized blob
  createPlayer();

  // initial obstacles
  for (let i=0;i<6;i++) spawnObstacle(30 + i*12);

  // UI init
  updateUI();

  // input
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);

  // touch (simple left/right zones)
  window.addEventListener('touchstart', (e) => {
    const x = e.touches[0].clientX;
    if (x < window.innerWidth/2) moveLeft();
    else moveRight();
  });

  // overlay buttons
  document.getElementById('restartBtn').addEventListener('click', restart);
  document.getElementById('shopBtn').addEventListener('click', openShop);
  document.getElementById('backBtn').addEventListener('click', closeShop);
  document.getElementById('equipBtn').addEventListener('click', equipSelectedSkin);

  populateShop();
}

let player, playerMaterial;
function createPlayer(){
  // base body
  playerMaterial = new THREE.MeshStandardMaterial({color:0xffb3c6, roughness:0.6, metalness:0.1});
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 24), playerMaterial);
  body.position.set( laneX[currentLane], 1.1, 0);
  player = new THREE.Group();
  player.add(body);

  // eyes
  const eyeMat = new THREE.MeshStandardMaterial({color:0x0a0a0a});
  const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12,12), eyeMat);
  const e2 = e1.clone();
  e1.position.set(-0.25, 1.25, 0.7);
  e2.position.set(0.25, 1.25, 0.7);
  player.add(e1); player.add(e2);

  // little swirl horn
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 12), new THREE.MeshStandardMaterial({color:0xffe6f0}));
  horn.position.set(0, 1.7, 0.1);
  horn.rotation.x = Math.PI;
  player.add(horn);

  player.position.z = -6;
  scene.add(player);
  applySkin(equippedSkin);
}

function applySkin(key){
  // simple skins by color or extra decoration
  if (!playerMaterial) return;
  if (key === 'default'){
    playerMaterial.color.set(0xffb3c6);
  } else if (key === 'green_splat'){
    playerMaterial.color.set(0x9effa1);
  } else if (key === 'ice'){
    playerMaterial.color.set(0x9fe6ff);
  } else if (key === 'violet'){
    playerMaterial.color.set(0xd09eff);
  }
}

// ==== Spawning Obstacles / Pickups ====
function spawnObstacle(z){
  // obstacle is a box occupying one lane
  const lane = Math.floor(Math.random()*laneCount);
  const geo = new THREE.BoxGeometry(1.8, 1.8, 1.8);
  const mat = new THREE.MeshStandardMaterial({color: 0x8b0000});
  const m = new THREE.Mesh(geo, mat);
  m.position.set(laneX[lane], 0.9, z);
  scene.add(m);
  obstacles.push({mesh:m, lane});
}

function spawnPickup(z){
  const lane = Math.floor(Math.random()*laneCount);
  const geo = new THREE.TorusGeometry(0.35, 0.12, 16, 60);
  const mat = new THREE.MeshStandardMaterial({color:0xffd166, emissive:0x442200});
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = Math.PI/2;
  m.position.set(laneX[lane], 1.3, z);
  scene.add(m);
  pickups.push({mesh:m, lane});
}

// ==== Input handling ====
function onKey(e){
  if (gameOver) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveLeft();
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveRight();
}

function moveLeft(){
  currentLane = Math.max(0, currentLane-1);
  targetX = laneX[currentLane];
}
function moveRight(){
  currentLane = Math.min(laneCount-1, currentLane+1);
  targetX = laneX[currentLane];
}

// ==== Game loop ====
function animate(){
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (!gameOver) {
    updateGame(dt);
  }
  renderer.render(scene, camera);
}

function updateGame(dt){
  // increase speed gradually
  speed += speedIncreaseRate * dt * 60; // scaled
  distanceTraveled += speed * dt;
  score = Math.floor(distanceTraveled * 10);
  document.getElementById('score').textContent = `Score: ${score}`;

  // move player smoothly to target lane
  player.position.x += (targetX - player.position.x) * Math.min(1, 8 * dt);
  // move world: we simply translate obstacles/pickups toward camera
  for (let i=obstacles.length-1;i>=0;i--){
    const o = obstacles[i];
    o.mesh.position.z -= speed * dt;
    if (o.mesh.position.z < -8){
      scene.remove(o.mesh);
      obstacles.splice(i,1);
    } else {
      // collision check with player (simple AABB)
      if (Math.abs(o.mesh.position.z - player.position.z) < 1.4 &&
          Math.abs(o.mesh.position.x - player.position.x) < 1.4){
        endGame();
      }
    }
  }

  for (let i=pickups.length-1;i>=0;i--){
    const p = pickups[i];
    p.mesh.position.z -= speed * dt;
    p.mesh.rotation.z += dt * 6;
    if (p.mesh.position.z < -8){
      scene.remove(p.mesh);
      pickups.splice(i,1);
    } else {
      if (Math.abs(p.mesh.position.z - player.position.z) < 1.2 &&
          Math.abs(p.mesh.position.x - player.position.x) < 1.2){
        // collect
        scene.remove(p.mesh);
        pickups.splice(i,1);
        coins += 1;
        localStorage.setItem('br_coins', coins);
        document.getElementById('coins').textContent = `Coins: ${coins}`;
      }
    }
  }

  // spawn logic
  spawnTimer -= dt;
  if (spawnTimer <= 0){
    spawnTimer = 1.0 + Math.max(0, 0.6 - speed*0.02*Math.random()); // quicker spawns as speed increases
    spawnObstacle(player.position.z + 40 + Math.random()*20);
  }
  pickupTimer -= dt;
  if (pickupTimer <= 0){
    pickupTimer = 2.0 + Math.random()*2.5;
    spawnPickup(player.position.z + 35 + Math.random()*15);
  }

  // subtle camera follow
  camera.position.z = player.position.z - 10;
  camera.position.x += (player.position.x - camera.position.x) * 0.08;
}

// ==== Game over / restart ====
function endGame(){
  gameOver = true;
  document.getElementById('overlay-title').textContent = 'Game Over';
  document.getElementById('overlay-score').textContent = `Score: ${score}`;
  document.getElementById('overlay').classList.remove('hidden');
}

function restart(){
  // clear obstacles/pickups
  obstacles.forEach(o=>scene.remove(o.mesh));
  pickups.forEach(p=>scene.remove(p.mesh));
  obstacles.length = 0; pickups.length = 0;
  // reset player pos/variables
  currentLane = 1; targetX = laneX[currentLane];
  player.position.set(laneX[currentLane], player.position.y, -6);
  speed = 8; distanceTraveled = 0; score = 0; gameOver = false;
  spawnTimer = 0; pickupTimer = 0;
  document.getElementById('overlay').classList.add('hidden');

  // spawn initial obstacles
  for (let i=0;i<6;i++) spawnObstacle(30 + i*12);
  updateUI();
}

// ==== UI & Shop ====
function updateUI(){
  document.getElementById('coins').textContent = `Coins: ${coins}`;
  document.getElementById('score').textContent = `Score: ${score}`;
}

// shop data
const SKINS = [
  {key:'default', name:'Default', price:0, color:'#ffb3c6'},
  {key:'green_splat', name:'Green Splat', price:10, color:'#9effa1'},
  {key:'ice', name:'Ice', price:25, color:'#9fe6ff'},
  {key:'violet', name:'Violet', price:40, color:'#d09eff'},
];

let selectedSkinKey = equippedSkin;

function populateShop(){
  const container = document.getElementById('skins');
  container.innerHTML = '';
  SKINS.forEach(s=>{
    const card = document.createElement('div');
    card.className = 'skin-card';
    card.dataset.key = s.key;

    const preview = document.createElement('div');
    preview.className = 'skin-preview';
    preview.style.background = s.color;
    card.appendChild(preview);

    const title = document.createElement('div');
    title.textContent = s.name;
    card.appendChild(title);

    const buy = document.createElement('div');
    if (ownedSkins.includes(s.key)) {
      buy.textContent = 'Owned';
    } else {
      buy.textContent = `${s.price} coins`;
    }
    card.appendChild(buy);

    card.addEventListener('click', () => {
      // select
      selectedSkinKey = s.key;
      // visual highlight
      [...container.children].forEach(c=>c.style.outline = '');
      card.style.outline = '2px solid #fff';
    });

    if (s.key === selectedSkinKey) card.style.outline = '2px solid #fff';
    container.appendChild(card);
  });
}

function openShop(){
  document.getElementById('shop').classList.remove('hidden');
  document.getElementById('overlay').classList.add('hidden');
  populateShop();
}

function closeShop(){
  document.getElementById('shop').classList.add('hidden');
  document.getElementById('overlay').classList.remove('hidden');
}

function equipSelectedSkin(){
  const s = SKINS.find(x=>x.key === selectedSkinKey);
  if (!s) return;
  if (!ownedSkins.includes(s.key)){
    if (coins >= s.price){
      coins -= s.price;
      ownedSkins.push(s.key);
      localStorage.setItem('br_coins', coins);
      localStorage.setItem('br_owned', JSON.stringify(ownedSkins));
      alert(`Acheté: ${s.name}`);
    } else {
      alert('Pas assez de coins.');
      return;
    }
  }
  equippedSkin = s.key;
  localStorage.setItem('br_equipped', equippedSkin);
  applySkin(equippedSkin);
  updateUI();
  populateShop();
}

// ==== Helpers ====
function onResize(){
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}