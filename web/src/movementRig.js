import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry,
  DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrthographicCamera, RingGeometry, Scene, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'

const vertical = new Vector3(0, 1, 0)
const point = (x, y, z) => new Vector3(x, y, z)
const blend = (a, b, t) => a.clone().lerp(b, t)
const smooth = t => t * t * (3 - 2 * t)

export function liftFraction(phase) {
  if (phase < .43) return smooth(phase / .43)
  if (phase < .55) return 1
  if (phase < .94) return 1 - smooth((phase - .55) / .39)
  return 0
}

function elbowFor(shoulder, wrist, pole) {
  const upper = upperLength, lower = forearmLength
  const axis = wrist.clone().sub(shoulder)
  const distance = Math.min(upper + lower, Math.max(.04, axis.length()))
  axis.normalize()
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
  const outward = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize()
  return shoulder.clone().addScaledVector(axis, along).addScaledVector(outward, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)))
}

const barY = 2.088, barZ = .043, gripX = .355
const upperLength = .305, forearmLength = .28
const armReach = upperLength + forearmLength

export function frame(exercise, phase) {
  const lift = liftFraction(phase)
  let shrug = 0
  let hip = point(0, .96, 0), chest = point(0, 1.45, .013), head = point(0, 1.72, .045)
  if (exercise === 'pushup') {
    const tilt = .37 - lift * .335
    chest = point(0, .15 + tilt, .42)
    hip = point(0, .13 + tilt * .59, -.06)
    head = chest.clone().add(point(0, .025, .25))
  } else if (exercise === 'chest_press') {
    hip = point(0, .44, -.32)
    chest = point(0, .46, .17)
    head = point(0, .48, .42)
  } else if (exercise === 'pullup') {
    // Initiate with shoulder depression, then draw the torso behind the bar.
    const hangY = barY - Math.sqrt(armReach ** 2 - (gripX - .224) ** 2 - .05 ** 2)
    const pull = lift * lift * (2 - lift)
    shrug = .035 * (1 - smooth(Math.min(1, lift / .32)))
    const depth = .05 + .135 * smooth(Math.min(1, lift / .62))
    const shoulderY = hangY + (barY - .012 - hangY) * pull
    chest = point(0, shoulderY + .025 - shrug, barZ - depth)
    const lean = .14 * lift
    hip = chest.clone().add(point(0, -.49 * Math.cos(lean), .49 * Math.sin(lean)))
    head = chest.clone().add(point(0, .27, .015))
  }
  const sides = [-1, 1].map(side => {
    const shoulder = chest.clone().add(point(side * .224, -.025 + shrug, 0))
    const pelvis = hip.clone().add(point(side * .11, -.017, 0))
    let knee = point(side * .132, .53, .017)
    let foot = point(side * .145, .085, 0)
    let elbow, wrist
    if (exercise === 'biceps_curl') {
      elbow = shoulder.clone().add(point(side * .035, -.30, .025))
      const rotation = .13 + 2.13 * lift
      wrist = elbow.clone().add(point(side * .018, -.28 * Math.cos(rotation), .28 * Math.sin(rotation)))
    } else if (exercise === 'shoulder_press') {
      wrist = shoulder.clone().add(blend(point(side * .19, .108, .14), point(side * .036, .565, .045), lift))
      elbow = elbowFor(shoulder, wrist, point(side * .94, -.38, .19))
    } else if (exercise === 'pushup') {
      wrist = point(side * .25, .058, .49)
      elbow = elbowFor(shoulder, wrist, point(side * .8, 0, -1))
      knee = point(side * .102, .11 + tiltFor(lift) * .25, -.46)
      foot = point(side * .102, .081, -.84)
    } else if (exercise === 'chest_press') {
      wrist = shoulder.clone().add(blend(point(side * .256, .255, -.02), point(side * .05, .55, .035), lift))
      elbow = elbowFor(shoulder, wrist, point(side * .92, -.63, -.05))
      knee = point(side * .16, .385, -.68)
      foot = point(side * .20, .078, -.75)
    } else {
      wrist = point(side * gripX, barY, barZ)
      elbow = elbowFor(shoulder, wrist, point(side * .38, -1, -.91 + .47 * lift))
      knee = pelvis.clone().add(point(-side * .025, -.42, .019))
      foot = knee.clone().add(point(-side * .019, -.42, -.019))
    }
    return { shoulder, pelvis, knee, foot, elbow, wrist }
  })
  return { hip, chest, head, sides }
}

function tiltFor(lift) {
  return .37 - lift * .335
}

function loft(rings) {
  const steps = 36, positions = [], indices = [], interpolated = []
  for (let row = 0; row < rings.length - 1; row += 1) {
    const a = rings[row], b = rings[row + 1]
    const previous = rings[Math.max(0, row - 1)], next = rings[Math.min(rings.length - 1, row + 2)]
    for (let step = 0; step < 4; step += 1) {
      const t = step / 4
      const curve = i => {
        const p = a[i] ?? 0, q = b[i] ?? 0
        const m = (q - (previous[i] ?? 0)) / 2, n = ((next[i] ?? 0) - p) / 2
        return (2*t**3 - 3*t*t + 1)*p + (t**3 - 2*t*t + t)*m + (-2*t**3 + 3*t*t)*q + (t**3 - t*t)*n
      }
      interpolated.push([a[0] + (b[0] - a[0]) * t, Math.max(.001, curve(1)), Math.max(.001, curve(2)), curve(3)])
    }
  }
  interpolated.push(rings.at(-1))
  for (const [y, across, depth, offset = 0] of interpolated) {
    for (let i = 0; i < steps; i += 1) {
      const angle = i * Math.PI * 2 / steps
      positions.push(Math.cos(angle) * across, y, Math.sin(angle) * depth + offset)
    }
  }
  for (let row = 0; row < interpolated.length - 1; row += 1) {
    for (let i = 0; i < steps; i += 1) {
      const a = row * steps + i, b = row * steps + (i + 1) % steps
      indices.push(a, a + steps, b, b, a + steps, b + steps)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function align(mesh, from, to) {
  const direction = to.clone().sub(from)
  mesh.position.copy(from)
  mesh.quaternion.setFromUnitVectors(vertical, direction.clone().normalize())
  mesh.scale.y = direction.length()
}

function shadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 63)
  gradient.addColorStop(0, 'rgba(29,46,69,.29)')
  gradient.addColorStop(.43, 'rgba(38,54,75,.19)')
  gradient.addColorStop(1, 'rgba(38,54,75,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}

function buildFigure(scene) {
  const finish = (color, roughness = .73, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness })
  const clay = finish('#ded9cd'), fabric = finish('#526276'), pants = finish('#384350')
  const outsole = finish('#161a21'), equipment = finish('#2c3440'), grip = finish('#758395', .55, .18)
  const sphere = new SphereGeometry(1, 26, 18)
  const shirtShape = loft([[-.10,.116,.075], [.03,.151,.098], [.26,.137,.093], [.54,.158,.103,.006], [.77,.191,.108,.012], [.91,.224,.091], [1.02,.155,.074], [1.08,.062,.051]])
  const headShape = loft([[-.08,.04,.047,.014], [.06,.069,.073,.025], [.29,.086,.089,.02], [.54,.093,.104,.014], [.79,.088,.098], [.97,.06,.074], [1.03,.003,.006]])
  const upperShape = loft([[-.14,.047,.045], [.01,.075,.078], [.22,.077,.072], [.45,.064,.061], [.73,.047,.049], [1.06,.043,.041]])
  const sleeveShape = loft([[-.27,.004,.005], [-.23,.048,.054], [-.12,.075,.076], [.02,.084,.084], [.21,.084,.083], [.33,.081,.078], [.375,.078,.076], [.39,.069,.069]])
  const lowerShape = loft([[-.11,.041,.04], [.07,.051,.048], [.27,.055,.053], [.55,.045,.045], [.82,.031,.034], [1.08,.027,.028]])
  const thighShape = loft([[-.13,.065,.063], [.03,.093,.101], [.31,.092,.097], [.65,.074,.075], [.85,.068,.067], [.93,.065,.064], [.96,.063,.062]])
  const shinShape = loft([[-.05,.052,.051], [.17,.053,.052], [.34,.057,.060], [.59,.044,.054], [.85,.032,.037], [1.09,.032,.029]])
  function mesh(geo, material, parent = scene) {
    const item = new Mesh(geo, material)
    parent.add(item)
    return item
  }
  function joint(material, x, y, z) {
    const item = mesh(sphere, material)
    item.scale.set(x, y, z)
    return item
  }
  const torso = mesh(shirtShape, fabric), head = mesh(headShape, clay), neck = mesh(shinShape, clay)
  const pelvis = joint(pants, .196, .102, .105)
  const nose = joint(clay, .023, .031, .047)
  const ears = [-1, 1].map(() => joint(clay, .021, .036, .020))
  const weightHandle = new CylinderGeometry(.018, .018, .24, 16)
  const weightPlate = new CylinderGeometry(.062, .062, .044, 8)
  function dumbbell() {
    const item = new Group()
    scene.add(item)
    mesh(weightHandle, grip, item).rotation.z = Math.PI / 2
    for (const side of [-1, 1]) {
      const plate = mesh(weightPlate, equipment, item)
      plate.rotation.z = Math.PI / 2
      plate.position.x = side * .111
    }
    return item
  }
  const limbs = [-1, 1].map(() => ({
    upper: mesh(upperShape, clay), lower: mesh(lowerShape, clay),
    sleeve: mesh(sleeveShape, fabric), elbow: joint(clay, .044, .047, .043),
    hand: joint(clay, .037, .05, .036),
    thigh: mesh(thighShape, pants), shin: mesh(shinShape, clay), knee: joint(clay, .049, .055, .053),
    shoe: joint(outsole, .049, .048, .111), sole: joint(grip, .047, .017, .104), weight: dumbbell(),
  }))
  const bench = new Group()
  scene.add(bench)
  const pad = mesh(new BoxGeometry(.38, .082, 1.05), pants, bench)
  pad.position.set(0, .35, -.02)
  for (const z of [-.37, .36]) {
    mesh(new BoxGeometry(.038, .30, .052), equipment, bench).position.set(0, .16, z)
    mesh(new BoxGeometry(.46, .035, .065), equipment, bench).position.set(0, .02, z)
  }
  const bar = new Group()
  scene.add(bar)
  const rail = mesh(new CylinderGeometry(.018, .018, 1.36, 24), equipment, bar)
  rail.rotation.z = Math.PI / 2
  rail.position.set(0, barY, barZ)
  for (const x of [-.64, .64]) {
    mesh(new BoxGeometry(.035, 2.09, .039), grip, bar).position.set(x, 1.045, .042)
    mesh(new BoxGeometry(.052, .036, .61), equipment, bar).position.set(x, .021, .042)
  }
  function update(id, phase) {
    const { hip, chest, head: crown, sides } = frame(id, phase)
    const axis = crown.clone().sub(chest).normalize()
    const base = crown.clone().addScaledVector(axis, -.139)
    align(torso, hip, chest)
    align(neck, chest, base.clone().addScaledVector(axis, .019))
    align(head, base, crown.clone().addScaledVector(axis, .025))
    nose.position.copy(base).addScaledVector(axis, .078).add(point(0, 0, .069))
    ears.forEach((ear, i) => ear.position.copy(base).addScaledVector(axis, .087).add(point(i ? .083 : -.083, 0, .003)))
    pelvis.position.copy(hip)
    pelvis.quaternion.copy(torso.quaternion)
    bench.visible = id === 'chest_press'
    bar.visible = id === 'pullup'
    sides.forEach(({shoulder, pelvis: thigh, knee, foot, elbow, wrist}, i) => {
      const limb = limbs[i]
      align(limb.upper, shoulder, elbow)
      align(limb.lower, elbow, wrist)
      align(limb.thigh, thigh, knee)
      align(limb.shin, knee, foot)
      align(limb.sleeve, shoulder, elbow)
      limb.elbow.position.copy(elbow)
      limb.hand.position.copy(wrist)
      if (bar.visible) limb.hand.rotation.set(0, 0, Math.PI / 2)
      else limb.hand.quaternion.copy(limb.lower.quaternion)
      limb.knee.position.copy(knee)
      limb.shoe.position.copy(foot).add(point(0, -.024, id === 'pushup' ? -.028 : .048))
      limb.shoe.rotation.x = id === 'pushup' ? .85 : -.13
      limb.sole.position.copy(limb.shoe.position).add(point(0, -.029, .006))
      limb.sole.rotation.copy(limb.shoe.rotation)
      limb.weight.visible = ['biceps_curl', 'shoulder_press', 'chest_press'].includes(id)
      limb.weight.position.copy(wrist).add(point(0, .008, .021))
    })
  }
  return update
}

export function mountRig(canvas, exercise, tone) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = SRGBColorSpace
  const scene = new Scene(), camera = new OrthographicCamera()
  scene.add(new AmbientLight(0xffffff, .35), new HemisphereLight('#e0eafe', '#677584', 2))
  const key = new DirectionalLight('#fff6e6', 2.8)
  key.position.set(2.5, 5.5, 4)
  scene.add(key)
  const rim = new DirectionalLight('#b4ccff', 1.6)
  rim.position.set(-3, 2.5, -4)
  scene.add(rim)
  const platform = new Mesh(new CylinderGeometry(1.03, 1.05, .046, 90), new MeshStandardMaterial({ color: new Color('#b7c0cb'), roughness: .9 }))
  platform.position.y = -.028
  scene.add(platform)
  const ringMaterial = new MeshBasicMaterial({ transparent: true, opacity: .54 })
  for (const radius of [.72, .87, .984]) {
    const ring = new Mesh(new RingGeometry(radius, radius + .004, 100), ringMaterial)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -.003
    scene.add(ring)
  }
  const shadow = new Mesh(new CircleGeometry(.82, 64), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -.002
  scene.add(shadow)
  const update = buildFigure(scene)
  const flat = exercise === 'pushup' || exercise === 'chest_press'
  const viewHeight = flat ? 1.55 : exercise === 'pullup' ? 2.76 : 2.11
  const target = point(0, flat ? .32 : exercise === 'pullup' ? 1.19 : .79, 0)
  function setTone(theme) {
    const dark = theme === 'dark'
    platform.material.color.set(dark ? '#555649' : '#b5aa90')
    ringMaterial.color.set(dark ? '#b0a780' : '#80775e')
    rim.color.set(dark ? '#d2c9a0' : '#f3debf')
  }
  setTone(tone)
  function render(phase, orbit) {
    update(exercise, phase)
    const azimuth = orbit + (flat ? .94 : exercise === 'pullup' ? .34 : .66)
    camera.position.set(4.9 * Math.sin(azimuth), target.y + (flat ? 2.2 : exercise === 'pullup' ? .35 : 1.2), 4.9 * Math.cos(azimuth))
    camera.lookAt(target)
    renderer.render(scene, camera)
  }
  return {
    render, setTone,
    resize(width, height) {
      renderer.setSize(width, height, false)
      const halfHeight = Math.max(viewHeight / 2, .95 * height / width)
      camera.top = halfHeight; camera.bottom = -halfHeight
      camera.left = -halfHeight * width / height; camera.right = halfHeight * width / height
      camera.near = .1; camera.far = 20
      camera.updateProjectionMatrix()
    },
    dispose() {
      const disposables = new Set()
      scene.traverse(item => {
        if (item.geometry) disposables.add(item.geometry)
        if (item.material) disposables.add(item.material)
        if (item.material?.map) disposables.add(item.material.map)
      })
      disposables.forEach(item => item.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
