// Skips what the buildings hide. Every group of things has a box; the box is drawn, invisible, against the depth of the
// walls, and the graphics card answers a frame or so later whether any of it would show. What was hidden is asked again
// at every frame, what shows only now and then; whatever is close, or has just come into the picture, counts as visible.
import * as THREE from '../vendor/three.module.js';

const PROBES = 220, NEAR = 9, MARGIN = 2.5, REST = 12; // boxes per frame; metres; metres; frames between two questions about a visible box

export class Veil extends THREE.Group {
  constructor(renderer) {
    super();
    this.gl = renderer.getContext(); this.boxes = []; this.frame = 0; this.last = new THREE.Vector3(1e9, 0, 0);
    const cube = new THREE.BoxGeometry(1, 1, 1), nothing = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.probes = Array.from({ length: PROBES }, () => {
      const m = new THREE.Mesh(cube, nothing); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = -1; m.visible = false; // after the depth of the walls, before all the rest
      m.onBeforeRender = () => { m.box.query = this.gl.createQuery(); this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE, m.box.query); };
      m.onAfterRender = () => this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      this.add(m); return m;
    });
  }

  watch(box) { // THREE.Box3 -> { hidden, seen, d }, kept up to date by update()
    const b = { box, size: box.getSize(new THREE.Vector3()).addScalar(2 * MARGIN), centre: box.getCenter(new THREE.Vector3()), hidden: false, seen: false, d: 0, asked: 0, query: null, stale: false };
    this.boxes.push(b); return b;
  }

  update(camera, frustum) {
    const { gl } = this, p = camera.position, jump = this.last.distanceTo(p) > 3, ask = []; this.last.copy(p); this.frame++;
    for (const b of this.boxes) {
      if (b.query && gl.getQueryParameter(b.query, gl.QUERY_RESULT_AVAILABLE)) {
        const shows = gl.getQueryParameter(b.query, gl.QUERY_RESULT); gl.deleteQuery(b.query); b.query = null;
        if (!b.stale) b.hidden = !shows; b.stale = false;
      }
      b.d = b.box.distanceToPoint(p); const seen = frustum.intersectsBox(b.box);
      if (jump || !seen || b.d < NEAR) { b.hidden = false; b.stale = !!b.query; b.asked = 0; } // an answer still to come is about another picture
      b.seen = seen; if (seen && b.d >= NEAR && !b.query && (b.hidden || this.frame - b.asked > REST)) ask.push(b);
    }
    ask.sort((a, b) => b.hidden - a.hidden || a.asked - b.asked);
    this.probes.forEach((m, i) => {
      const b = ask[i]; m.visible = !!b; if (!b) return;
      m.box = b; b.asked = this.frame; m.matrix.makeScale(b.size.x, b.size.y, b.size.z).setPosition(b.centre); m.matrixWorldNeedsUpdate = true;
    });
  }
}
